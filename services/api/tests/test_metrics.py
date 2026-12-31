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




def test_ask_stream_outcomes_use_bounded_labels() -> None:
    reader = InMemoryMetricReader()
    metrics.setup(reader)
    try:
        for outcome in ("completed", "stopped", "failed", "timeout", "incomplete"):
            metrics.record_ask_stream_outcome(outcome)
        data = reader.get_metrics_data()
        assert data is not None
        points = [
            point
            for resource in data.resource_metrics
            for scope in resource.scope_metrics
            for metric in scope.metrics
            if metric.name == "askfolio.ask.answer.stream.outcomes"
            for point in metric.data.data_points
        ]
        assert {point.attributes["outcome"] for point in points} == {
            "completed", "stopped", "failed", "timeout", "incomplete"
        }
        assert sum(point.value for point in points) == 5
        assert all(set(point.attributes) == {"outcome"} for point in points)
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


def test_answer_generation_metrics_include_tokens_latency_and_known_cost() -> None:
    reader = InMemoryMetricReader()
    metrics.setup(reader)
    try:
        metrics.record_answer_generation(
            input_tokens=900,
            output_tokens=210,
            cached_input_tokens=400,
            duration_ms=820,
            first_token_ms=190,
            estimated_cost_usd=0.00123,
        )
        data = reader.get_metrics_data()
        assert data is not None
        values = {
            metric.name: metric.data.data_points[0]
            for resource in data.resource_metrics
            for scope in resource.scope_metrics
            for metric in scope.metrics
        }
        assert values["askfolio.ask.answer.completions"].value == 1
        assert values['askfolio.ask.answer.tokens.input'].value == 900
        assert values['askfolio.ask.answer.tokens.output'].value == 210
        assert values['askfolio.ask.answer.tokens.cached_input'].value == 400
        assert values["askfolio.ask.answer.duration"].sum == 820
        assert values['askfolio.ask.answer.first_token'].sum == 190
        assert values['askfolio.ask.answer.estimated_cost'].sum == 0.00123
    finally:
        metrics.shutdown()


def test_answer_generation_metrics_skip_unknown_cost_and_missing_timings() -> None:
    reader = InMemoryMetricReader()
    metrics.setup(reader)
    try:
        metrics.record_answer_generation(
            input_tokens=0,
            output_tokens=0,
            duration_ms=None,
            first_token_ms=None,
            estimated_cost_usd=None,
        )
        data = reader.get_metrics_data()
        assert data is not None
        names = {
            metric.name
            for resource in data.resource_metrics
            for scope in resource.scope_metrics
            for metric in scope.metrics
        }
        assert "askfolio.ask.answer.estimated_cost" not in names
        assert 'askfolio.ask.answer.duration' not in names
        assert 'askfolio.ask.answer.first_token' not in names
    finally:
        metrics.shutdown()
