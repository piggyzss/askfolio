"""低基数 OpenTelemetry Metrics。与 Trace 独立启用，默认不导出任何指标。"""

from typing import Any, Literal

from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import (
    ConsoleMetricExporter,
    MetricReader,
    PeriodicExportingMetricReader,
)
from opentelemetry.sdk.resources import Resource

from app.core.config import get_settings

_provider: MeterProvider | None = None
_runs: Any = None
_tool_attempts: Any = None
_tool_dispatch_attempts: Any = None
_tool_executed: Any = None
_tool_repeated: Any = None
_tool_errors: Any = None
_duration_ms: Any = None
_tool_calls_per_run: Any = None
_evidence_count: Any = None
_evidence_chars: Any = None
_input_tokens: Any = None
_output_tokens: Any = None
_cached_input_tokens: Any = None
_answer_completions: Any = None
_answer_input_tokens: Any = None
_answer_output_tokens: Any = None
_answer_cached_input_tokens: Any = None
_answer_duration_ms: Any = None
_answer_first_token_ms: Any = None
_answer_estimated_cost_usd: Any = None
_ask_stream_outcomes: Any = None

StopReason = Literal["model_finished", "tool_limit", "model_error"]
AskStreamOutcome = Literal["completed", "stopped", "failed", "timeout", "incomplete"]


def setup(reader: MetricReader | None = None) -> None:
    """按配置启动指标导出；reader 仅供测试注入内存读取器。"""
    global _provider, _runs, _tool_attempts, _tool_dispatch_attempts, _tool_executed, _tool_repeated
    global _tool_errors, _duration_ms, _tool_calls_per_run, _evidence_count, _evidence_chars
    global _input_tokens, _output_tokens, _cached_input_tokens
    global _answer_completions, _answer_input_tokens, _answer_output_tokens, _answer_cached_input_tokens
    global _answer_duration_ms, _answer_first_token_ms, _answer_estimated_cost_usd
    global _ask_stream_outcomes
    shutdown()
    settings = get_settings()
    if reader is None:
        if settings.metrics == "off":
            return
        if settings.metrics == "console":
            reader = PeriodicExportingMetricReader(ConsoleMetricExporter())
        elif settings.metrics == "otlp":
            if not settings.otlp_metrics_endpoint:
                raise ValueError(
                    "ASKFOLIO_OTLP_METRICS_ENDPOINT is required when ASKFOLIO_METRICS=otlp"
                )
            from opentelemetry.exporter.otlp.proto.http.metric_exporter import OTLPMetricExporter

            reader = PeriodicExportingMetricReader(
                OTLPMetricExporter(endpoint=settings.otlp_metrics_endpoint)
            )
    if reader is None:
        return
    _provider = MeterProvider(
        resource=Resource.create(
            {"service.name": "askfolio-api", "deployment.environment": settings.environment}
        ),
        metric_readers=[reader],
    )
    meter = _provider.get_meter("askfolio")
    _runs = meter.create_counter("askfolio.agent.runs", unit="{run}")
    _tool_attempts = meter.create_counter("askfolio.agent.tool.call.attempts", unit="{call}")
    _tool_dispatch_attempts = meter.create_counter("askfolio.agent.tool.dispatch.attempts", unit="{call}")
    _tool_executed = meter.create_counter("askfolio.agent.tool.call.executed", unit="{call}")
    _tool_repeated = meter.create_counter("askfolio.agent.tool.call.repeated", unit="{call}")
    _tool_errors = meter.create_counter("askfolio.agent.tool.errors", unit="{error}")
    _duration_ms = meter.create_histogram("askfolio.agent.duration", unit="ms")
    _tool_calls_per_run = meter.create_histogram("askfolio.agent.tool.calls.per_run", unit="{call}")
    _evidence_count = meter.create_histogram("askfolio.agent.evidence.count", unit="{passage}")
    _evidence_chars = meter.create_histogram("askfolio.agent.evidence.chars", unit="By")
    _input_tokens = meter.create_counter("askfolio.agent.tokens.input", unit="{token}")
    _output_tokens = meter.create_counter("askfolio.agent.tokens.output", unit="{token}")
    _cached_input_tokens = meter.create_counter("askfolio.agent.tokens.cached_input", unit="{token}")
    _answer_completions = meter.create_counter("askfolio.ask.answer.completions", unit="{completion}")
    _answer_input_tokens = meter.create_counter("askfolio.ask.answer.tokens.input", unit="{token}")
    _answer_output_tokens = meter.create_counter("askfolio.ask.answer.tokens.output", unit="{token}")
    _answer_cached_input_tokens = meter.create_counter("askfolio.ask.answer.tokens.cached_input", unit="{token}")
    _answer_duration_ms = meter.create_histogram("askfolio.ask.answer.duration", unit="ms")
    _answer_first_token_ms = meter.create_histogram("askfolio.ask.answer.first_token", unit="ms")
    _answer_estimated_cost_usd = meter.create_histogram("askfolio.ask.answer.estimated_cost", unit="USD")
    _ask_stream_outcomes = meter.create_counter("askfolio.ask.answer.stream.outcomes", unit="{stream}")


def shutdown() -> None:
    """导出剩余指标并释放 Provider。"""
    global _provider, _runs, _tool_attempts, _tool_dispatch_attempts, _tool_executed, _tool_repeated
    global _tool_errors, _duration_ms, _tool_calls_per_run, _evidence_count, _evidence_chars
    global _input_tokens, _output_tokens, _cached_input_tokens
    global _answer_completions, _answer_input_tokens, _answer_output_tokens, _answer_cached_input_tokens
    global _answer_duration_ms, _answer_first_token_ms, _answer_estimated_cost_usd
    global _ask_stream_outcomes
    if _provider is not None:
        _provider.force_flush()
        _provider.shutdown()
    _provider = None
    _runs = _tool_attempts = _tool_dispatch_attempts = _tool_executed = _tool_repeated = _tool_errors = None
    _duration_ms = _tool_calls_per_run = _evidence_count = _evidence_chars = None
    _input_tokens = _output_tokens = _cached_input_tokens = None
    _answer_completions = _answer_input_tokens = _answer_output_tokens = _answer_cached_input_tokens = None
    _answer_duration_ms = _answer_first_token_ms = _answer_estimated_cost_usd = None
    _ask_stream_outcomes = None


def record_ask_stream_outcome(outcome: AskStreamOutcome) -> None:
    """记录最终答案流的结束状态；仅使用固定枚举标签。"""
    if _provider is None:
        return
    _ask_stream_outcomes.add(1, {"outcome": outcome})


def record_research_run(
    *,
    stop_reason: StopReason,
    duration_ms: float,
    tool_calls: int,
    executed_tool_calls: int,
    repeated_tool_calls: int,
    tool_errors: int,
    evidence_count: int,
    evidence_chars: int,
    input_tokens: int = 0,
    output_tokens: int = 0,
    cached_input_tokens: int = 0,
) -> None:
    """记录一次完成的 Research Agent 运行；不附加用户、任务、Trace 或文档标识。"""
    if _provider is None:
        return
    attributes = {"stop_reason": stop_reason}
    _runs.add(1, attributes)
    _tool_attempts.add(tool_calls, attributes)
    _tool_dispatch_attempts.add(max(0, tool_calls - repeated_tool_calls), attributes)
    _tool_executed.add(executed_tool_calls, attributes)
    _tool_repeated.add(repeated_tool_calls, attributes)
    _tool_errors.add(tool_errors, attributes)
    _duration_ms.record(duration_ms, attributes)
    _tool_calls_per_run.record(tool_calls, attributes)
    _evidence_count.record(evidence_count, attributes)
    _evidence_chars.record(evidence_chars, attributes)
    _input_tokens.add(max(0, input_tokens), attributes)
    _output_tokens.add(max(0, output_tokens), attributes)
    _cached_input_tokens.add(max(0, cached_input_tokens), attributes)


def record_answer_generation(
    *,
    input_tokens: int,
    output_tokens: int,
    cached_input_tokens: int = 0,
    duration_ms: int | None = None,
    first_token_ms: int | None = None,
    estimated_cost_usd: float | None = None,
) -> None:
    """记录一次最终答案生成；缓存命中会以 0 Token 记录，不虚增模型用量。"""
    if _provider is None:
        return
    _answer_completions.add(1)
    _answer_input_tokens.add(max(0, input_tokens))
    _answer_output_tokens.add(max(0, output_tokens))
    _answer_cached_input_tokens.add(max(0, cached_input_tokens))
    if duration_ms is not None:
        _answer_duration_ms.record(max(0, duration_ms))
    if first_token_ms is not None:
        _answer_first_token_ms.record(max(0, first_token_ms))
    if estimated_cost_usd is not None:
        _answer_estimated_cost_usd.record(max(0.0, estimated_cost_usd))
