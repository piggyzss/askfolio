"""timed(): 在一次模型调用的「账单」上补上哪一步和耗时 (成本统计按它分组)."""

import asyncio

import pytest
from app.core import tracing
from app.llm import Completion, TextDelta, timed
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from tests.conftest import FakeLLM


async def test_fills_step_and_timings_on_the_completion() -> None:
    events = [e async for e in timed(FakeLLM(["a", "b"]).stream(system="", messages=[]), "grade")]
    assert [e.text for e in events if isinstance(e, TextDelta)] == ["a", "b"]
    done = events[-1]
    assert isinstance(done, Completion)
    assert (done.step, done.model, done.input_tokens) == ("grade", "fake-model", 12)
    assert done.first_token_ms is not None and done.total_ms is not None
    assert done.total_ms >= done.first_token_ms >= 0


async def test_stopping_early_closes_the_inner_stream() -> None:
    """用户点了停止: 外面的流被关掉, 里面网关的流也要关, SDK 才会释放连接."""
    llm = FakeLLM(["a", "b"])
    events = timed(llm.stream(system="", messages=[]), "ask")
    await anext(events)
    await events.aclose()
    assert llm.closed


async def test_cancelling_stream_does_not_mark_llm_span_as_error() -> None:
    exporter = InMemorySpanExporter()
    tracing.setup(SimpleSpanProcessor(exporter))

    async def upstream():
        yield TextDelta("partial")
        await asyncio.Event().wait()

    stream = timed(upstream(), "ask")
    try:
        assert (await anext(stream)).text == "partial"
        pending = asyncio.create_task(anext(stream))
        await asyncio.sleep(0)
        pending.cancel()
        with pytest.raises(asyncio.CancelledError):
            await pending
    finally:
        await stream.aclose()
        tracing.shutdown()

    [span] = exporter.get_finished_spans()
    assert span.status.status_code.name == "UNSET"
    assert span.attributes["askfolio.stream.interrupted"] is True
