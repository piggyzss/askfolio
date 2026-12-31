"""运行日志: 所有日志事件登记在这一张表里, 只通过 log_event() 打出去.

和 errors.py 的错误码是一个思路, 但给的人不一样:
  错误码    前后端之间的契约, 给用户看的
            (前端按 code 显示文案)
  日志事件  给开发者排查用的, 用户看不到
            (比如 "阿里云账号欠费", 用户只看到 "暂时不可用")

为什么要一张表, 而不是在各处直接 logger.warning("...")
  - 每条日志有一个编号, 在 Railway / 终端里按编号搜 (L0502) 就能找到同一类问题,
    不用猜当时是怎么措辞的
  - 级别跟着事件走, 不由调用处临时决定: 同一件事不会这里是 warning、那里是 error
  - 格式统一: [编号 名字] 一句说明 | 字段=值 ..., 字段用关键字参数传, 不拼进句子里

编号规则: L + 模块 (2 位, 和错误码的模块一样) + 模块内序号 (2 位)
  模块: 00 通用  01 知识库  02 文档 (含后台任务)  03 问答  04 设置 (含平台模型的花费)
        05 登录  06 学习  07 个人资料
  已经用过的编号不改, 不复用 (和错误码一样: 旧日志里的号要一直能对上).

新加一种日志: 在 LogEvent 里加一项 (编号, 级别, 一句说明),
调用处写 log_event(LogEvent.XXX, 字段=值).
"""

import logging
from enum import Enum

import sentry_sdk
from opentelemetry import trace

logger = logging.getLogger("askfolio")

DEBUG, INFO, WARNING, ERROR = logging.DEBUG, logging.INFO, logging.WARNING, logging.ERROR


class LogEvent(Enum):
    """(编号, 级别, 一句说明). 说明是英文, 写给开发者看: 发生了什么, 有什么后果."""

    def __init__(self, code: str, level: int, summary: str) -> None:
        self.code = code
        self.level = level
        self.summary = summary

    # 00 通用
    REQUEST_FAILED_UPSTREAM = (
        "L0001",
        WARNING,
        "a request failed because a dependency (model, SMS, ...) failed; "
        "the user saw a retryable error",
    )

    LLM_BAD_JSON_RETRY = (
        "L0002",
        WARNING,
        "the model's reply was not valid JSON; asked once more before failing",
    )

    KV_UNAVAILABLE = (
        "L0003",
        WARNING,
        "shared state (cache / locks / semaphores in Redis or MongoDB) failed; "
        "fell back (cache miss, gate open) and kept serving",
    )
    LLM_GATE_FULL = (
        "L0004",
        WARNING,
        "too many platform model calls at once; a request waited and was refused (busy)",
    )

    # 02 文档 (后台任务, 索引)
    JOB_LEASE_LOST_RUNNING = (
        "L0201",
        WARNING,
        "job lease lost while running; another worker took over",
    )
    JOB_WILL_RETRY = ("L0202", WARNING, "job attempt failed; scheduled a retry")
    JOB_LEASE_LOST_AT_FINISH = (
        "L0203",
        WARNING,
        "job lease lost before completion; result discarded",
    )
    WORKER_LOOP_CRASHED = (
        "L0204",
        ERROR,
        "unexpected error in the worker loop; the loop keeps running",
    )
    EMBEDDING_RATE_LIMITED = (
        "L0205",
        INFO,
        "embedding provider rate-limited us; waiting before retrying",
    )
    SUGGESTIONS_FAILED = (
        "L0206",
        WARNING,
        "could not generate suggested questions; the document is unaffected",
    )
    # 入库审核拦下了违法内容 (只拦违法的, app/llm/moderation.py): 原文件和文字已删, 文档标成失败. 要人看一眼
    CONTENT_REJECTED = (
        "L0207",
        ERROR,
        "illegal content found while indexing; the original was deleted and the document failed",
    )
    MODERATION_DISABLED = (
        "L0208",
        WARNING,
        "content moderation is not configured outside development; documents are indexed unchecked",
    )
    WEB_PAGE_IMPORTED = ("L0209", INFO, "a web page was imported into a library")
    WEB_IMPORT_REFUSED = ("L0210", INFO, "a web page could not be imported (site rules, login, unsafe address...)")
    VECTOR_INDEX_NOT_UPDATED = (
        "L0211",
        WARNING,
        "could not create or update the Atlas vector index (e.g. quantization not supported on this "
        "tier); search keeps using the existing index. See error; ASKFOLIO_VECTOR_QUANTIZATION=none "
        "turns quantization off",
    )

    # 03 问答
    ASK_COMPLETED = ("L0301", INFO, "answer finished")
    ASK_STREAM_FAILED = (
        "L0302",
        WARNING,
        "model call failed during an answer; the user saw an error event",
    )
    ASK_STREAM_CRASHED = (
        "L0303",
        ERROR,
        "unexpected error during an answer; the user saw an internal error",
    )
    RERANK_FAILED = ("L0304", WARNING, "rerank failed; kept the retrieval order")
    ASK_PACE = ("L0305", INFO, "how fast the model streamed this answer")
    ASK_CONDENSE_FAILED = ("L0306", WARNING, "could not rewrite a follow-up; searched with the raw question")
    ASK_COMPACT_FAILED = ("L0307", WARNING, "could not update the conversation summary; kept the old one")

    # 04 设置 (平台模型的花费)
    PLATFORM_BUDGET_WARNING = (
        "L0401",
        WARNING,
        "platform model spend today passed the warning line; free answers stop at the budget",
    )
    PLATFORM_BUDGET_TRIPPED = (
        "L0402",
        ERROR,
        "platform model spend today reached the daily budget; free answers, rounds and concept maps "
        "are paused until 00:00 UTC (users with their own key are unaffected). Raise "
        "ASKFOLIO_PLATFORM_DAILY_TOKEN_BUDGET if this is real traffic",
    )
    TOO_MANY_ANSWERS = (
        "L0403",
        INFO,
        "a user already had the maximum number of answers in progress; refused another",
    )

    # 05 登录
    DEV_SMS_CODE = ("L0501", WARNING, "development SMS: no message sent, the code is fixed")
    SMS_ACCOUNT_PROBLEM = (
        "L0502",
        ERROR,
        "SMS provider refused because of OUR account (balance, suspension, signature, template "
        "or permission); fix it in the Aliyun console. Users only see 'temporarily unavailable'",
    )
    SMS_PROVIDER_FAILED = ("L0503", ERROR, "SMS provider call failed for an unrecognized reason")
    ACCOUNT_DELETED = ("L0504", INFO, "a user deleted their account; all their data was erased")
    QR_LOGIN_APPROVED = ("L0505", INFO, "a user approved a web sign-in by scanning a QR code in the app")
    SIGN_IN_METHOD_LINKED = ("L0506", INFO, "a sign-in method was linked to a user")
    SIGN_IN_METHOD_UNLINKED = ("L0507", INFO, "a sign-in method was removed from a user")
    ACCESS_TOKEN_CREATED = ("L0508", INFO, "a personal access token was created (for MCP clients)")
    ACCESS_TOKEN_REVOKED = ("L0509", INFO, "a personal access token was revoked")
    SMS_GLOBAL_CAP_HIT = (
        "L0510",
        WARNING,
        "the platform-wide SMS cap (per hour or per day) was reached; phone sign-in codes are refused "
        "until the window resets. Usually someone is pumping SMS",
    )
    SMS_LIMIT_HIT = ("L0511", INFO, "an SMS send was refused by a per-number / per-IP / per-prefix limit")
    ACCESS_TOKEN_RATE_LIMITED = (
        "L0512",
        INFO,
        "an MCP tool call was refused by a per-token (minute / day) or per-user (day) limit, "
        "or the account ran out of stars (limit=stars)",
    )
    MCP_REQUIRES_APP = (
        "L0513",
        INFO,
        "an MCP request with a valid access token was refused (403): its owner has never signed in "
        "in the app, so MCP is locked for them",
    )

    # 06 学习
    DICTATION_FIX_FAILED = (
        "L0603",
        WARNING,
        "could not fix a dictated answer; the user got the raw transcript",
    )
    LEARN_DECIDE_REJECTED = (
        "L0604",
        WARNING,
        "the model's next step in an adaptive round was unusable; asking again or falling back",
    )
    LEARN_MILESTONE_FAILED = (
        "L0620",
        WARNING,
        "checking milestones after a round failed; the round itself is fine",
    )
    LEARN_PREPARE_FAILED = (
        "L0605",
        WARNING,
        "preparing the next step of an adaptive round failed; it will be retried",
    )
    LEARN_REST_FAILED = (
        "L0607",
        WARNING,
        "writing the rest of a round's questions in the background failed; they are written when needed",
    )
    LEARN_REPORT_FAILED = (
        "L0606",
        WARNING,
        "could not write the new study report after an adaptive round; the round itself is saved",
    )
    REPORT_COMMENT_FAILED = (
        "L0602",
        WARNING,
        "could not write the study report comment; the report was saved without it",
    )
    SECTIONING_FALLBACK = (
        "L0601",
        WARNING,
        "model sectioning failed; split the document evenly instead",
    )

    # 08 记忆
    MEMORY_CONSOLIDATE_FAILED = (
        "L0801",
        WARNING,
        "could not update a learner's memories; their activity will be read again next time",
    )

    # 10 知识点图谱
    GRAPH_BUILD_FAILED = (
        "L1001",
        WARNING,
        "building the concept map failed (or one batch of it); the rest is kept",
    )

    # 09 每日后台 Agent
    AGENDA_STEP_FAILED = (
        "L0901",
        WARNING,
        "a step of the daily background run failed; the next run continues from that step",
    )
    AGENDA_LOOP_CRASHED = (
        "L0902",
        ERROR,
        "the daily background run crashed unexpectedly; the loop keeps going and retries next hour",
    )


# 级别是 WARNING, 但也要让 Sentry 收到 (好在 Sentry 里设报警) 的事件.
# Sentry 的日志集成默认只把 ERROR 及以上变成 Sentry 事件 (WARNING 只当面包屑, 不能报警);
# 把它整体调到 WARNING 又会让所有警告 (比如 L0001) 都进 Sentry, 很快用完免费额度.
# 所以只挑这几条单独发. 它们本身一个时间窗只记一次, 不会刷屏.
_ALSO_TO_SENTRY = frozenset({LogEvent.PLATFORM_BUDGET_WARNING, LogEvent.SMS_GLOBAL_CAP_HIT})


def log_event(event: LogEvent, *, exc_info: bool = False, **fields: object) -> None:
    """打一条日志, 比如:
    [L0502 sms_account_problem] 说明 | provider_code='isv.OUT_OF_SERVICE' detail='...'

    exc_info=True: 带上当前正在处理的异常的完整堆栈
    (在 except 里用, 意外的错误才需要).
    ERROR 级别的会被 Sentry 的日志集成自动上报; WARNING 里登记在 _ALSO_TO_SENTRY 的也会上报.
    """
    # 将当前 Span 的上下文自动写进日志，方便从日志反查同一条 Trace。
    # 没有活动 Span 时不添加字段，保持普通日志格式不变。
    span_context = trace.get_current_span().get_span_context()
    if span_context.is_valid:
        fields.setdefault("trace_id", f"{span_context.trace_id:032x}")
        fields.setdefault("span_id", f"{span_context.span_id:016x}")
    parts = [f"[{event.code} {event.name.lower()}] {event.summary}"]
    if fields:
        parts.append(" ".join(f"{key}={value!r}" for key, value in fields.items()))
    message = " | ".join(parts)
    logger.log(event.level, message, exc_info=exc_info)
    if event in _ALSO_TO_SENTRY:
        # 没配 Sentry (本地, 测试) 时什么都不做. fingerprint 按编号分组: 字段不同的几次算同一个问题
        with sentry_sdk.new_scope() as scope:
            scope.fingerprint = [event.code]
            scope.set_tag("log_event", event.code)
            sentry_sdk.capture_message(message, level="warning")
