"""内容审核: 入库时判断一份文档里有没有**违法**内容 (docs/ideas/platform/content-safety.md).

作者定的规矩: **只拦违法的**, 不按话题拦. 战争、暴力、性教育、医学都是正常的学习资料;
真正要拦的是法律上绝对不行的东西 —— 目前就是「涉及未成年人的性内容」. 所以只看这一个类别 (ILLEGAL),
别的类别 (成人性内容、暴力、仇恨…) 被标出来也不拦: 那是上传者自己知识库里的事.

用 OpenAI 的审核接口 (omni-moderation): 有专门的 sexual/minors 类别, 文字和图片都能判, 目前对 API 用户免费.
文字每段一项、多段一次请求; 拍照上传的原图也要判 (图片里可能没有字).

接口暂时不可用 (超时、限流、5xx) 时抛 LLMUnavailableError: 入库任务会过一会儿重试 —— 不会因为审核没跑成就当成「没问题」放过.
"""

import base64
from collections.abc import Sequence
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import openai
from openai import AsyncOpenAI

from app.core.config import get_settings
from app.core.errors import LLMUnavailableError, llm_status_error
from app.core.logs import LogEvent, log_event

# 只拦这些类别 (名字是审核接口返回的类别名)
ILLEGAL = frozenset({"sexual/minors"})

# 一次请求最多几段, 每段最多多少字: 接口对单项长度有上限, 分开判也更容易指出是哪一段
BATCH = 32
PIECE_CHARS = 2000

DEFAULT_MODEL = "omni-moderation-latest"


@dataclass(frozen=True)
class Verdict:
    illegal: bool
    category: str | None = None  # 哪一类 (sexual/minors)
    index: int | None = None  # 第几段 / 第几张图出的问题 (给日志和人工复核用, 不给用户看原文)


CLEAN = Verdict(illegal=False)


def pieces(texts: Sequence[str]) -> list[tuple[int, str]]:
    """把每段文字切成不超过 PIECE_CHARS 的小段, 记着来自第几段."""
    out: list[tuple[int, str]] = []
    for i, text in enumerate(texts):
        for start in range(0, len(text), PIECE_CHARS):
            piece = text[start : start + PIECE_CHARS].strip()
            if piece:
                out.append((i, piece))
    return out


def _flagged(categories: dict[str, object]) -> str | None:
    for name in ILLEGAL:
        if categories.get(name):
            return name
    return None


class Moderator:
    def __init__(
        self, api_key: str, model: str = DEFAULT_MODEL, client: AsyncOpenAI | None = None
    ) -> None:
        self._client = client or AsyncOpenAI(api_key=api_key, max_retries=2, timeout=30)
        self._model = model

    async def _ask(self, inputs: list[Any]) -> list[dict[str, object]]:
        try:
            r = await self._client.moderations.create(model=self._model, input=inputs)
        except openai.APIStatusError as e:
            raise llm_status_error(e.status_code) from e
        except (openai.APIConnectionError, openai.APITimeoutError) as e:
            raise LLMUnavailableError("moderation is unreachable") from e
        # by_alias: 拿到接口原本的类别名 (sexual/minors), 而不是 SDK 里的属性名 (sexual_minors)
        return [res.categories.model_dump(by_alias=True) for res in r.results]

    async def check_texts(self, texts: Sequence[str]) -> Verdict:
        items = pieces(texts)
        for start in range(0, len(items), BATCH):
            batch = items[start : start + BATCH]
            results = await self._ask([p for _, p in batch])
            for (source, _), categories in zip(batch, results, strict=True):
                if category := _flagged(categories):
                    return Verdict(illegal=True, category=category, index=source)
        return CLEAN

    async def check_images(self, jpegs: Sequence[bytes]) -> Verdict:
        for i, jpeg in enumerate(jpegs):
            url = "data:image/jpeg;base64," + base64.b64encode(jpeg).decode()
            results = await self._ask([{"type": "image_url", "image_url": {"url": url}}])
            if category := _flagged(results[0]):
                return Verdict(illegal=True, category=category, index=i)
        return CLEAN


@lru_cache
def get_moderator() -> Moderator | None:
    """没配 key 就不审核 (开发环境); 线上没配时记一条警告 (每个进程一次), 提醒去配."""
    s = get_settings()
    if s.moderation_api_key is None:
        if s.environment != "development":
            log_event(LogEvent.MODERATION_DISABLED)
        return None
    return Moderator(s.moderation_api_key.get_secret_value(), s.moderation_model)

