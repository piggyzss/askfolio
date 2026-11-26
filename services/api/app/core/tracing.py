"""链路追踪 (可观测): 每次运行留下一条完整的轨迹 (docs/ideas/agent/learner-agent.md 第 6 项, 通用知识 docs/learning/agent/observability.md).

按 OpenTelemetry (OTel) 的标准打点, 数据发到哪只是配置, 代码里不认任何一家:

    ASKFOLIO_TRACING=off       不记 (默认)
    ASKFOLIO_TRACING=console   打在控制台 (本地看一眼)
    ASKFOLIO_TRACING=langfuse  发到 Langfuse (要 ASKFOLIO_LANGFUSE_PUBLIC_KEY / _SECRET_KEY; 它接收 OTLP)
    ASKFOLIO_TRACING=otlp      发到任意 OTLP 地址 (ASKFOLIO_OTLP_ENDPOINT): 自己部署的 Langfuse、Phoenix、Jaeger…

一条轨迹 = 一棵 span 树. 本项目的 span:
    ask / learn.* / agenda.run / memory.consolidate / graph.build / coding.*   一次运行 (根)
      ├─ llm.<step>        一次模型调用 (app/llm/timing.py): 模型、token、耗时, 按 OTel GenAI 约定命名
      ├─ agent.turn        智能体的一轮 (要调哪些工具)
      ├─ tool.<name>       一次工具调用: 参数、结果摘要、出没出错
      └─ retrieve / sandbox.run …

**隐私**: 内容 (提示词、回答、用户的提问) 只在 ASKFOLIO_TRACE_CONTENT=true 时记 (开发环境默认开, 其他环境默认关).
关着时只记元数据: 哪一步、模型、token、耗时、调了哪个工具、成功还是失败. 用户的文档不会发到第三方.
"""

import base64
import contextlib
import functools
from collections.abc import Awaitable, Callable, Iterator
from typing import Any, TypeVar

from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import Span, SpanProcessor, TracerProvider
from opentelemetry.sdk.trace.export import (
    BatchSpanProcessor,
    ConsoleSpanExporter,
    SpanExporter,
)
from opentelemetry.trace import Status, StatusCode

from app.core.config import get_settings

CONTENT_MAX_CHARS = 4000
F = TypeVar("F", bound=Callable[..., Awaitable[Any]])

_tracer = trace.get_tracer("askfolio")
_provider: TracerProvider | None = None
_content = False


def setup(processor: SpanProcessor | None = None) -> None:
    """启动时调用一次 (main.py 的 lifespan). processor 给测试用 (内存里收 span)."""
    global _provider, _content, _tracer
    s = get_settings()
    _content = s.trace_content if s.trace_content is not None else s.environment == "development"
    if processor is None:
        exporter = _exporter()
        if exporter is None:
            return
        processor = BatchSpanProcessor(exporter)
    _provider = TracerProvider(
        resource=Resource.create(
            {"service.name": "askfolio-api", "deployment.environment": s.environment}
        )
    )
    _provider.add_span_processor(processor)
    _tracer = _provider.get_tracer("askfolio")


def shutdown() -> None:
    """关机时把还没发出去的 span 发完."""
    global _provider, _tracer
    if _provider is not None:
        _provider.shutdown()
    _provider = None
    _tracer = trace.get_tracer("askfolio")


def _exporter() -> SpanExporter | None:
    s = get_settings()
    if s.tracing == "console":
        return ConsoleSpanExporter()
    if s.tracing in ("langfuse", "otlp"):
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter

        if s.tracing == "otlp":
            return OTLPSpanExporter(endpoint=s.otlp_endpoint)
        if s.langfuse_public_key is None or s.langfuse_secret_key is None:
            return None
        # Langfuse 接收 OTLP: 地址是 <host>/api/public/otel/v1/traces, 认证是 Basic (公钥:私钥)
        token = base64.b64encode(
            f"{s.langfuse_public_key}:{s.langfuse_secret_key.get_secret_value()}".encode()
        ).decode()
        return OTLPSpanExporter(
            endpoint=f"{s.langfuse_host.rstrip('/')}/api/public/otel/v1/traces",
            headers={"Authorization": f"Basic {token}"},
        )
    return None


def content_enabled() -> bool:
    return _content


@contextlib.contextmanager
def span(name: str, **attributes: Any) -> Iterator[Span]:
    """开一个 span (挂在当前的 span 下面). 抛异常时记下错误再往上抛. 没开追踪时开销几乎为零."""
    with _tracer.start_as_current_span(name, record_exception=False) as s:
        set_attributes(s, **attributes)
        try:
            yield s  # type: ignore[misc]
        except BaseException as e:
            s.set_status(Status(StatusCode.ERROR, type(e).__name__))
            s.set_attribute("error.type", type(e).__name__)
            raise


def start_root(name: str, **attributes: Any) -> Any:
    """开一个不自动结束的 span: 流式回答这种「跨好几次 await、由别人消费」的运行用它当根.
    用 use(root) 让一段代码挂在它下面, 最后 root.end()."""
    s = _tracer.start_span(name)
    set_attributes(s, **attributes)
    return s


@contextlib.contextmanager
def use(root: Any) -> Iterator[None]:
    with trace.use_span(
        root, end_on_exit=False, record_exception=False, set_status_on_exception=False
    ):
        yield


def set_attributes(s: Any, **attributes: Any) -> None:
    for key, value in attributes.items():
        if value is None:
            continue
        s.set_attribute(key, value if isinstance(value, (str, bool, int, float)) else str(value))


def content(s: Any, key: str, text: str | None) -> None:
    """记一段内容 (提示词、回答、提问): 只在允许记内容时记, 超长截断."""
    if _content and text:
        s.set_attribute(key, text[:CONTENT_MAX_CHARS])


def annotate(**attributes: Any) -> None:
    """给当前的 span 加属性 (比如问答判断出来的难度)."""
    set_attributes(trace.get_current_span(), **attributes)


def fail(s: Any, error: BaseException) -> None:
    s.set_status(Status(StatusCode.ERROR, type(error).__name__))
    s.set_attribute("error.type", type(error).__name__)


def traced(name: str) -> Callable[[F], F]:
    """装饰一个 async 函数: 每次调用开一个 span (后台运行、出题判题这类「一次运行」用它当根)."""

    def wrap(fn: F) -> F:
        @functools.wraps(fn)
        async def inner(*args: Any, **kwargs: Any) -> Any:
            with span(name):
                return await fn(*args, **kwargs)

        return inner  # type: ignore[return-value]

    return wrap
