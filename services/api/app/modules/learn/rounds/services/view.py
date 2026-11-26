"""一轮练习的状态 → 给前端的形状 (LearnRound).

存档 (LangGraph 的 checkpoint) 里是整个状态: 题目带答案, 讲解, 出处. 这里决定前端现在能看到什么:
  还没交答案的题  去掉答案, 讲解, 出处 (闪卡例外: 自评, 背面随题给)
  批改            上一道题的对错 + 正确答案 + 讲解
  收获            一轮做完才有; 自适应的一轮把同一目标的重复收获去掉
也给索引卡 (learn_rounds) 算 "现在停在哪一步" (waiting_step): 判断重复提交靠它.
"""

from typing import Any, cast

from langgraph.types import StateSnapshot

from app.core.errors import RoundNotFoundError
from app.modules.learn.graph import adaptive
from app.modules.learn.graph.progress import graded
from app.modules.learn.graph.state import Question
from app.modules.learn.repositories import rounds as learn_rounds
from app.modules.learn.rounds.schemas import (
    LearnFeedback,
    LearnFollowUp,
    LearnGoal,
    LearnLesson,
    LearnQuestion,
    LearnReviewItem,
    LearnRound,
    LearnSummary,
)
from app.modules.learn.schemas import (
    LearnSource,
)


def waiting_step(view: LearnRound) -> str | None:
    if view.status == "finished":
        return None
    if view.preparing:
        return learn_rounds.PREP
    return learn_rounds.step_key(view.index, view.follow_up is not None, view.lesson is not None)


def round_view(snapshot: StateSnapshot, round_id: str, kb_id: str) -> LearnRound:
    """存档的一个快照 → 给前端的这一轮. 调用方读好快照传进来 (同一个请求里不重复读存档)."""
    values = cast(dict[str, Any], snapshot.values)
    if not values:
        # 索引卡还在, 存档已经过期 (30 天没动)
        raise RoundNotFoundError("round expired")
    finished = not snapshot.next  # 没有下一个要执行的节点 = 走到了 END
    adaptive_round = values.get("mode") == "adaptive"
    # 自适应: 停在 decide 之前 = 下一步还在后台准备; 停在 wait_ack = 在等用户读完讲解卡
    preparing = adaptive_round and snapshot.next == ("decide",)
    lesson_data = values.get("lesson") if snapshot.next == ("wait_ack",) else None
    current = values.get("current")
    asking = bool(current) and not finished and not preparing and lesson_data is None
    questions: list[Question] = values["questions"]
    by_id = {q["id"]: q for q in questions}
    results = values.get("results", [])

    feedback = None
    if results:
        last = results[-1]
        q = by_id[last["question_id"]]
        feedback = LearnFeedback(
            question_id=q["id"],
            right=last["right"],
            answer=last["answer"],
            correct_answer=q["answer"],
            explanation=q["explanation"],
            sources=[LearnSource(**s) for s in q["sources"]],
            takeaway=q["takeaway"],
            followed_up=last["followed_up"],
            covered=last.get("covered"),
            missing=last.get("missing"),
        )

    follow_up = None
    if asking and values.get("follow_up"):
        follow_up = LearnFollowUp(
            question=values["follow_up"],
            covered=values.get("covered") or "",
            missing=values.get("missing") or "",
        )

    summary = None
    if finished and values.get("summary"):
        s = values["summary"]
        # 练一节时一轮的题都出自这一节: 整轮的对错就是这一节的
        section_level = values["scope"]["level"] == "section"
        if adaptive_round:
            # 同一个目标考了好几道: 收获一句话去重; 最后练熟了的目标, 前面答错的不再列进 "值得再看"
            known = {
                g["section_id"]
                for g in values.get("goals", [])
                if adaptive.goal_status(g, results) == adaptive.KNOWN
            }
            s = {
                **s,
                "understood": list(dict.fromkeys(s["understood"])),
                "review": list(
                    {q["takeaway"]: q for q in s["review"] if q["section_id"] not in known}.values()
                ),
            }
        summary = LearnSummary(
            right=s["right"],
            total=s["total"],
            understood=s["understood"],
            section_state=graded(s["right"], s["total"]) if section_level else None,
            review=[
                LearnReviewItem(
                    question=question_view(q),
                    sources=[LearnSource(**src) for src in q["sources"]],
                    takeaway=q["takeaway"],
                )
                for q in s["review"]
            ],
        )

    goals = [
        LearnGoal(
            section_id=g["section_id"],
            title=g["title"],
            document_title=g["document_title"],
            status=adaptive.goal_status(g, results),  # type: ignore[arg-type]
            attempts=[r["right"] for r in adaptive.attempts_on(g["section_id"], results)],
            missed=g.get("missed"),
        )
        for g in values.get("goals", [])
    ]
    lesson = (
        LearnLesson(
            section_id=lesson_data["section_id"],
            text=lesson_data["text"],
            sources=[LearnSource(**s) for s in lesson_data["sources"]],
        )
        if lesson_data
        else None
    )
    return LearnRound(
        id=round_id,
        kb_id=kb_id,
        status="finished" if finished else "in_progress",
        index=values.get("index", 0),
        total=values["round_length"],
        question=question_view(current) if asking and current else None,
        follow_up=follow_up,
        feedback=feedback,
        summary=summary,
        mode="adaptive" if adaptive_round else "fixed",
        goals=goals,
        note=values.get("note") if asking or lesson else None,
        lesson=lesson,
        preparing=preparing,
    )


def question_view(q: Question) -> LearnQuestion:
    """去掉答案, 讲解, 出处: 交答案之前前端看不到. 闪卡例外: 背面和出处随题给 (自评, 没有对错)"""
    card = q["kind"] == "card"
    return LearnQuestion(
        id=q["id"],
        kind=q["kind"],
        section_id=q["section_id"],
        prompt=q["prompt"],
        choices=q["choices"],
        back=str(q["answer"]) if card else None,
        sources=[LearnSource(**s) for s in q["sources"]] if card else [],
    )
