"""同样的输入, 直接复用上一次的回答 (不再调模型).

「同样」指发给模型的东西一字不差: 模型、系统提示词 (含回答偏好、记忆、关于你)、每条消息
(含检索到的原文和这一问)、生成参数. 键是这些内容的哈希, 所以不需要「作废」:
文档变了 → 检索到的原文变了 → 键就变了; 记忆、偏好变了也一样. 旧的到期 (answer_cache_seconds) 自己消失.

能命中的场景其实不多: 只有主人能提问 (公开知识库的访客只能看), 所以是「同一个人、同一个知识库、
新开对话问同一句话」, 比如点了两次同一个建议问题. 好处是这种时候一分钱不花、马上出字.

几条规则:
  - 只缓存平台的 key: 用户自己的 key 花的是他自己的钱, 他重问多半就是想要一个新回答
  - 只缓存正常说完的 (stop_reason = end_turn): 被截断、拒答、中途停止的都不存
  - 免费次数照常扣: 规则还是「问一次算一次」, 不因为命中缓存而变 (省下来的是平台的钱)
  - 回放时也一段一段地吐字, 前端的打字效果和正常回答一样
"""

import hashlib
import json
from collections.abc import AsyncGenerator, Sequence
from dataclasses import asdict, dataclass

from app.core import kv
from app.llm import ChatMessage, Completion, GenerationOptions, StreamEvent, TextDelta

PIECE = 24  # 回放时每段多少个字


@dataclass(frozen=True)
class Cached:
    text: str
    model: str


def key(
    provider: str,
    model: str,
    system: str,
    messages: Sequence[ChatMessage],
    options: GenerationOptions,
) -> str:
    raw = json.dumps(
        {
            "provider": provider,
            "model": model,
            "system": system,
            "messages": [[m.role, m.content] for m in messages],
            "options": asdict(options),
        },
        ensure_ascii=False,
        sort_keys=True,
    )
    return "answer:" + hashlib.sha256(raw.encode()).hexdigest()


async def lookup(cache_key: str) -> Cached | None:
    raw = await kv.cached_get(cache_key)  # 共享状态坏了 = 没命中, 照常调模型
    if raw is None:
        return None
    try:
        data = json.loads(raw)
        return Cached(text=str(data["text"]), model=str(data["model"]))
    except (ValueError, KeyError, TypeError):
        return None


async def replay(hit: Cached) -> AsyncGenerator[StreamEvent]:
    """把存下的回答当成一次模型的流吐出来. 用量记 0 个 token: 这次没花钱."""
    for i in range(0, len(hit.text), PIECE):
        yield TextDelta(hit.text[i : i + PIECE])
    yield Completion(model=hit.model, stop_reason="end_turn", input_tokens=0, output_tokens=0)


async def remember(
    events: AsyncGenerator[StreamEvent], cache_key: str, ttl: float
) -> AsyncGenerator[StreamEvent]:
    """原样转发模型的流; 正常说完时把全文存起来."""
    parts: list[str] = []
    try:
        async for event in events:
            if isinstance(event, TextDelta):
                parts.append(event.text)
            elif isinstance(event, Completion) and event.stop_reason == "end_turn" and parts:
                value = json.dumps(
                    {"text": "".join(parts), "model": event.model}, ensure_ascii=False
                )
                await kv.cached_set(cache_key, value.encode(), ttl)
            yield event
    finally:
        await events.aclose()  # 用户中途停止: 关闭传给 SDK, 断开和服务商的连接
