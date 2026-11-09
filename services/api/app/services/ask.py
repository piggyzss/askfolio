"""链路 B 的领域层: 用户提问 → 回答流.

Day 4 的链路 B 只有两头: 提问 和 LLM 生成. 检索, 重排, 组装上下文 (Day 6)
会插在 start_answer 的 "校验归属" 和 "调 LLM" 之间 - 接口, 流式协议, 前端都不用动.
"""

import asyncio
from collections.abc import AsyncGenerator
from datetime import UTC, datetime

import anyio

from app.config import get_settings
from app.db import Database
from app.errors import KnowledgeBaseEmptyError, KnowledgeBaseNotReadyError
from app.llm import (
    ChatMessage,
    Completion,
    GatewayFactory,
    GenerationOptions,
    LLMGateway,
    StreamEvent,
    TextDelta,
)
from app.models import AnswerPreferences, AskHistoryItem, GenerationSettings
from app.repositories import ask_history as history_repo
from app.repositories import documents as doc_repo
from app.repositories import llm_usage as usage_repo
from app.repositories.llm_usage import Source
from app.services import llm_access
from app.services.knowledge_bases import require_owned
from app.services.user_settings import load_preferences

# 系统提示词的固定部分放在常量里, 不拼任何变量: 以后开 prompt caching 时, 前缀稳定才能命中缓存.
# 用户的回答偏好 (语言, 长度) 只追加在最后 (build_system_prompt), 不打乱前面这段.
# Day 4 还没有检索, 所以要明确告诉模型 "你现在没有资料", 免得它假装引用了知识库.
SYSTEM_PROMPT = """\
You are Askfolio, an assistant attached to a user's knowledge base.
Document retrieval is not connected yet, so you cannot see the user's documents.
Answer from general knowledge, and say so briefly when the question seems to be about \
their documents. Format answers in Markdown when it helps (lists, code blocks, tables)."""

_LANGUAGE_RULES = {
    "auto": "Reply in the language the user writes in.",
    "en": "Always reply in English, whatever language the question is in.",
    "zh": "Always reply in Simplified Chinese, whatever language the question is in.",
}
_LENGTH_RULES = {
    "concise": "Keep answers short: a few sentences or a brief list.",
    "balanced": "Keep answers focused: cover what was asked without padding.",
    "detailed": "Give thorough answers: explain the reasoning and add examples where useful.",
}


def build_system_prompt(answer: AnswerPreferences) -> str:
    return f"{SYSTEM_PROMPT}\n{_LANGUAGE_RULES[answer.language]} {_LENGTH_RULES[answer.length]}"


def generation_options(generation: GenerationSettings, source: Source) -> GenerationOptions:
    """用户的模型参数 → 这一次请求的参数. 免费回答 (平台的 key) 的长度不超过平台上限,
    用户没设时也按上限给 - 不然就是网关的默认值 (Claude 16000), 平台额度可能一次用掉很多."""
    max_tokens = generation.max_output_tokens
    if source == "platform":
        cap = get_settings().free_max_output_tokens
        max_tokens = min(max_tokens or cap, cap)
    return GenerationOptions(temperature=generation.temperature, max_tokens=max_tokens)


async def start_answer(
    db: Database,
    platform: LLMGateway | None,
    factory: GatewayFactory,
    owner_id: str,
    kb_id: str,
    question: str,
) -> AsyncGenerator[StreamEvent]:
    """校验归属, 启动 LLM 流, 并**等到第一个事件**再返回.

    为什么要先等第一个事件 (peek)?
    HTTP 响应一旦开始发送, 状态码就已经发出去了, 没法再改.
    如果直接把流交给 StreamingResponse, 那么 "key 无效" "模型过载" 这类
    在开头就会出现的错误, 前端看到的会是 200 + 一个错误事件.
    先在这里把第一块拿到手: 开头就失败 → 抛 LLMError → 正常的 502/503;
    拿到了 → 后面再出错才走流里的 error 事件.

    用谁的 key (平台的免费额度 / 用户自己的) 由 services/llm_access.py 决定.
    扣额度放在所有检查之后: 知识库不存在, 还没有文档这类请求, 不该扣用户的次数.
    """
    # 只有主人能提问: 提问会消耗主人的 LLM 费用. 公开知识库的访客只能看, 不能问.
    # 两项检查必须按顺序: 并发的话, 别人的空知识库可能先报 "没有文档" (409) 而不是 404,
    # 等于告诉对方 "这个 id 存在"
    await require_owned(db, owner_id, kb_id)
    await _require_ready_documents(db, kb_id)

    answer_prefs, generation = await load_preferences(db, owner_id)
    lease = await llm_access.acquire(db, platform, factory, owner_id, datetime.now(UTC))
    events = lease.gateway.stream(
        system=build_system_prompt(answer_prefs),
        messages=[ChatMessage("user", question)],
        options=generation_options(generation, lease.source),
    )
    try:
        first = await anext(events)
    except StopAsyncIteration:
        await llm_access.refund(db, lease)
        return _empty()
    except BaseException:
        # 失败时也要关掉生成器, 让 SDK 释放底层 HTTP 连接;
        # 用户什么都没拿到, 扣掉的免费次数退回去
        await events.aclose()
        await llm_access.refund(db, lease)
        raise
    return _forward(db, lease, owner_id, kb_id, question, first, events)


async def _require_ready_documents(db: Database, kb_id: str) -> None:
    """至少要有一份处理完成的文档, 才值得花钱调 LLM.

    页面上已经按同样的条件禁用了提问框, 这里是后端的同一道检查: 页面只是体验, 不是防线.
    """
    counts = await doc_repo.count_by_status(db, kb_id)
    if not counts:
        raise KnowledgeBaseEmptyError(f"knowledge base {kb_id} has no documents")
    if counts.get("ready", 0) == 0:
        in_flight = counts.get("pending", 0) + counts.get("processing", 0)
        raise KnowledgeBaseNotReadyError(
            f"knowledge base {kb_id} has no ready documents",
            details={"counts": counts},
            # 还有在处理的, 等一会儿就好; 全部失败了, 等多久都一样
            retryable=in_flight > 0,
        )


async def _empty() -> AsyncGenerator[StreamEvent]:
    return
    yield  # 让它成为异步生成器


async def _forward(
    db: Database,
    lease: llm_access.Lease,
    owner_id: str,
    kb_id: str,
    question: str,
    first: StreamEvent,
    rest: AsyncGenerator[StreamEvent],
) -> AsyncGenerator[StreamEvent]:
    """把已经拿到的第一个事件和后面的流接起来, 原样转发; 一边转发一边攒下回答全文.

    结束时记两笔 (见 repositories/ask_history.py):
      看到 Completion (这次的 "账单")  → 记一条用量, 再记一条 completed 的历史
      用户中途停止 (连接断开)          → 记一条 stopped 的历史, 存已经生成的部分
      流到一半出错                      → 什么都不记, 错误照常往上抛
    """
    parts: list[str] = []
    finished = False
    try:
        event = first
        while True:
            if isinstance(event, TextDelta):
                parts.append(event.text)
            elif isinstance(event, Completion):
                now = datetime.now(UTC)
                usage_id = await usage_repo.record(
                    db,
                    user_id=owner_id,
                    kb_id=kb_id,
                    source=lease.source,
                    provider=lease.provider,
                    model=event.model,
                    input_tokens=event.input_tokens,
                    output_tokens=event.output_tokens,
                    now=now,
                )
                await history_repo.record(
                    db,
                    owner_id=owner_id,
                    kb_id=kb_id,
                    question=question,
                    answer="".join(parts),
                    status="completed",
                    source=lease.source,
                    model=event.model,
                    usage_id=usage_id,
                    now=now,
                )
                finished = True
            yield event
            event = await anext(rest)
    except StopAsyncIteration:
        return
    except (asyncio.CancelledError, GeneratorExit):
        # 用户点了停止: 前端断开连接, 这个生成器被取消 (CancelledError) 或被关闭 (GeneratorExit).
        # 两种都不是 Exception 的子类, 所以上面的 "出错" 不会走到这里.
        if not finished and parts:
            # shield: 取消还在生效, 不挡住的话, 这次写库的 await 会立刻再被取消一次
            with anyio.CancelScope(shield=True):
                await history_repo.record(
                    db,
                    owner_id=owner_id,
                    kb_id=kb_id,
                    question=question,
                    answer="".join(parts),
                    status="stopped",
                    source=lease.source,
                    # 没有 Completion, 不知道实际回答的模型: 记请求的那个
                    model=lease.model,
                    usage_id=None,
                    now=datetime.now(UTC),
                )
        raise
    finally:
        # 用户中途断开时, Starlette 会取消这个生成器; 这里把取消传到 SDK 那一层,
        # 关掉和模型服务商的连接 - 模型停止生成, 后面的 token 不再计费.
        await rest.aclose()


async def list_history(
    db: Database, owner_id: str, kb_id: str, *, before: str | None, limit: int
) -> tuple[list[AskHistoryItem], int]:
    """问答历史只给主人看: 问题和回答是主人自己的, 公开知识库的访客也看不到."""
    await require_owned(db, owner_id, kb_id)
    return await history_repo.list_page(db, owner_id, kb_id, before=before, limit=limit)
