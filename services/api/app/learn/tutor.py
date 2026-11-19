"""出题, 批改, 追问的真实现: 调 LLM 网关 (QuestionWriter 和 Grader 两个接口都由它实现).

每次调用:
  1. 发提示词 (app/learn/prompts.py), 把流式返回的文字拼起来 (这里不需要一个字一个字给用户看)
  2. 记一次用量 (on_usage: 谁, 用谁的 key, 哪一步, 多少 token, 多少毫秒, 写进 llm_usage, 和问答一样)
  3. 解析 JSON 并逐项校验. 格式不对 / 缺字段 / 选项下标越界: 抛 LearnGenerationError, 不猜不补

出处 (Source) 不让模型直接给 "before / highlight / after": 模型只给原文里的一句 (quote),
我们在原文里找到它, 前后各取一段做上下文. 找不到 (模型改了几个字) 就只标这一句, 没有上下文.
"""

import asyncio
import json
import random
from collections.abc import Awaitable, Callable, Sequence
from typing import Any

from app.errors import LearnGenerationError, LLMUnavailableError
from app.learn import prompts
from app.learn.ports import ExplainGrade
from app.learn.state import Mode, Passage, Question, Source
from app.llm import ChatMessage, Completion, GenerationOptions, LLMGateway, Step, TextDelta, timed

UsageHook = Callable[[Completion], Awaitable[None]]

# 题型 (出题计划里的) → 题目的 kind (前端按它选组件)
KIND: dict[Mode, str] = {"quick": "choice", "explain": "explain", "cards": "card"}
CONTEXT_CHARS = 120  # 出处里标亮那句前后各带多少字

# 输出上限: 一次出 10 道带讲解的题要长一些; 批改和追问都很短
BATCH_TOKENS = 8000
GRADE_TOKENS = 600
FOLLOW_UP_TOKENS = 300
_VERDICTS = {"right", "missing", "wrong"}

# 每一步最多等多久 (秒), 从发请求到写完. 到时间就报 "模型这会儿忙" (LLMUnavailableError, 可以重试).
# 为什么要有: SDK 的超时是 "两段数据之间最多等 60 秒", 还会自动重试 2 次 —— 服务商卡住时用户最坏要等 3 分钟
# (故障演练, 2026-11-19). 时限按量到的耗时给足余量 (scripts/llm_costs.py): 批改平时 2 秒、慢的 6 秒;
# 出一轮题 4–5 秒. 用户不在等的后台步骤 (切节, 建议问题) 不设.
DEADLINES: dict[Step, float] = {
    "grade": 20,
    "follow_up": 20,
    "dictation": 20,
    "report": 30,
    "questions": 60,
}


class LLMTutor:
    def __init__(self, gateway: LLMGateway, on_usage: UsageHook) -> None:
        self._gateway = gateway
        self._on_usage = on_usage

    # ------------------------------------------------------------------------- QuestionWriter

    async def write_batch(self, plan: Sequence[tuple[Passage, Mode]]) -> list[Question]:
        data = await self._ask(
            "questions", prompts.WRITE_BATCH_SYSTEM, prompts.write_batch_message(plan), BATCH_TOKENS
        )
        items = data.get("questions") if isinstance(data, dict) else None
        if not isinstance(items, list) or len(items) != len(plan):
            got = len(items) if isinstance(items, list) else "no"
            raise LearnGenerationError(f"expected {len(plan)} questions, got {got}")
        return [
            _question(f"q{i}", item, passage, mode)
            for i, (item, (passage, mode)) in enumerate(zip(items, plan, strict=True))
        ]

    # ------------------------------------------------------------------------- Grader

    async def grade_explanation(
        self, question: Question, passages: Sequence[Passage], answer: str
    ) -> ExplainGrade:
        data = await self._ask(
            "grade",
            prompts.GRADE_SYSTEM,
            prompts.grade_message(question, passages, answer),
            GRADE_TOKENS,
        )
        verdict = data.get("verdict") if isinstance(data, dict) else None
        if verdict not in _VERDICTS:
            raise LearnGenerationError(f"bad verdict: {verdict!r}")
        return ExplainGrade(
            verdict=verdict,
            covered=_text(data, "covered", required=False),
            missing=_text(data, "missing", required=False),
        )

    async def write_follow_up(
        self, question: Question, passages: Sequence[Passage], answer: str, missing: str
    ) -> str:
        data = await self._ask(
            "follow_up",
            prompts.FOLLOW_UP_SYSTEM,
            prompts.follow_up_message(question, passages, answer, missing),
            FOLLOW_UP_TOKENS,
        )
        return _text(data, "question")

    # ------------------------------------------------------------------------- 调用 + 解析

    async def _ask(self, step: Step, system: str, message: str, max_tokens: int) -> Any:
        return await ask_json(self._gateway, self._on_usage, system, message, max_tokens, step=step)


async def ask_json(
    gateway: LLMGateway,
    on_usage: UsageHook,
    system: str,
    message: str,
    max_tokens: int,
    *,
    step: Step,
) -> Any:
    """调一次模型, 要一个 JSON 对象回来. 出题, 批改, 追问, 切节, 建议问题, 校对, 报告点评都走这里.

    流式返回的文字拼起来 (不需要一个字一个字给用户看); 最后的 Completion 记一次用量
    (带上 step 和耗时, 见 app/llm/timing.py); 被截断 (max_tokens) 的输出解析不了, 直接报错.
    用户在等的步骤有总时限 (DEADLINES), 超时按 "模型这会儿忙" 报.
    """
    parts: list[str] = []
    truncated = False
    events = timed(
        gateway.stream(
            system=system,
            messages=[ChatMessage(role="user", content=message)],
            # 要稳定, 不要发散; 上限给够, 被截断的 JSON 解析不了
            options=GenerationOptions(temperature=0.3, max_tokens=max_tokens),
        ),
        step,
    )
    deadline = DEADLINES.get(step)
    try:
        async with asyncio.timeout(deadline):  # None = 不限时
            async for event in events:
                if isinstance(event, TextDelta):
                    parts.append(event.text)
                elif isinstance(event, Completion):
                    await on_usage(event)
                    truncated = event.stop_reason == "max_tokens"
    except TimeoutError as e:
        raise LLMUnavailableError(f"{step} took longer than {deadline:.0f}s") from e
    finally:
        await events.aclose()
    if truncated:
        raise LearnGenerationError("model output was cut off")
    return parse_json("".join(parts))


def parse_json(text: str) -> Any:
    """模型有时会把 JSON 包在 ```json ... ``` 里, 或者前后多说一句: 取第一个 { 到最后一个 }."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise LearnGenerationError("model reply has no JSON object")
    try:
        return json.loads(text[start : end + 1])
    except json.JSONDecodeError as e:
        raise LearnGenerationError(f"model reply is not valid JSON: {e}") from e


def _text(data: Any, key: str, *, required: bool = True) -> str:
    value = data.get(key) if isinstance(data, dict) else None
    if isinstance(value, list):  # 要点有时给成列表
        value = "; ".join(str(v) for v in value)
    if not isinstance(value, str) or (required and not value.strip()):
        if required:
            raise LearnGenerationError(f"missing field {key!r}")
        return ""
    return value.strip()


def _question(qid: str, item: Any, passage: Passage, mode: Mode) -> Question:
    kind = KIND[mode]
    choices: list[str] | None = None
    answer: int | str
    if kind == "choice":
        raw = item.get("choices") if isinstance(item, dict) else None
        if not isinstance(raw, list) or not 2 <= len(raw) <= 5:
            raise LearnGenerationError(f"{qid}: choices must be a list of 2-5 options")
        answer = item.get("answer")
        if not isinstance(answer, int) or not 0 <= answer < len(raw):
            raise LearnGenerationError(f"{qid}: answer must be an option index")
        choices, answer = shuffle_choices([str(c) for c in raw], answer, seed=f"{qid}:{raw}")
    else:
        answer = _text(item, "answer")
    return {
        "id": qid,
        "kind": kind,  # type: ignore[typeddict-item]
        "section_id": passage["section_id"],
        "prompt": _text(item, "prompt"),
        "choices": choices,
        "answer": answer,
        "explanation": _text(item, "explanation"),
        "sources": [locate(passage, _text(item, "quote"))],
        "takeaway": _text(item, "takeaway"),
    }


def shuffle_choices(choices: list[str], answer: int, *, seed: str) -> tuple[list[str], int]:
    """打乱选项顺序: 模型爱把正确答案放在第一个, 不打乱的话看位置就能猜.

    用固定的种子 (题目 + 选项): 同一道题每次打乱成同一个顺序, 测试和重放都一样.
    """
    order = list(range(len(choices)))
    random.Random(seed).shuffle(order)
    return [choices[i] for i in order], order.index(answer)


# 比较时忽略的格式符号: 原文是 Markdown (**加粗**, `代码`, 表格的 |), 模型引用时常常把它们去掉
_FORMAT_MARKS = set("*`|")
# 引号统一: 模型会把 "" 和 “” 互换
_QUOTES = str.maketrans({"“": '"', "”": '"', "‘": "'", "’": "'", "「": '"', "」": '"'})


def _plain(text: str) -> tuple[str, list[int]]:
    """去掉格式符号, 连续空白并成一个空格, 引号统一; 同时记下每个字在原文里的位置."""
    chars: list[str] = []
    positions: list[int] = []
    for i, ch in enumerate(text.translate(_QUOTES)):
        if ch in _FORMAT_MARKS:
            continue
        if ch.isspace():
            if chars and chars[-1] == " ":
                continue
            ch = " "
        chars.append(ch)
        positions.append(i)
    return "".join(chars), positions


def locate(passage: Passage, quote: str) -> Source:
    """在原文里找到模型给的那一句, 前后各带一段上下文.

    空白不一致 (换行, 多个空格), 格式符号 (模型去掉了 ** 和 `), 中英文引号不同, 都能找到:
    在 "去掉格式的原文" 里找 "去掉格式的引用", 再按记下的位置换算回原文.
    """
    text = passage["text"]
    plain_text, positions = _plain(text)
    plain_quote = _plain(quote)[0].strip()
    at = plain_text.find(plain_quote) if plain_quote else -1
    if at < 0:
        return {"name": passage["document_title"], "before": "", "highlight": quote, "after": ""}
    start, end = positions[at], positions[at + len(plain_quote) - 1] + 1
    source: Source = {
        "name": passage["document_title"],
        "before": text[max(0, start - CONTEXT_CHARS) : start],
        "highlight": text[start:end],
        "after": text[end : end + CONTEXT_CHARS],
    }
    # 知道这段原文在文档里从哪开始, 就能换算出这一句在文档里的位置 (点出处时高亮)
    if "doc_id" in passage and "char_start" in passage:
        offset = passage["char_start"]
        source |= {"doc_id": passage["doc_id"], "char_start": offset + start, "char_end": offset + end}
    return source
