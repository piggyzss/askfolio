"""Embedding: 把一段文字变成一个向量 (一串数字), 意思相近的文字, 向量也相近.

链路 A 索引时给每个子块算向量存起来; 链路 B 提问时给问题算向量, 去找最相近的子块 (documents/services/retrieval.py).
两边必须用**同一个模型, 同一个维数** - 不同模型的向量不在同一个 "坐标系" 里, 比不了.
所以 embedding 由平台固定 (config.py 的 embedding_*), 和回答问题的模型 (用户可以换) 分开.

只用 OpenAI 兼容接口 (/embeddings): Gemini, OpenAI, 通义千问都提供; Claude 没有 embedding 接口.

向量在这里**归一化** (长度变成 1): Gemini 返回的向量长度大约 0.58, 不是 1.
归一化以后, 两个向量的余弦相似度就等于点积, 本地算和 Atlas 的 dotProduct 索引都用点积, 结果一致.

限流 (HTTP 429): Gemini 免费层每分钟 100 次, 而且一批里的**每段文字各算一次** -
一篇 100 个子块的文档就用掉一分钟的额度. 所以 patient=True (后台索引) 时, 被限流就按对方说的时间
等一等再接着算, 文档只是处理得慢一点; 提问时 (patient=False) 不等, 直接报 "忙", 用户不用干等半分钟.
"""

import asyncio
import math
import re
from collections.abc import Sequence
from functools import lru_cache
from typing import Protocol, cast

import openai
from openai import AsyncOpenAI

from app.core.config import get_settings
from app.core.errors import LLMUnavailableError, llm_status_error
from app.core.logs import LogEvent, log_event
from app.llm.providers import PROVIDERS, ProviderId

Vector = list[float]

# 一次请求最多带多少段文字. 各家上限不同 (Gemini 100, OpenAI 2048), 取小的
BATCH_SIZE = 100


# 被限流时最多等几次, 每次最多等多久. 超过了就当失败, 交给任务队列的退避重试
_MAX_WAITS = 6
_MAX_WAIT_SECONDS = 65.0


class Embedder(Protocol):
    async def embed(self, texts: Sequence[str], *, patient: bool = False) -> list[Vector]:
        """每段文字一个向量, 顺序和输入一致, 都已归一化.

        patient: 被限流时等一等接着算 (后台索引用); False 时立刻报错 (提问时用).
        """
        ...


def _retry_after(error: openai.RateLimitError) -> float:
    """对方建议等多久: 先看 Retry-After 响应头, 再看 Gemini 写在错误信息里的 "retry in 25.2s"."""
    header = error.response.headers.get("retry-after")
    if header and header.replace(".", "", 1).isdigit():
        return float(header)
    found = re.search(r"retry in ([\d.]+)s", str(error))
    return float(found.group(1)) if found else 30.0

# 归一化：长度变成 1
def normalize(v: Sequence[float]) -> Vector:
    norm = math.sqrt(sum(x * x for x in v))
    return [x / norm for x in v] if norm else list(v)


class OpenAICompatEmbedder:
    #  建好 OpenAI SDK 的客户端
    def __init__(
        self, *, api_key: str, base_url: str | None, model: str, dimensions: int, timeout: float
    ) -> None:
        self._client = AsyncOpenAI(
            api_key=api_key,
            base_url=base_url,
            timeout=openai.Timeout(timeout, connect=5.0),
            # 限流由下面自己处理 (按对方说的时间等); SDK 只重试一次连接类的错误
            max_retries=1,
        )
        self._model = model
        self._dimensions = dimensions

    # 批量_embed_batch计算向量：顺序和输入一致, 归一化
    async def embed(self, texts: Sequence[str], *, patient: bool = False) -> list[Vector]:
        vectors: list[Vector] = []
        for start in range(0, len(texts), BATCH_SIZE):
            batch = list(texts[start : start + BATCH_SIZE])
            vectors.extend(await self._embed_batch(batch, patient=patient))
        return vectors

    async def _embed_batch(self, batch: list[str], *, patient: bool) -> list[Vector]:
        waits = 0
        while True:
            try:
                result = await self._client.embeddings.create(
                    model=self._model, input=batch, dimensions=self._dimensions
                )
                break
            except openai.RateLimitError as e:
                delay = _retry_after(e)
                if not patient or waits >= _MAX_WAITS or delay > _MAX_WAIT_SECONDS:
                    raise llm_status_error(429) from e
                waits += 1
                log_event(LogEvent.EMBEDDING_RATE_LIMITED, wait_seconds=round(delay), attempt=f"{waits}/{_MAX_WAITS}")
                await asyncio.sleep(delay + 1)
            except openai.APIConnectionError as e:
                raise LLMUnavailableError("Embedding request timed out or could not connect") from e
            except openai.APIStatusError as e:
                raise llm_status_error(e.status_code) from e
        # 按 index 排回输入的顺序 (协议没保证返回顺序). Gemini 不填 index, 它按输入顺序返回
        items = result.data
        if all(item.index is not None for item in items):
            items = sorted(items, key=lambda item: item.index)
        if len(items) != len(batch):
            raise LLMUnavailableError(
                f"embedding returned {len(items)} vectors for {len(batch)} texts"
            )
        return [normalize(item.embedding) for item in items]


@lru_cache
def get_embedder() -> Embedder | None:
    """平台的 embedder. 没有可用的 key 时是 None: 文档照常切块, 只是不算向量, 检索什么也找不到.

    测试里用 monkeypatch 换成假实现 (tests/conftest.py), 不联网.
    """
    s = get_settings()
    key = s.embedding_key
    if key is None:
        return None
    # 服务商在启动时已经校验过 (config._embedding_provider_supported): 一定在目录里, 而且是 OpenAI 兼容协议
    provider = PROVIDERS[cast(ProviderId, s.embedding_provider)]
    return OpenAICompatEmbedder(
        api_key=key.get_secret_value(),
        base_url=provider.base_url,
        model=s.embedding_model,
        dimensions=s.embedding_dimensions,
        timeout=s.llm_timeout_seconds,
    )
