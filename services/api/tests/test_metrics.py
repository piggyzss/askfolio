"""Research Agent OpenTelemetry Metrics 的低基数与聚合行为测试。"""

from app.core import metrics
from opentelemetry.sdk.metrics.export import InMemoryMetricReader


def test_research_metrics_are_recorded_with_bounded_attributes() -> None:
    reader = InMemoryMetricReader()
    metrics.setup(reader)
    try:
        metrics.record_research_run(
            stop_reason="tool_limit",
            duration_ms=125.5,
            tool_calls=6,
            executed_tool_calls=4,
            repeated_tool_calls=2,
            tool_errors=1,
            evidence_count=3,
            evidence_chars=1200,
            input_tokens=700,
            output_tokens=140,
            cached_input_tokens=300,
        )
        data = reader.get_metrics_data()
        assert data is not None
        values = {
            metric.name: metric.data.data_points[0]
            for resource in data.resource_metrics
            for scope in resource.scope_metrics
            for metric in scope.metrics
        }
        assert values["askfolio.agent.runs"].value == 1
        assert values["askfolio.agent.tool.call.attempts"].value == 6
        assert values["askfolio.agent.tool.dispatch.attempts"].value == 4
        assert values["askfolio.agent.tool.call.executed"].value == 4
        assert values["askfolio.agent.tool.call.repeated"].value == 2
        assert values["askfolio.agent.tool.errors"].value == 1
        assert values["askfolio.agent.duration"].count == 1
        assert values["askfolio.agent.duration"].sum == 125.5
        assert values["askfolio.agent.tool.calls.per_run"].sum == 6
        assert values["askfolio.agent.evidence.count"].sum == 3
        assert values["askfolio.agent.evidence.chars"].sum == 1200
        assert values["askfolio.agent.tokens.input"].value == 700
        assert values["askfolio.agent.tokens.output"].value == 140
        assert values["askfolio.agent.tokens.cached_input"].value == 300
        assert dict(values["askfolio.agent.runs"].attributes) == {"stop_reason": "tool_limit"}
        assert "user_id" not in values["askfolio.agent.runs"].attributes
    finally:
        metrics.shutdown()


def test_metrics_are_noop_when_not_configured() -> None:
    metrics.shutdown()
    metrics.record_research_run(
        stop_reason="model_finished",
        duration_ms=1,
        tool_calls=0,
        executed_tool_calls=0,
        repeated_tool_calls=0,
        tool_errors=0,
        evidence_count=0,
        evidence_chars=0,
        input_tokens=0,
        output_tokens=0,
        cached_input_tokens=0,
    )
