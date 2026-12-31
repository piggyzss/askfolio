"""运行日志: 事件表的编号规则, 统一的格式; 短信遇到 "我们自己账号的问题" 单独记一类."""

import logging
import re

import pytest
from app.core import tracing
from app.core.errors import PhoneSignInUnavailableError
from app.core.logs import LogEvent, log_event
from app.modules.auth.clients.sms import AliyunSms
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter


def test_codes_are_unique_and_follow_the_pattern() -> None:
    codes = [e.code for e in LogEvent]
    assert len(codes) == len(set(codes))
    assert all(re.fullmatch(r"L\d{4}", c) for c in codes)


def test_one_line_with_code_name_summary_and_fields(caplog) -> None:
    with caplog.at_level(logging.INFO, logger="askfolio"):
        log_event(LogEvent.RERANK_FAILED, error="timeout")
    record = caplog.records[-1]
    assert record.levelno == logging.WARNING  # 级别跟着事件走
    assert record.getMessage() == (
        "[L0304 rerank_failed] rerank failed; kept the retrieval order | error='timeout'"
    )


def test_log_includes_active_trace_and_span_ids(caplog) -> None:
    exporter = InMemorySpanExporter()
    tracing.setup(SimpleSpanProcessor(exporter))
    try:
        with caplog.at_level(logging.INFO, logger="askfolio"):
            with tracing.span("ask"):
                log_event(LogEvent.ASK_COMPLETED, model="test")
        record = caplog.records[-1]
        message = record.getMessage()
        [span] = exporter.get_finished_spans()
        assert f"trace_id='{span.context.trace_id:032x}'" in message
        assert f"span_id='{span.context.span_id:016x}'" in message
    finally:
        tracing.shutdown()


@pytest.mark.parametrize(
    ("provider_code", "event"),
    [
        ("isv.OUT_OF_SERVICE", LogEvent.SMS_ACCOUNT_PROBLEM),  # 欠费停机
        ("Forbidden.RAM", LogEvent.SMS_ACCOUNT_PROBLEM),  # 子账号没权限
        ("isv.SOMETHING_NEW", LogEvent.SMS_PROVIDER_FAILED),  # 没见过的
    ],
)
def test_sms_our_account_problems_are_logged_separately(caplog, provider_code, event) -> None:
    with caplog.at_level(logging.ERROR, logger="askfolio"):
        # 用户那边一样: 都是 "暂时不可用"
        with pytest.raises(PhoneSignInUnavailableError):
            AliyunSms._raise(provider_code, "some message")
    assert caplog.records[-1].getMessage().startswith(f"[{event.code} ")
