# Askfolio API 的生产镜像。Railway 看到这个文件就用它构建，本地也能 docker build 复现线上环境。
#
# 为什么自己写 Dockerfile，而不用 Railway 的自动检测？
#   自动检测（Railpack）多数时候能用，但 Python 版本、uv 版本、启动命令都是它猜的。
#   Dockerfile 把这些写死：本地 build 出来什么样，线上就是什么样 —— 「在我机器上能跑」的问题从根上消失。

FROM python:3.12-slim

# uv 从官方镜像里拷一个二进制过来，版本和本地开发一致
COPY --from=ghcr.io/astral-sh/uv:0.11.15 /uv /usr/local/bin/uv

WORKDIR /app

# UV_COMPILE_BYTECODE：构建时就编译 .pyc，启动更快
# UV_LINK_MODE=copy：容器里没有跨文件系统的硬链接，省得 uv 每次警告
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

# 先只拷依赖清单装依赖，再拷代码。
# Docker 按层缓存：只改了代码、没改依赖时，下面这层直接复用，构建从几十秒变成几秒。
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project

COPY app ./app
# 运维脚本 (迁移、统计) 也放进镜像: 线上要在 Railway 的终端里跑 (python -m scripts.xxx), 它们只读写数据库, 不影响服务
COPY scripts ./scripts

# 不用 root 跑：万一应用被攻破，攻击者拿到的也只是一个普通用户
RUN useradd --create-home askfolio
USER askfolio

ENV PATH="/app/.venv/bin:$PATH"
EXPOSE 8000

# 几个参数的意义：
#   ${PORT:-8000}         Railway 通过 PORT 环境变量告诉你该监听哪个端口，本地没有就用 8000
#   exec                  让 uvicorn 成为 1 号进程，才能直接收到平台发的 SIGTERM，
#                         走 lifespan 的关闭流程（先停 worker，再断数据库）。
#                         不加 exec 的话 sh 是 1 号进程，信号到不了 uvicorn，平台等超时后直接 kill。
#   --proxy-headers       平台前面有一层负载均衡，客户端真实 IP 和协议在 X-Forwarded-* 头里
#   单进程（不加 --workers）  worker 跑在进程内，多进程 = 多个 worker；要扩容就加实例数，见 day03.md
#   拆成两种实例：同一个镜像，在 Railway 上建两个服务，环境变量 ASKFOLIO_ROLE=api / worker（默认 all 两样都做），
#                 见 docs/engineering/scale-checklist.md「怎么拆」
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
