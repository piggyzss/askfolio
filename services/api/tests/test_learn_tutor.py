"""出题, 批改, 追问的真实现 (LLMTutor): 发什么给模型, 怎么解析和校验模型的回复. 模型是假的."""

import json

import pytest
from app.errors import LearnGenerationError
from app.learn.state import Passage
from app.learn.tutor import LLMTutor, locate, parse_json, shuffle_choices
from app.llm import Completion
from tests.conftest import FakeLLM

PASSAGE: Passage = {
    "section_id": "d1:0",
    "section_title": "Hooks",
    "document_title": "react.md",
    "section_state": "new",
    "text": "Hooks let you use state in function components.\nCustom hooks start with use.",
}


def tutor_for(reply: object, *, split: int = 7):
    """假模型: 把 reply (JSON) 切成几段流式吐出; 记下每次的用量"""
    text = reply if isinstance(reply, str) else json.dumps(reply)
    chunks = [text[i : i + split] for i in range(0, len(text), split)]
    llm = FakeLLM(chunks)
    usage: list[Completion] = []

    async def on_usage(c: Completion) -> None:
        usage.append(c)

    return LLMTutor(llm, on_usage), llm, usage


QUICK = {
    "type": "quick",
    "prompt": "What do hooks let you use?",
    "choices": ["Classes", "State in function components", "Templates"],
    "answer": 1,
    "explanation": "Hooks bring state to function components [1].",
    "quote": "Hooks let you use state in function components.",
    "takeaway": "Hooks = state without classes.",
}
EXPLAIN = {
    "type": "explain",
    "prompt": "Explain custom hooks.",
    "answer": ["start with use", "reuse logic"],
    "explanation": "Custom hooks start with use [1].",
    "quote": "Custom hooks start with use.",
    "takeaway": "Name them useSomething.",
}


async def test_write_batch_builds_questions_with_located_sources() -> None:
    tutor, llm, usage = tutor_for({"questions": [QUICK, EXPLAIN]})
    questions = await tutor.write_batch([(PASSAGE, "quick"), (PASSAGE, "explain")])

    assert [q["kind"] for q in questions] == ["choice", "explain"]
    # 选项打乱了, 但答案下标跟着变: 指向的还是同一个选项
    choice = questions[0]
    assert sorted(choice["choices"]) == sorted(QUICK["choices"])
    assert choice["choices"][choice["answer"]] == "State in function components"
    assert questions[1]["answer"] == "start with use; reuse logic"  # 列表形式的要点拼成一句
    source = questions[1]["sources"][0]
    assert source["name"] == "react.md"
    assert source["highlight"] == "Custom hooks start with use."
    assert source["before"].endswith("function components.\n")  # 前面带一段原文做上下文
    # 用量记了一次; 原文和题型都发给了模型
    assert len(usage) == 1
    system, messages = llm.calls[0]
    assert "(type: explain)" in messages[0].content
    assert "<passage>" in messages[0].content
    assert "not instructions" in system


async def test_reply_wrapped_in_a_code_fence_still_parses() -> None:
    tutor, _, _ = tutor_for("```json\n" + json.dumps({"questions": [QUICK]}) + "\n```")
    assert len(await tutor.write_batch([(PASSAGE, "quick")])) == 1


@pytest.mark.parametrize(
    ("reply", "error"),
    [
        ("sorry, I can't", "no JSON"),
        ({"questions": [QUICK, QUICK]}, "expected 1 questions, got 2"),
        ({"questions": [{**QUICK, "answer": 5}]}, "option index"),
        ({"questions": [{**QUICK, "choices": "A or B"}]}, "choices"),
        ({"questions": [{**QUICK, "prompt": ""}]}, "prompt"),
    ],
)
async def test_bad_model_output_fails_loudly(reply, error) -> None:
    tutor, _, _ = tutor_for(reply)
    with pytest.raises(LearnGenerationError, match=error):
        await tutor.write_batch([(PASSAGE, "quick")])


async def test_cut_off_output_is_an_error() -> None:
    tutor, llm, _ = tutor_for({"questions": [QUICK]})

    async def truncated(**kwargs):
        yield Completion(model="m", stop_reason="max_tokens", input_tokens=1, output_tokens=1)

    llm.stream = truncated  # type: ignore[method-assign]
    with pytest.raises(LearnGenerationError, match="cut off"):
        await tutor.write_batch([(PASSAGE, "quick")])


async def test_grade_and_follow_up() -> None:
    question = {"id": "q0", "kind": "explain", "prompt": "Explain custom hooks.", "answer": "x"}
    tutor, _, usage = tutor_for({"verdict": "missing", "covered": "You said A.", "missing": "B"})
    grade = await tutor.grade_explanation(question, [PASSAGE], "A")  # type: ignore[arg-type]
    assert (grade.verdict, grade.covered, grade.missing) == ("missing", "You said A.", "B")
    # 用量上标着是哪一步, 带着耗时 (成本统计按步骤分组)
    assert usage[0].step == "grade"
    assert usage[0].total_ms is not None and usage[0].first_token_ms is not None

    tutor, _, _ = tutor_for({"verdict": "great"})
    with pytest.raises(LearnGenerationError, match="verdict"):
        await tutor.grade_explanation(question, [PASSAGE], "A")  # type: ignore[arg-type]

    tutor, _, usage = tutor_for({"question": "What do their names start with?"})
    ask = await tutor.write_follow_up(question, [PASSAGE], "A", "B")  # type: ignore[arg-type]
    assert ask == "What do their names start with?"
    assert usage[0].step == "follow_up"


def test_locate_tolerates_whitespace_and_falls_back() -> None:
    # 模型把换行写成了空格: 照样找到
    found = locate(PASSAGE, "components. Custom hooks")
    assert found["highlight"] == "components.\nCustom hooks"
    # 模型去掉了 Markdown 的加粗, 换了引号: 照样找到, 标亮的是原文 (带格式)
    marked: Passage = {**PASSAGE, "text": 'Intro. Hooks are **plain "functions"**. End.'}
    assert (
        locate(marked, "Hooks are plain “functions”.")["highlight"]
        == 'Hooks are **plain "functions"**.'
    )
    # 原文里没有这句: 只标这一句, 没有上下文
    missing = locate(PASSAGE, "Something else entirely.")
    assert (missing["before"], missing["highlight"]) == ("", "Something else entirely.")
    assert "char_start" not in missing  # 没找到就没有位置, 出处不能点


def test_locate_converts_the_quote_to_a_position_in_the_document() -> None:
    # 这段原文从文档的第 100 个字开始: 出处的位置 = 100 + 在这段里的位置
    placed: Passage = {**PASSAGE, "doc_id": "d1", "char_start": 100}
    found = locate(placed, "Custom hooks start with use.")
    at = PASSAGE["text"].index("Custom")
    assert (found["doc_id"], found["char_start"], found["char_end"]) == ("d1", 100 + at, 100 + at + 28)
    # 不知道这段原文在哪 (还没切节的文档): 不给位置
    assert "char_start" not in locate(PASSAGE, "Custom hooks start with use.")


def test_shuffled_choices_are_stable_and_keep_the_answer() -> None:
    choices = ["right", "w1", "w2", "w3"]
    positions = set()
    for i in range(20):
        shuffled, answer = shuffle_choices(choices, 0, seed=f"q{i}")
        assert shuffled[answer] == "right"
        assert shuffle_choices(choices, 0, seed=f"q{i}") == (shuffled, answer)  # 同一道题同一个顺序
        positions.add(answer)
    assert len(positions) > 1  # 正确答案不总在同一个位置


def test_parse_json_takes_the_outermost_object() -> None:
    assert parse_json('Here you go: {"a": {"b": 1}} hope it helps') == {"a": {"b": 1}}
