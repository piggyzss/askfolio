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
  模块: 00 通用  01 知识库  02 文档 (含后台任务)  03 问答  04 设置
        05 登录  06 学习  07 个人资料
  已经用过的编号不改, 不复用 (和错误码一样: 旧日志里的号要一直能对上).

新加一种日志: 在 LogEvent 里加一项 (编号, 级别, 一句说明),
调用处写 log_event(LogEvent.XXX, 字段=值).
"""

import logging
from enum import Enum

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
    LEARN_PREPARE_FAILED = (
        "L0605",
        WARNING,
        "preparing the next step of an adaptive round failed; it will be retried",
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


def log_event(event: LogEvent, *, exc_info: bool = False, **fields: object) -> None:
    """打一条日志, 比如:
    [L0502 sms_account_problem] 说明 | provider_code='isv.OUT_OF_SERVICE' detail='...'

    exc_info=True: 带上当前正在处理的异常的完整堆栈
    (在 except 里用, 意外的错误才需要).
    ERROR 级别的会被 Sentry 的日志集成自动上报.
    """
    parts = [f"[{event.code} {event.name.lower()}] {event.summary}"]
    if fields:
        parts.append(" ".join(f"{key}={value!r}" for key, value in fields.items()))
    logger.log(event.level, " | ".join(parts), exc_info=exc_info)
