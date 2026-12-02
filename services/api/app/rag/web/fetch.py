"""安全地请求一个用户给的网址.

「后端按用户给的网址去请求」是经典漏洞 SSRF (服务端请求伪造): 用户填 http://169.254.169.254/ (云服务器的内部地址,
能读到密钥) 或者 http://10.0.0.5/ (内网), 我们的服务器就替他访问了本来访问不到的地方. 所以每次请求:

  1. 只许 http / https, 只许 80 / 443 端口 (默认端口), 网址里不许带用户名密码
  2. 先自己解析域名, 解析出的**每个**地址都必须是公网地址 (不是内网、本机、云服务器元数据、组播…)
  3. 直接连**检查过的那个 IP** (Host 头和 TLS 证书校验仍然用域名): 防「DNS 重绑定」——
     检查时域名解析到公网, 真正请求时又解析到内网. 自己解析、自己连, 中间没有第二次解析
  4. 不自动跟随跳转: 每一跳都回到第 1 步重新检查, 最多 5 跳
  5. 响应边读边数字节, 超过上限就断开; 整个请求有超时

不带任何 cookie、不登录; 遇到 401 / 403 就停 (见 page.py): 不绕过登录和付费墙.
"""

import asyncio
import ipaddress
import socket
from dataclasses import dataclass
from urllib.parse import urljoin, urlsplit

import httpx

MAX_REDIRECTS = 5


class FetchBlocked(Exception):
    """不能请求 (地址不安全、协议不对、太大、超时、跳转太多). reason 是给上层分类用的短词."""

    def __init__(self, reason: str, message: str) -> None:
        super().__init__(message)
        self.reason = reason


@dataclass(frozen=True)
class Response:
    url: str  # 跳转之后最终的网址
    status: int
    headers: dict[str, str]  # 键都是小写
    body: bytes


def is_public(ip: str) -> bool:
    """公网地址才能连. is_global 已经排除了内网 (10/172.16/192.168)、本机、链路本地 (169.254, 云服务器元数据就在这)、保留地址."""
    addr = ipaddress.ip_address(ip)
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
        addr = addr.ipv4_mapped  # ::ffff:10.0.0.1 这种写法也要按 IPv4 查
    return addr.is_global and not addr.is_multicast


# 本机开着代理软件的「假 IP」模式 (TUN / fake-ip) 时, 所有外网域名都被解析成 198.18.0.0/15 (保留给测试用的一段),
# 真正的连接由代理发到外网. 这一段不是公网地址, 上面的检查照规矩挡掉. 进程启动时由入口 (app/main.py、建库命令)
# 按配置调 trust_fake_ip_dns (只在开发环境、并且显式打开 ASKFOLIO_WEB_FETCH_DEV_FAKE_IP 时为 True),
# 之后放行「域名解析出来的」这一段 (网址里直接写的 198.18.x.x 仍然挡: 那是用户给的).
_FAKE_IP = ipaddress.ip_network("198.18.0.0/15")
_trust_fake_ip = False


def trust_fake_ip_dns(enabled: bool) -> None:
    global _trust_fake_ip
    _trust_fake_ip = enabled


def _fake_ip_ok(ip: str) -> bool:
    return _trust_fake_ip and ipaddress.ip_address(ip) in _FAKE_IP


def check_url(url: str) -> tuple[str, int, str]:
    """网址本身合不合规 (不联网). 返回 (scheme, port, host)."""
    parts = urlsplit(url)
    if parts.scheme not in {"http", "https"}:
        raise FetchBlocked("scheme", f"only http and https are allowed: {parts.scheme!r}")
    if parts.username or parts.password:
        raise FetchBlocked("credentials", "URLs with a user name or password are not allowed")
    host = parts.hostname
    if not host:
        raise FetchBlocked("host", "URL has no host")
    default = 443 if parts.scheme == "https" else 80
    try:
        port = parts.port or default
    except ValueError as e:
        raise FetchBlocked("port", "invalid port") from e
    if port != default:
        raise FetchBlocked("port", f"only the default port is allowed, got {port}")
    return parts.scheme, port, host


async def resolve_public(host: str, port: int) -> str:
    """解析域名, 所有地址都得是公网的 (有一个不是就拒绝: 混着内网地址的域名不可信). 返回要连的那个 IP."""
    try:
        ipaddress.ip_address(host)
        ips = [host]  # 网址里直接写的就是 IP
    except ValueError:
        try:
            infos = await asyncio.get_running_loop().getaddrinfo(
                host, port, type=socket.SOCK_STREAM
            )
        except socket.gaierror as e:
            raise FetchBlocked("dns", f"cannot resolve {host}") from e
        ips = list(dict.fromkeys(str(info[4][0]) for info in infos))
    typed_ip = ips == [host]
    if not ips or not all(is_public(ip) or (not typed_ip and _fake_ip_ok(ip)) for ip in ips):
        raise FetchBlocked("address", f"{host} resolves to a non-public address")
    return ips[0]


async def _one_hop(
    client: httpx.AsyncClient, url: str, headers: dict[str, str], max_bytes: int
) -> Response:
    scheme, port, host = check_url(url)
    ip = await resolve_public(host, port)
    parts = urlsplit(url)
    ip_host = f"[{ip}]" if ":" in ip else ip
    target = parts._replace(netloc=ip_host).geturl()  # 连 IP (端口是默认的, 不用写)
    request = client.build_request(
        "GET",
        target,
        headers={**headers, "Host": parts.netloc},
        # TLS: 握手时报的名字 (SNI) 和证书校验都用域名, 不是 IP
        extensions={"sni_hostname": host} if scheme == "https" else {},
    )
    response = await client.send(request, stream=True)
    try:
        body = bytearray()
        async for chunk in response.aiter_bytes():
            body.extend(chunk)
            if len(body) > max_bytes:
                raise FetchBlocked("too_large", f"response is larger than {max_bytes} bytes")
        return Response(
            url=url,
            status=response.status_code,
            headers={k.lower(): v for k, v in response.headers.items()},
            body=bytes(body),
        )
    finally:
        await response.aclose()


async def safe_get(
    url: str, *, user_agent: str, max_bytes: int, timeout: float, accept: str = "*/*"
) -> Response:
    """GET 一个网址, 自己处理跳转 (每一跳都重新检查). 3xx 以外的状态码原样返回, 由调用方决定怎么办."""
    headers = {"User-Agent": user_agent, "Accept": accept}
    try:
        async with asyncio.timeout(timeout):
            async with httpx.AsyncClient(
                follow_redirects=False, timeout=timeout, trust_env=False
            ) as client:
                for _ in range(MAX_REDIRECTS + 1):
                    response = await _one_hop(client, url, headers, max_bytes)
                    location = response.headers.get("location")
                    if response.status in {301, 302, 303, 307, 308} and location:
                        url = urljoin(url, location)
                        continue
                    return response
    except TimeoutError as e:
        raise FetchBlocked("timeout", f"no response within {timeout} s") from e
    except httpx.HTTPError as e:
        raise FetchBlocked("network", f"request failed: {type(e).__name__}") from e
    raise FetchBlocked("redirects", f"more than {MAX_REDIRECTS} redirects")
