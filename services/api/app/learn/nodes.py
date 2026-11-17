"""一轮学习的节点. 每个节点就是一个函数: 收到当前状态, 返回 "要更新的字段" (不是整个状态).

    prepare_round  取原文, 定每道题的题型, 一次出好一批题        (调模型: 出题)
    make_question  从出好的题里取下一道                         (不调模型)
    grade          批改这一道                                  (快速检查不调模型)
    record         记一条作答记录, 题号 +1                      (不调模型)
    summarize      这一轮的收获                                (Day 10 用模板, 不调模型)

after_record 是条件边的判断函数: 还有下一题就回到 make_question, 否则去 summarize.
需要外部依赖的节点 (prepare_round) 由 graph.py 把依赖传进来; 其余节点是纯函数, 可以单独测.
"""

from app.learn.ports import PassageSource, QuestionWriter
from app.learn.state import Mode, Passage, Preference, Result, RoundState, SectionState, Summary

# ----------------------------------------------------------------------------- 题型


def auto_mode(state: SectionState) -> Mode:
    """系统按这一节的掌握程度选题型 (先认出来, 再说出来, 最后快速巩固).

    和前端 model.ts 的 autoMode 一致
    """
    if state == "learning":
        return "explain"
    if state in ("familiar", "star"):
        return "cards"
    return "quick"


def plan_modes(
    passages: list[Passage], preference: Preference, n: int
) -> list[tuple[Passage, Mode]]:
    """一轮 n 道题各出自哪段原文、用什么题型. 原文不够 n 段就轮着用.

    题型在出题前就定了, 一轮里不能换 (docs/ideas/learn-graph.md 第七节):
    设置里固定了某一种就全用它; 自动就按每段原文所在那一节的软状态选
    """
    if not passages:
        raise ValueError("no passages to ask about")
    plan: list[tuple[Passage, Mode]] = []
    for i in range(n):
        passage = passages[i % len(passages)]
        mode = auto_mode(passage["section_state"]) if preference == "auto" else preference
        plan.append((passage, mode))
    return plan


# ----------------------------------------------------------------------------- 节点


async def prepare_round(
    state: RoundState, *, source: PassageSource, writer: QuestionWriter
) -> dict[str, object]:
    passages = await source.passages_for(state["scope"])
    plan = plan_modes(passages, state["preference"], state["round_length"])
    questions = await writer.write_batch(plan)
    if len(questions) != len(plan):
        # 模型少出 / 多出了题: 宁可报错, 也不让一轮的题数和进度条对不上
        raise ValueError(f"expected {len(plan)} questions, got {len(questions)}")
    return {"passages": passages, "questions": questions, "index": 0}


def make_question(state: RoundState) -> dict[str, object]:
    return {"current": state["questions"][state["index"]], "followed_up": False}


def grade(state: RoundState) -> dict[str, object]:
    question = state["current"]
    assert question is not None
    # Day 10: 作答从输入里取 (写死的). Day 11 改成 interrupt 停下来等用户作答
    answers = state.get("scripted_answers", [])
    answer = answers[state["index"]] if state["index"] < len(answers) else ""

    if question["kind"] == "choice":
        # 快速检查: 出题时就带着答案, 比对下标就行, 不调模型. 没答 (跳过) 算 "再看看"
        right = answer.strip().isdigit() and int(answer) == question["answer"]
        return {"answer": answer, "verdict": "right" if right else "wrong"}
    # 用自己的话讲 (模型对照原文批改) 和闪卡 (用户自评) 在 Day 12 加
    raise NotImplementedError(f"grading for {question['kind']} questions comes on Day 12")


def record(state: RoundState) -> dict[str, object]:
    question = state["current"]
    assert question is not None
    result: Result = {
        "question_id": question["id"],
        "section_id": question["section_id"],
        "right": state.get("verdict") == "right",
        "answer": state.get("answer") or "",
    }
    # results 有 reducer (operator.add): 这里只返回新的一条, LangGraph 把它追加到列表后面
    return {"results": [result], "index": state["index"] + 1}


def after_record(state: RoundState) -> str:
    """条件边: 还有下一题 → make_question (这就是一轮里的循环); 做完了 → summarize"""
    return "make_question" if state["index"] < state["round_length"] else "summarize"


def summarize(state: RoundState) -> dict[str, object]:
    by_id = {q["id"]: q for q in state["questions"]}
    right = [by_id[r["question_id"]] for r in state["results"] if r["right"]]
    review = [by_id[r["question_id"]] for r in state["results"] if not r["right"]]
    summary: Summary = {
        "right": len(right),
        "total": len(state["results"]),
        "understood": [q["takeaway"] for q in right],
        "review": review,  # 值得再看的: 连同讲解和原文出处
    }
    return {"summary": summary}
