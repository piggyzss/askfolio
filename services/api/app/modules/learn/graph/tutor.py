"""出题, 批改, 追问, 辅导决定下一步的真实现: 调 LLM 网关 (QuestionWriter、Grader、Coach 三个接口都由它实现).

每次调用:
  1. 发提示词 (app/modules/learn/graph/prompts.py), 把流式返回的文字拼起来 (这里不需要一个字一个字给用户看)
  2. 记一次用量 (on_usage: 谁, 用谁的 key, 哪一步, 多少 token, 多少毫秒, 写进 llm_usage, 和问答一样)
  3. 解析 JSON 并逐项校验. 格式不对 / 缺字段 / 选项下标越界: 抛 LearnGenerationError, 不猜不补

出处 (Source) 不让模型直接给 "before / highlight / after": 模型只给原文里的一句 (quote),
我们在原文里找到它, 前后各取一段做上下文. 找不到 (模型改了几个字) 就只标这一句, 没有上下文.
"""

import random
import re
from collections.abc import Sequence
from typing import Any

from app.core.errors import LearnGenerationError

# 直接从定义的地方拿类型, 不经过 app.llm 的入口 (入口里有全局闸门 → 共享状态 → 数据库, 编排层不该连上它们)
from app.llm.chat import LLMGateway
from app.llm.structured import UsageHook, ask_json
from app.llm.types import Step
from app.modules.learn.graph import prompts
from app.modules.learn.graph.ports import Decision, ExplainGrade, GoalView
from app.modules.learn.graph.state import Lesson, Mode, Passage, Question, Source

# 题型 (出题计划里的) → 题目的 kind (前端按它选组件)
KIND: dict[Mode, str] = {"quick": "choice", "explain": "explain", "cards": "card"}
CONTEXT_CHARS = 120  # 出处里标亮那句前后各带多少字

# 输出上限: 一次出 10 道带讲解的题要长一些; 批改和追问都很短 (批改顺带写追问, 也只多一句)
BATCH_TOKENS = 8000
GRADE_TOKENS = 600
FOLLOW_UP_TOKENS = 300
DECIDE_TOKENS = 1500  # 一道题 (或一张讲解卡) + 一句说明
_VERDICTS = {"right", "missing", "wrong"}

class LLMTutor:
    def __init__(self, gateway: LLMGateway, on_usage: UsageHook) -> None:
        self._gateway = gateway
        self._on_usage = on_usage

    # ------------------------------------------------------------------------- QuestionWriter

    async def write_batch(
        self, plan: Sequence[tuple[Passage, Mode]], learner: str = "", avoid: Sequence[str] = ()
    ) -> list[Question]:
        # learner: 关于你那段 (身份 + 用途), 接在系统提示词后面: 考试党多出辨析题, 面试党多出「讲讲你会怎么选」
        data = await self._ask(
            "questions",
            prompts.WRITE_BATCH_SYSTEM + learner,
            prompts.write_batch_message(plan, avoid),
            BATCH_TOKENS,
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
            # 漏了要点时顺带写好的追问 (省一次调用); 没给也不算错, 追问节点会单独再要
            follow_up=_text(data, "follow_up", required=False) if verdict == "missing" else "",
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

    # ------------------------------------------------------------------------- Coach

    async def decide(
        self,
        goals: Sequence[GoalView],
        remaining: int,
        question_id: str,
        notes: Sequence[str] = (),
    ) -> Decision:
        """自适应的一轮: 决定下一步, 同时写好这道题 (或讲解卡), 一次调用.

        这里只管格式 (缺字段, 题型不对, 引用的那句在原文里找不到 → LearnGenerationError);
        规则 (能不能出闪卡, 能不能讲) 由 app/modules/learn/graph/adaptive.py 的 check 检查.
        """
        data = await self._ask(
            "decide",
            prompts.COACH_SYSTEM,
            prompts.coach_message(goals, remaining, notes),
            DECIDE_TOKENS,
        )
        if not isinstance(data, dict):
            raise LearnGenerationError("decision is not a JSON object")
        section_id = _text(data, "section_id")
        view = next((v for v in goals if v.goal["section_id"] == section_id), None)
        if view is None:
            raise LearnGenerationError(f"unknown section {section_id!r}")
        passage = view.passage
        note = _text(data, "note", required=False)
        action = data.get("action")
        if action == "teach":
            lesson_data = data.get("lesson")
            quote = _text(lesson_data, "quote")
            _require_found(passage, quote)
            lesson: Lesson = {
                "section_id": section_id,
                "text": _text(lesson_data, "text"),
                "sources": [locate(passage, quote)],
            }
            return Decision(action="teach", section_id=section_id, note=note, lesson=lesson)
        if action != "ask":
            raise LearnGenerationError(f"bad action: {action!r}")
        item = data.get("question")
        mode = item.get("type") if isinstance(item, dict) else None
        if mode not in KIND:
            raise LearnGenerationError(f"bad question type: {mode!r}")
        _require_found(passage, _text(item, "quote"))
        question = _question(question_id, item, passage, mode)
        return Decision(action="ask", section_id=section_id, note=note, question=question)

    # ------------------------------------------------------------------------- 调用 + 解析

    async def _ask(self, step: Step, system: str, message: str, max_tokens: int) -> Any:
        return await ask_json(self._gateway, self._on_usage, system, message, max_tokens, step=step)


# 章节 id 被当成出处角标写进文字: [6b0578d7804a7243c488325c:3] (文档 id + 第几节).
# 自适应辅导给模型的提示里有 "Goal section_id: …", 模型有时照抄成角标, 用户会看到一串编号.
# 每一步给模型的都只有一段原文, 出处永远是 [1]: 读回复时换掉
_LEAKED_SECTION_ID = re.compile(r"\[\s*[0-9a-f]{24}:\d+\s*\]")


def _text(data: Any, key: str, *, required: bool = True) -> str:
    value = data.get(key) if isinstance(data, dict) else None
    if isinstance(value, list):  # 要点有时给成列表
        value = "; ".join(str(v) for v in value)
    if not isinstance(value, str) or (required and not value.strip()):
        if required:
            raise LearnGenerationError(f"missing field {key!r}")
        return ""
    return _LEAKED_SECTION_ID.sub("[1]", value).strip()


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


def _require_found(passage: Passage, quote: str) -> None:
    """引用的那句必须在原文里: 找不到说明模型改写了原文, 出处就没法高亮, 这一步作废重来."""
    plain_quote = _plain(quote)[0].strip()
    if not plain_quote or plain_quote not in _plain(passage["text"])[0]:
        raise LearnGenerationError("quote not found in the section text")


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
    # 这段原文在文档里从 char_start 开始: 换算出这一句在文档里的位置 (点出处时高亮)
    offset = passage["char_start"]
    source |= {"doc_id": passage["doc_id"], "char_start": offset + start, "char_end": offset + end}
    return source
