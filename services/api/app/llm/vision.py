"""识别照片: 把一页照片 (课本, 讲义, 手写笔记) 照抄成 Markdown 文字. 拍照上传用 (docs/ideas/rag/photo-upload.md).

和 embedding 一样由平台固定用 Gemini (config.py 的 photo_model, gemini_key):
用户自己填的服务商可能不支持图片, 而且识别结果要存下来当规范文本, 不该随用户换模型而变.
走 Gemini 的 OpenAI 兼容地址 (和 embeddings.py 一样只用 OpenAI SDK): 图片用 base64 的 data URL 传.

为什么一页一次请求: 一页出错只重试那一页; 页的顺序在上传时就定死, 引用能指到「第几张照片」.

「可靠」靠三件事 (都在这个文件里):
  1. 提示词只让它照抄: 不纠错, 不翻译, 不补全; 看不清写 [?]; 没有字就只回 NO_TEXT
  2. 检查输出能不能信: 被长度截断, 原地打转 (同一行重复很多遍), 空的 —— 都当这一页失败, 不存半截结果
  3. 结果只识别一次: 调用方把结果存下来, 以后重试, 重建索引都用存下的 (重新识别结果可能不同, 引用会错位)
"""

import base64
import re
from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol

import openai
from openai import AsyncOpenAI

from app.core.config import get_settings
from app.core.errors import LLMUnavailableError, PhotoUnreadableError, llm_status_error
from app.llm.providers import PROVIDERS
from app.llm.types import Completion

# 一页最多输出多少 token: 一整页密密麻麻的小字大约 2-3k token, 留足余量; 超过多半是在原地打转
MAX_OUTPUT_TOKENS = 8192

NO_TEXT = "NO_TEXT"

PROMPT = f"""You transcribe a photo of study material (a textbook page, a handout, or handwritten notes) into Markdown.

Copy exactly what is written. Rules:
1. Transcribe only the text you can see, in reading order. Do not translate, summarize, explain, correct mistakes, or complete cut-off sentences.
2. Keep the original language(s), wording and punctuation. Chinese stays Chinese, English stays English.
3. Use Markdown structure only where the page shows it: headings for headings, lists for lists, **bold** for bold.
4. Math: inline as $...$, displayed formulas as $$...$$ (LaTeX).
5. Tables: Markdown tables. Keep every row and column; leave a cell empty if it is empty.
6. If a word or symbol is unreadable, write [?] in its place. Never guess.
7. Skip running headers, footers and page numbers. Do not describe pictures or diagrams; copy only text inside them.
8. If the photo contains no readable text, reply with exactly {NO_TEXT}.

Reply with the Markdown only: no code fences, no comments, no preamble."""


@dataclass(frozen=True)
class Transcript:
    """模型的原样输出 + 账单. 调用方先记账 (不管结果能不能用, 钱都花了), 再用 check() 判断能不能用."""

    raw: str
    finish_reason: str | None
    completion: Completion


class Transcriber(Protocol):
    async def transcribe(self, image: bytes, mime: str) -> Transcript:
        """一页照片 → 模型的原样输出. 服务暂时不可用抛 LLMUnavailableError (可以重试)."""
        ...


_FENCE = re.compile(r"^```(?:markdown|md)?\s*\n(.*?)\n?```\s*$", re.DOTALL)


def clean(text: str) -> str:
    """去掉模型偶尔包上的 ```markdown 代码块, 首尾空白."""
    text = text.strip()
    found = _FENCE.match(text)
    return found.group(1).strip() if found else text


def looks_looping(text: str, *, min_repeats: int = 8) -> bool:
    """模型原地打转: 同一行 (5 个字以上) 连续出现很多次. 正常的页面不会这样 (表格的分隔行除外)."""
    run, last = 1, None
    for line in (ln.strip() for ln in text.splitlines()):
        if not line:
            continue
        if line == last and len(line) >= 5 and not set(line) <= set("|-: "):
            run += 1
            if run >= min_repeats:
                return True
        else:
            run, last = 1, line
    return False


def check(text: str, finish_reason: str | None) -> str:
    """模型的输出能不能当这一页的文字. 不能就抛 PhotoUnreadableError (不存半截结果)."""
    if finish_reason == "length":
        raise PhotoUnreadableError("Transcription was cut off", details={"reason": "too_long"})
    text = clean(text)
    if not text or text == NO_TEXT:
        raise PhotoUnreadableError("No readable text on this photo", details={"reason": "no_text"})
    if looks_looping(text):
        raise PhotoUnreadableError("Transcription repeated itself", details={"reason": "looping"})
    return text


class GeminiTranscriber:
    def __init__(self, *, api_key: str, model: str, timeout: float) -> None:
        self._client = AsyncOpenAI(
            api_key=api_key,
            base_url=PROVIDERS["gemini"].base_url,
            timeout=openai.Timeout(timeout, connect=5.0),
            max_retries=1,
        )
        self._model = model

    async def transcribe(self, image: bytes, mime: str) -> Transcript:
        data_url = f"data:{mime};base64,{base64.b64encode(image).decode()}"
        try:
            result = await self._client.chat.completions.create(
                model=self._model,
                max_tokens=MAX_OUTPUT_TOKENS,
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": PROMPT},
                            {"type": "image_url", "image_url": {"url": data_url}},
                        ],
                    }
                ],
            )
        except openai.APIConnectionError as e:
            raise LLMUnavailableError("Photo transcription timed out or could not connect") from e
        except openai.APIStatusError as e:
            raise llm_status_error(e.status_code) from e
        choice = result.choices[0] if result.choices else None
        finish = choice.finish_reason if choice else None
        usage = result.usage
        completion = Completion(
            model=result.model or self._model,
            stop_reason=finish,
            input_tokens=usage.prompt_tokens if usage else 0,
            output_tokens=usage.completion_tokens if usage else 0,
            step="photo",
        )
        return Transcript((choice.message.content or "") if choice else "", finish, completion)


@lru_cache
def get_transcriber() -> Transcriber | None:
    """平台的识别器. 没有 Gemini key 时是 None (拍照上传用不了). 测试里用 monkeypatch 换成假实现."""
    s = get_settings()
    key = s.gemini_key
    if key is None:
        return None
    return GeminiTranscriber(api_key=key.get_secret_value(), model=s.photo_model, timeout=s.llm_timeout_seconds)
