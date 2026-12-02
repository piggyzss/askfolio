"""网页文档导入 (app/rag/web/): 网站的规则、防 SSRF、抽正文、整个流程. 全部不联网: 整个流程用一个假网站代替 safe_get."""

import asyncio
import socket

import pytest
from app.rag.web import extract, page, rules
from app.rag.web.fetch import FetchBlocked, Response, check_url, is_public, resolve_public

UA = "AskfolioBot/1.0 (+https://example.org)"


# ---------- 网站的规则 ----------


def test_robots_txt():
    robots = "User-agent: *\nDisallow: /private/\n\nUser-agent: AskfolioBot\nDisallow: /no-ai/\n"
    assert rules.robots_allows(robots, "https://a.com/docs/x")
    assert not rules.robots_allows(robots, "https://a.com/no-ai/x")  # 专门对我们写的
    assert rules.robots_allows(None, "https://a.com/anything")  # 没有 robots.txt = 允许
    assert not rules.robots_allows("User-agent: *\nDisallow: /\n", "https://a.com/x")


@pytest.mark.parametrize(
    ("values", "expected"),
    [
        (["index, follow"], None),
        (["noindex, noai"], "noai"),
        (["NOARCHIVE"], "noarchive"),
        (["none"], "none"),
        (["googlebot: noarchive"], None),  # 只管 Google
        (["AskfolioBot: noai"], "noai"),  # 指名我们
        (["max-snippet:20, noai"], "noai"),  # 带冒号的指令不是爬虫名
        (["unavailable_after: 2030-01-01"], None),
    ],
)
def test_blocking_directive(values, expected):
    assert rules.blocking_directive(values) == expected


def test_html_signals_only_read_head():
    html = """<html><head>
      <meta name="robots" content="noai">
      <meta name="tdm-reservation" content="1">
      <link rel="license" href="https://creativecommons.org/licenses/by/4.0/">
    </head><body><meta name="robots" content="index"></body></html>"""
    s = rules.html_signals(html)
    assert s.robots == ["noai"]
    assert s.tdm_reserved
    assert s.license_url == "https://creativecommons.org/licenses/by/4.0/"


def test_tdmrep_json_first_match_wins():
    tdm = (
        '[{"location": "/docs/*", "tdm-reservation": 0}, {"location": "/*", "tdm-reservation": 1}]'
    )
    assert not rules.tdm_reserved_by_file(tdm, "https://a.com/docs/x")
    assert rules.tdm_reserved_by_file(tdm, "https://a.com/blog/y")
    assert not rules.tdm_reserved_by_file("not json", "https://a.com/x")
    assert rules.tdm_reserved_by_header({"tdm-reservation": "1"})


# ---------- 防 SSRF ----------


@pytest.mark.parametrize(
    ("ip", "public"),
    [
        ("93.184.216.34", True),
        ("10.0.0.1", False),
        ("192.168.1.1", False),
        ("127.0.0.1", False),
        ("169.254.169.254", False),  # 云服务器的元数据地址
        ("100.64.0.1", False),  # 运营商内网
        ("::1", False),
        ("fd00::1", False),
        ("::ffff:10.0.0.1", False),  # IPv6 写法的内网 IPv4
        ("224.0.0.1", False),
    ],
)
def test_is_public(ip, public):
    assert is_public(ip) is public


@pytest.mark.parametrize(
    ("url", "reason"),
    [
        ("file:///etc/passwd", "scheme"),
        ("ftp://a.com/x", "scheme"),
        ("http://user:pw@a.com/", "credentials"),
        ("http://a.com:8080/", "port"),
        ("https://a.com:22/", "port"),
        ("http:///nohost", "host"),
    ],
)
def test_check_url_rejects(url, reason):
    with pytest.raises(FetchBlocked) as e:
        check_url(url)
    assert e.value.reason == reason


def test_check_url_accepts_default_ports():
    assert check_url("https://a.com/x") == ("https", 443, "a.com")
    assert check_url("http://a.com:80/x") == ("http", 80, "a.com")


async def test_resolve_rejects_mixed_private(monkeypatch):
    async def fake_getaddrinfo(host, port, **kw):
        return [
            (socket.AF_INET, 0, 0, "", ("93.184.216.34", port)),
            (socket.AF_INET, 0, 0, "", ("10.0.0.5", port)),
        ]

    monkeypatch.setattr(asyncio.get_running_loop(), "getaddrinfo", fake_getaddrinfo)
    with pytest.raises(FetchBlocked) as e:
        await resolve_public("evil.example", 443)
    assert e.value.reason == "address"
    with pytest.raises(FetchBlocked):
        await resolve_public("169.254.169.254", 80)  # 网址里直接写 IP
    assert await resolve_public("93.184.216.34", 80) == "93.184.216.34"


# ---------- 抽正文 ----------


def test_github_file_page_becomes_raw():
    s = extract.source_of("https://github.com/acme/tool/blob/main/docs/guide.md")
    assert s.fetch_url == "https://raw.githubusercontent.com/acme/tool/main/docs/guide.md"
    assert s.github_repo == ("acme", "tool")
    assert extract.source_of("https://example.org/a").github_repo is None


def test_html_to_markdown_keeps_code_drops_nav():
    html = """<html><head><title>Hooks Guide</title></head><body>
      <nav><a href="/">Home</a> <a href="/blog">Blog</a></nav>
      <article><h1>Using Hooks</h1>
        <p>Hooks let you use state in function components. This paragraph is long enough to count as body text for the extractor.</p>
        <pre><code>const [n, setN] = useState(0);</code></pre>
        <p>Call hooks at the top level only, never inside loops or conditions, so React can keep their order stable.</p>
      </article>
      <footer>Copyright 2026 Example Corp. All rights reserved.</footer>
      <script>alert(1)</script></body></html>"""
    got = extract.from_html(html, "https://example.org/hooks")
    assert got.title in {"Hooks Guide", "Using Hooks"}  # <title> 或正文的 h1 都可以
    assert "useState(0)" in got.markdown
    assert "alert(1)" not in got.markdown
    assert "All rights reserved" not in got.markdown


# ---------- 整个流程 (假网站) ----------


def fake_site(pages: dict[str, Response]):
    async def get(url, **kw):
        if url in pages:
            return pages[url]
        return Response(url=url, status=404, headers={}, body=b"")

    return get


def html_page(url: str, body: str, headers: dict[str, str] | None = None) -> Response:
    return Response(
        url=url,
        status=200,
        headers={"content-type": "text/html; charset=utf-8", **(headers or {})},
        body=body.encode(),
    )


ARTICLE = (
    "<html><head><title>Guide</title></head><body><article><h1>Guide</h1><p>"
    + "Real documentation text. " * 20
    + "</p></article></body></html>"
)


async def run(monkeypatch, pages, url="https://docs.example.org/guide"):
    monkeypatch.setattr(page, "safe_get", fake_site(pages))
    return await page.fetch_page(url, user_agent=UA, max_bytes=1_000_000, timeout=5)


async def test_imports_a_normal_page(monkeypatch):
    got = await run(
        monkeypatch,
        {"https://docs.example.org/guide": html_page("https://docs.example.org/guide", ARTICLE)},
    )
    assert got.title == "Guide"
    assert "Real documentation text" in got.markdown
    assert got.url == "https://docs.example.org/guide"


@pytest.mark.parametrize(
    ("pages", "reason"),
    [
        (
            {
                "https://docs.example.org/robots.txt": Response(
                    "x", 200, {}, b"User-agent: *\nDisallow: /\n"
                )
            },
            "robots",
        ),
        (
            {"https://docs.example.org/robots.txt": Response("x", 503, {}, b"")},
            "robots_unavailable",
        ),
        (
            {
                "https://docs.example.org/.well-known/tdmrep.json": Response(
                    "x", 200, {}, b'[{"location": "/*", "tdm-reservation": 1}]'
                )
            },
            "tdm_reserved",
        ),
        (
            {
                "https://docs.example.org/guide": Response(
                    "https://docs.example.org/guide", 403, {}, b""
                )
            },
            "login_required",
        ),
        (
            {
                "https://docs.example.org/guide": html_page(
                    "https://docs.example.org/guide", ARTICLE, {"x-robots-tag": "noai"}
                )
            },
            "no_ai",
        ),
        (
            {
                "https://docs.example.org/guide": html_page(
                    "https://docs.example.org/guide", ARTICLE, {"tdm-reservation": "1"}
                )
            },
            "tdm_reserved",
        ),
        (
            {
                "https://docs.example.org/guide": html_page(
                    "https://docs.example.org/guide",
                    ARTICLE.replace("<head>", '<head><meta name="robots" content="noarchive">'),
                )
            },
            "no_ai",
        ),
        (
            {
                "https://docs.example.org/guide": html_page(
                    "https://docs.example.org/guide",
                    "<html><body><div id=app></div><script>render()</script></body></html>",
                )
            },
            "empty",
        ),
        (
            {
                "https://docs.example.org/guide": Response(
                    "https://docs.example.org/guide",
                    200,
                    {"content-type": "application/pdf"},
                    b"%PDF",
                )
            },
            "unsupported_type",
        ),
        ({}, "not_found"),
    ],
)
async def test_refuses(monkeypatch, pages, reason):
    pages = {
        "https://docs.example.org/guide": html_page("https://docs.example.org/guide", ARTICLE),
        **pages,
    }
    if reason == "not_found":
        pages.pop("https://docs.example.org/guide")
    with pytest.raises(page.WebImportError) as e:
        await run(monkeypatch, pages)
    assert e.value.reason == reason


async def test_redirect_to_another_site_checks_its_rules(monkeypatch):
    # 页面跳到了别的网站 (safe_get 返回的最终网址变了): 按新网站的 robots.txt 再查
    pages = {
        "https://docs.example.org/guide": html_page("https://other.example.net/guide", ARTICLE),
        "https://other.example.net/robots.txt": Response(
            "x", 200, {}, b"User-agent: *\nDisallow: /\n"
        ),
    }
    with pytest.raises(page.WebImportError) as e:
        await run(monkeypatch, pages)
    assert e.value.reason == "robots"


async def test_github_markdown_with_license(monkeypatch):
    raw = "https://raw.githubusercontent.com/acme/tool/main/docs/guide.md"
    pages = {
        raw: Response(
            raw,
            200,
            {"content-type": "text/plain; charset=utf-8"},
            b"# Tool Guide\n\nInstall it with pip.\n",
        ),
        "https://api.github.com/repos/acme/tool/license": Response(
            "x", 200, {}, b'{"license": {"spdx_id": "MIT"}}'
        ),
    }
    got = await run(monkeypatch, pages, url="https://github.com/acme/tool/blob/main/docs/guide.md")
    assert got.title == "Tool Guide"
    assert got.license == "MIT"
    assert (
        got.url == "https://github.com/acme/tool/blob/main/docs/guide.md"
    )  # 显示和点回去的是用户给的网址


async def test_bad_url_never_requested(monkeypatch):
    calls = []

    async def spy(url, **kw):
        calls.append(url)
        raise AssertionError("should not fetch")

    monkeypatch.setattr(page, "safe_get", spy)
    with pytest.raises(page.WebImportError) as e:
        await page.fetch_page(
            "http://localhost:8000/admin", user_agent=UA, max_bytes=1000, timeout=1
        )
    assert e.value.reason == "blocked_address"
    assert calls == []


def test_heading_title_is_plain_text():
    readme = "# [React](https://react.dev/) &middot; [![GitHub license](https://img.shields.io/x.svg)](https://github.com/x) [![npm](https://img.shields.io/y.svg)](https://npm.im/react)\n\nBody."
    assert extract.from_text(readme, "https://raw.githubusercontent.com/f/r/main/README.md").title == "React"
    assert extract.from_text("# Using **hooks** in `React`\n", "https://a.com/x.md").title == "Using hooks in React"



def test_tidy_drops_button_lines_and_stray_escapes():
    raw = (
        "LangChain provides create\\_agent, see \\[1\\].\n\n"
        "Copy pageCopy page\n\n"
        "Precede it with `\\` to escape. Never copy page numbers.\n\n"
        "```\nprint('a\\_b')\n```\n"
    )
    assert extract.tidy(raw) == (
        "LangChain provides create_agent, see [1].\n\n"
        "Precede it with `\\` to escape. Never copy page numbers.\n\n"  # 句子里的 copy page 不动
        "```\nprint('a\\_b')\n```"  # 代码里的反斜杠不动
    )


def test_sites_that_ban_ai_use_are_listed_with_evidence():
    from app.rag.web import rules

    assert rules.ai_prohibited("https://openstax.org/books/psychology-2e/pages/1-introduction")
    assert rules.ai_prohibited("https://assets.OpenStax.org/x.pdf")  # 子域名、大小写一样算
    assert rules.ai_prohibited("https://notopenstax.org/a") is None
    assert rules.ai_prohibited("https://nextjs.org/docs") is None
    for evidence in rules.AI_PROHIBITED_SITES.values():
        assert evidence.startswith("https://")


async def test_ai_prohibited_site_is_refused_before_any_request(monkeypatch):
    import pytest
    from app.rag.web import WebImportError
    from app.rag.web import page as page_mod

    async def no_network(*a, **k):
        raise AssertionError("must not fetch")

    monkeypatch.setattr(page_mod, "safe_get", no_network)
    with pytest.raises(WebImportError) as e:
        await page_mod.fetch_page("https://openstax.org/books/x", user_agent="t", max_bytes=1000, timeout=1)
    assert e.value.reason == "ai_prohibited"


async def test_fake_ip_range_only_when_trusted_and_only_from_dns(monkeypatch):
    import pytest
    from app.core.config import get_settings
    from app.rag.web import fetch

    async def fake_dns(self, host, port, type=0):
        return [(0, 0, 0, "", ("198.18.0.60", port))]

    monkeypatch.setattr(type(__import__("asyncio").get_running_loop()), "getaddrinfo", fake_dns)
    with pytest.raises(fetch.FetchBlocked):  # 默认不放行
        await fetch.resolve_public("nextjs.org", 443)
    fetch.trust_fake_ip_dns(True)
    try:
        assert await fetch.resolve_public("nextjs.org", 443) == "198.18.0.60"
        with pytest.raises(fetch.FetchBlocked):  # 网址里直接写的 IP 仍然挡
            await fetch.resolve_public("198.18.0.60", 443)
    finally:
        fetch.trust_fake_ip_dns(False)

    # 什么时候放行由配置定: 只在开发环境、并且显式打开
    s = get_settings()
    monkeypatch.setattr(s, "web_fetch_dev_fake_ip", True)
    monkeypatch.setattr(s, "environment", "production")
    assert not s.web_fetch_trusts_fake_ip
    monkeypatch.setattr(s, "environment", "development")
    assert s.web_fetch_trusts_fake_ip
