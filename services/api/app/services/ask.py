"""链路 B 的领域层：用户提问 → 回答流。

Day 4 的链路 B 只有两头：提问 和 LLM 生成。检索、重排、组装上下文（Day 6）
会插在 start_answer 的「校验归属」和「调 LLM」之间 —— 接口、流式协议、前端都不用动。
"""

from collections.abc import AsyncIterator

from app.db import Database
from app.errors import KnowledgeBaseEmptyError, KnowledgeBaseNotReadyError
from app.llm import ChatMessage, LLMGateway, StreamEvent
from app.repositories import documents as doc_repo
from app.services.knowledge_bases import require_owned

# 系统提示词放在常量里、不拼任何变量：以后开 prompt caching 时，前缀稳定才能命中缓存。
# Day 4 还没有检索，所以要明确告诉模型「你现在没有资料」，免得它假装引用了知识库。
SYSTEM_PROMPT = """\
You are Askfolio, an assistant attached to a user's knowledge base.
Document retrieval is not connected yet, so you cannot see the user's documents.
Answer from general knowledge, say so briefly when the question seems to be about \
their documents, and keep answers concise. Reply in the language the user writes in."""


async def start_answer(
    db: Database, llm: LLMGateway, owner_id: str, kb_id: str, question: str
) -> AsyncIterator[StreamEvent]:
    """校验归属、启动 LLM 流，并**等到第一个事件**再返回。

    为什么要先等第一个事件（peek）？
    HTTP 响应一旦开始发送，状态码就已经发出去了，没法再改。
    如果直接把流交给 StreamingResponse，那么「key 无效」「模型过载」这类
    在开头就会出现的错误，前端看到的会是 200 + 一个错误事件。
    先在这里把第一块拿到手：开头就失败 → 抛 LLMError → 正常的 502/503；
    拿到了 → 后面再出错才走流里的 error 事件。
    """
    # 只有主人能提问：提问会消耗主人的 LLM 费用。公开知识库的访客只能看，不能问
    await require_owned(db, owner_id, kb_id)
    await _require_ready_documents(db, kb_id)

    events = llm.stream(system=SYSTEM_PROMPT, messages=[ChatMessage("user", question)])
    try:
        first = await anext(events)
    except StopAsyncIteration:
        return _empty()
    except BaseException:
        # 失败时也要关掉生成器，让 SDK 释放底层 HTTP 连接
        await events.aclose()  # type: ignore[attr-defined]
        raise
    return _prepend(first, events)


async def _require_ready_documents(db: Database, kb_id: str) -> None:
    """至少要有一份处理完成的文档，才值得花钱调 LLM。

    页面上已经按同样的条件禁用了提问框，这里是后端的同一道检查：页面只是体验，不是防线。
    """
    counts = await doc_repo.count_by_status(db, kb_id)
    if not counts:
        raise KnowledgeBaseEmptyError(f"knowledge base {kb_id} has no documents")
    if counts.get("ready", 0) == 0:
        in_flight = counts.get("pending", 0) + counts.get("processing", 0)
        raise KnowledgeBaseNotReadyError(
            f"knowledge base {kb_id} has no ready documents",
            details={"counts": counts},
            # 还有在处理的，等一会儿就好；全部失败了，等多久都一样
            retryable=in_flight > 0,
        )


async def _prepend(
    first: StreamEvent, rest: AsyncIterator[StreamEvent]
) -> AsyncIterator[StreamEvent]:
    try:
        yield first
        async for event in rest:
            yield event
    finally:
        # 用户中途断开时，Starlette 会取消这个生成器；这里把取消传到 SDK 那一层，
        # 关掉和 Anthropic 的连接 —— 模型停止生成，后面的 token 不再计费。
        await rest.aclose()  # type: ignore[attr-defined]


async def _empty() -> AsyncIterator[StreamEvent]:
    return
    yield  # 让它成为异步生成器
