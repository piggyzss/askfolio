"""一轮学习的节点. 每个节点就是一个函数: 收到当前状态, 返回 "要更新的字段" (不是整个状态).

    prepare_round  取原文, 定整轮每道题的题型, 先写前 FIRST_BATCH 道 (调模型: 出题)
    make_question  从出好的题里取下一道; 后面的题还没写进状态时,   (一般不调模型)
                   取后台写好的 (RestOfRound), 取不到才当场写
    wait_answer    停下来等用户作答 (interrupt)                 (不调模型)
    grade          批改这一道                                  (只有 "用自己的话讲" 调模型)
    follow_up      漏了要点: 针对漏的那一点追问一次             (一般不调模型: 批改时已经顺带写好)
    record         记一条作答记录, 题号 +1                      (不调模型)
    summarize      这一轮的收获                                (模板, 不调模型)

两个条件边的判断函数:
    after_grade   漏了要点, 还没追问过, 设置里没关追问 → follow_up (再回 wait_answer 等第二次回答);
                  否则 → record
    after_record  还有下一题 → make_question; 做完了 → summarize
需要外部依赖的节点 (prepare_round, make_question, grade, follow_up) 由 graph.py 把依赖传进来; 其余是纯函数.

为什么开局只写前两道 (docs/ideas/agent/langgraph-optimizations.md 第 1 条):
一次写完 10 道题要十几秒, 用户开一轮就得等这么久. 先写 2 道, 等待缩到几秒;
其余的由服务层在后台写 (rounds/services/rest.py), 写好存起来, 轮到第 3 题时 make_question 取来用.
后台写的那一步不能放在图里: 图停在 wait_answer (interrupt) 时这一轮的图就不往下跑了,
同一张图里也没法让 "等作答" 和 "写后面的题" 并行 (见 make_question 的说明).
"""

from collections.abc import Sequence

from langchain_core.runnables import RunnableConfig
from langgraph.types import interrupt

from app.core.errors import LearnGenerationError, NothingToLearnError
from app.modules.learn.graph.ports import Grader, PassageSource, QuestionWriter, RestOfRound
from app.modules.learn.graph.state import (
    Mode,
    Passage,
    Preference,
    Question,
    Result,
    RoundState,
    SectionState,
    Summary,
)

# 闪卡的自评: 翻过来以后用户自己说 "记得" 还是 "再看看" (前端 card-step.tsx)
CARD_KNEW = "knew"
# 固定的一轮开局先写几道题 (其余的后台写). 2 而不是 1: 用户答第 1 题时第 2 题已经在手上,
# 答得很快 (两道选择题几秒钟) 也多半等不到后台那一批
FIRST_BATCH = 2

# ----------------------------------------------------------------------------- 题型


def auto_mode(state: SectionState) -> Mode:
    """系统按这一节的掌握程度选题型 (先认出来, 再说出来, 最后快速巩固).

    只在后端: 前端从题目的 kind 知道题型
    """
    if state in ("learning", "review"):
        return "explain"
    if state in ("familiar", "star"):
        return "cards"
    return "quick"


def plan_modes(
    passages: list[Passage], preference: Preference, n: int
) -> list[tuple[Passage, Mode]]:
    """一轮 n 道题各出自哪段原文、用什么题型. 原文不够 n 段就轮着用.

    题型在出题前就定了, 一轮里不能换 (docs/ideas/agent/learn-graph.md 第七节):
    设置里固定了某一种就全用它; 自动就按每段原文所在那一节的软状态选
    """
    if not passages:
        raise NothingToLearnError("no passages to ask about")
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
    """整轮的出题计划 (每道题出自哪段、什么题型) 在这里一次定好, 但只写前 FIRST_BATCH 道.
    计划不存进状态: 由原文 + 题型设置 + 题数算出来, 每次算都一样 (plan_modes 是纯函数)."""
    passages = await source.passages_for(state["scope"])
    plan = plan_modes(passages, state["preference"], state["round_length"])[:FIRST_BATCH]
    questions = await writer.write_batch(plan, state.get("learner", ""))
    _check_count(questions, plan)
    return {"passages": passages, "questions": questions, "index": 0}


def _check_count(questions: Sequence[Question], plan: Sequence[object]) -> None:
    if len(questions) != len(plan):
        # 模型少出 / 多出了题: 宁可报错, 也不让一轮的题数和进度条对不上
        raise LearnGenerationError(f"expected {len(plan)} questions, got {len(questions)}")


async def write_rest(state: RoundState, writer: QuestionWriter) -> list[Question]:
    """这一轮还没写的题 (第 FIRST_BATCH 道以后). 服务层在后台调它, make_question 兜底时也调它.

    题号接着前面的编 (q2, q3 …): 写题的一次调用里题号从 q0 开始, 两批会撞号.
    """
    written = state.get("questions", [])
    plan = plan_modes(state["passages"], state["preference"], state["round_length"])[len(written) :]
    questions = await writer.write_batch(
        plan, state.get("learner", ""), avoid=[q["prompt"] for q in written]
    )
    _check_count(questions, plan)
    return [{**q, "id": f"q{len(written) + i}"} for i, q in enumerate(questions)]


async def make_question(
    state: RoundState,
    config: RunnableConfig,
    *,
    writer: QuestionWriter,
    rest: RestOfRound | None = None,
) -> dict[str, object]:
    """取下一道题. 状态里的题用完了 (开局只写了 FIRST_BATCH 道): 先取后台写好的, 取不到当场写.

    为什么不在图里从 prepare_round 分出一个 "写其余的题" 节点, 和 make_question 并行:
    LangGraph 按 "超步" (superstep) 跑, 同一步里的几个节点全部跑完才进下一步.
    那个节点和 make_question 在同一步, 要等它写完 (十几秒) 才轮到 wait_answer 停下,
    开一轮的请求照样要等十几秒. 图停下以后这一轮的图也不会自己往下跑.
    所以 "在用户作答时写题" 只能放在图外面 (后台任务), 写好以后由这个节点取进状态.

    config 由 LangGraph 传进来 (节点函数有名叫 config 的参数就会给): thread_id 就是这一轮的 id.
    """
    questions = state["questions"]
    index = state["index"]
    update: dict[str, object] = {}
    if index >= len(questions):
        want = state["round_length"] - len(questions)
        more = await rest.take(config["configurable"]["thread_id"]) if rest else None
        if more is None or len(more) != want:
            more = await write_rest(state, writer)
        questions = [*questions, *more]
        update["questions"] = questions
    return {**update, **fresh(questions[index])}


def fresh(question: Question) -> dict[str, object]:
    """换一道新题: 上一道的批改, 追问全部清掉 (自适应的一轮出新题时也用它)."""
    return {
        "current": question,
        "answer": None,
        "verdict": None,
        "covered": None,
        "missing": None,
        "followed_up": False,
        "follow_up": None,
        "prepared_follow_up": None,
        "first_answer": None,
    }


def wait_answer(state: RoundState) -> dict[str, object]:
    """停下来等用户作答.

    interrupt() 第一次执行时: 抛出一个特殊信号, 图在这里暂停, 当前状态存进存档器,
    调用方 (ainvoke) 返回, 带着这里传出去的值 (告诉前端在等第几题).
    用户交了答案后, 调用方用 Command(resume=答案) 接着跑同一个 thread:
    LangGraph 读回存档, **从这个节点的开头重新执行**, 这一次 interrupt() 直接返回答案.

    所以这个节点里 interrupt 前面不能有副作用 (扣额度, 调模型): 恢复时会再执行一遍.
    批改单独放在下一个节点 (grade), 也是这个原因.
    """
    answer = interrupt({"index": state["index"], "follow_up": state.get("follow_up")})
    return {"answer": str(answer)}


def passages_of(question: Question, passages: Sequence[Passage]) -> list[Passage]:
    """这道题出自的原文 (批改, 追问只看它)."""
    return [p for p in passages if p["section_id"] == question["section_id"]]


async def grade(state: RoundState, *, grader: Grader) -> dict[str, object]:
    """三种题型三种批改:
    快速检查  出题时就带着答案, 比对选项下标, 不调模型. 没答 (跳过) 算答错
    闪卡      不判对错, 用户自评: "记得" 算对
    用自己的话讲  模型对照要点和原文批改 (right / missing / wrong); 追问过的, 两次回答拼在一起看
    """
    question = state["current"]
    assert question is not None
    answer = state.get("answer") or ""

    if question["kind"] == "choice":
        # isdecimal 而不是 isdigit: "²" 这类字符 isdigit 为真, int() 却会报错, 让批改卡住
        picked = answer.strip()
        right = picked.isdecimal() and int(picked) == question["answer"]
        return {"verdict": "right" if right else "wrong"}
    if question["kind"] == "card":
        return {"verdict": "right" if answer == CARD_KNEW else "wrong"}

    # 没写 (点了 "不确定" / 跳过追问): 直接算错, 不调模型. 追问被跳过时保留上一次的批改说明
    if not answer.strip():
        if state.get("followed_up"):
            return {"answer": state.get("first_answer") or "", "verdict": "wrong"}
        return {"verdict": "wrong", "covered": None, "missing": None}
    if state.get("followed_up"):
        answer = f"{state.get('first_answer') or ''}\n\n{answer}"
    result = await grader.grade_explanation(
        question, passages_of(question, state.get("passages", [])), answer
    )
    # 追问过还是漏了: 不再追问, 记成答错 (这一点进 "值得再看")
    verdict = result.verdict
    if verdict == "missing" and state.get("followed_up"):
        verdict = "wrong"
    return {
        "answer": answer,
        "verdict": verdict,
        "covered": result.covered,
        "missing": result.missing,
        # 要追问时 (漏了要点, 还没追问过) 下一个节点直接用它: 批改和追问合成一次调用, 少等一次来回
        "prepared_follow_up": result.follow_up or None,
    }


def after_grade(state: RoundState) -> str:
    """条件边: 漏了要点并且还没追问过 → follow_up; 其余 → record. 每道题最多追问一次;
    学习设置里关了追问 (allow_follow_up = False) 就直接 record:
    记成没答对, 漏的那一点照样给出来"""
    missing = state.get("verdict") == "missing"
    if missing and not state.get("followed_up") and state.get("allow_follow_up", True):
        return "follow_up"
    return "record"


async def follow_up(state: RoundState, *, grader: Grader) -> dict[str, object]:
    """针对漏的那一点问一句. 之后回到 wait_answer, 等第二次回答 (同一道题, 题号不变).

    追问一般在批改时已经顺带写好 (prepared_follow_up), 直接用; 模型那次没给, 才单独调一次.
    以前是批改一次 + 追问一次两次来回 (中位数约 4.7 秒), 合成一次后少等一次
    (docs/ideas/learn/learning-report.md「提交后批改慢」).
    """
    question = state["current"]
    assert question is not None
    answer = state.get("answer") or ""
    prompt = state.get("prepared_follow_up") or await grader.write_follow_up(
        question,
        passages_of(question, state.get("passages", [])),
        answer,
        state.get("missing") or "",
    )
    return {"follow_up": prompt, "followed_up": True, "first_answer": answer}


def record(state: RoundState) -> dict[str, object]:
    question = state["current"]
    assert question is not None
    result: Result = {
        "question_id": question["id"],
        "section_id": question["section_id"],
        "right": state.get("verdict") == "right",
        "answer": state.get("answer") or "",
        "followed_up": bool(state.get("followed_up")),
        "covered": state.get("covered"),
        "missing": state.get("missing"),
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
