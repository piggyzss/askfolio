"""出题, 批改, 追问的真实现 (LLMTutor): 发什么给模型, 怎么解析和校验模型的回复. 模型是假的."""

import json

import pytest
from app.core.errors import LearnGenerationError
from app.llm import Completion
from app.llm.structured import parse_json
from app.llm.types import TextDelta
from app.modules.learn.graph.state import Passage
from app.modules.learn.graph.tutor import locate, shuffle_choices
from tests.learn_fakes import tutor_for

PASSAGE: Passage = {
    "section_id": "d1:0",
    "section_title": "Hooks",
    "document_title": "react.md",
    "section_state": "new",
    "text": "Hooks let you use state in function components.\nCustom hooks start with use.",
    "doc_id": "d1",
    "char_start": 0,
}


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
    assert grade.follow_up == ""  # 模型没顺带写追问: 不算错, 追问节点会单独再要

    # 漏了要点时顺带写好追问; 判对时就算模型多写了, 也不要
    reply = {"verdict": "missing", "covered": "A.", "missing": "B", "follow_up": "And B?"}
    tutor, _, _ = tutor_for(reply)
    grade = await tutor.grade_explanation(question, [PASSAGE], "A")  # type: ignore[arg-type]
    assert grade.follow_up == "And B?"
    tutor, _, _ = tutor_for({**reply, "verdict": "right"})
    grade = await tutor.grade_explanation(question, [PASSAGE], "A")  # type: ignore[arg-type]
    assert grade.follow_up == ""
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
    placed: Passage = {**PASSAGE, "char_start": 100}
    found = locate(placed, "Custom hooks start with use.")
    at = PASSAGE["text"].index("Custom")
    assert (found["doc_id"], found["char_start"], found["char_end"]) == ("d1", 100 + at, 100 + at + 28)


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


async def test_invalid_json_is_asked_again_once() -> None:
    """小模型偶尔漏个逗号: 再问一次就好, 用户不用自己点重试. 两次都坏才报错."""
    tutor, llm, usage = tutor_for({"questions": [QUICK]})
    good = json.dumps({"questions": [QUICK]})
    replies = ['{"questions": [{"type": "quick" "prompt": "x"}]}', good]
    original = llm.stream

    async def flaky(**kwargs):
        text = replies.pop(0)
        # 原来的假模型吐的字换成这次的回复, 用量 (Completion) 照旧
        async for event in original(**kwargs):
            if isinstance(event, Completion):
                yield TextDelta(text=text)
                yield event

    llm.stream = flaky  # type: ignore[method-assign]
    assert len(await tutor.write_batch([(PASSAGE, "quick")])) == 1
    assert len(usage) == 2  # 两次调用都记了用量

    tutor, llm, usage = tutor_for("not json at all")
    with pytest.raises(LearnGenerationError, match="no JSON"):
        await tutor.write_batch([(PASSAGE, "quick")])
    assert len(usage) == 2  # 问了两次才放弃


async def test_leaked_section_id_becomes_a_citation_mark() -> None:
    """自适应辅导里模型会把提示中的 section_id 当出处写进讲解: 换成 [1], 用户不该看到一串编号."""
    leaked = {**QUICK, "explanation": "Hooks bring state to function components. [6b0578d7804a7243c488325c:3]"}
    tutor, _, _ = tutor_for({"questions": [leaked]})
    question = (await tutor.write_batch([(PASSAGE, "quick")]))[0]
    assert question["explanation"] == "Hooks bring state to function components. [1]"
