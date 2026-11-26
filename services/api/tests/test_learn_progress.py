"""章节的软状态规则 (app/modules/learn/graph/progress.py)."""

from datetime import UTC, datetime, timedelta

from app.modules.learn.graph.progress import Answer, section_state

DAY1 = datetime(2026, 11, 16, 10, tzinfo=UTC)
DAY2 = DAY1 + timedelta(days=1)


def rounds(round_id: str, right: int, total: int, at: datetime) -> list[Answer]:
    """一轮里这一节答了 total 道, 对了 right 道"""
    return [{"round_id": round_id, "right": i < right, "answered_at": at} for i in range(total)]


def test_no_answers_is_new() -> None:
    assert section_state([]) == "new"


def test_an_unfinished_latest_round_is_learning() -> None:
    # 最近一轮还没做完: 不管对得怎样, 都是 "正在学"
    assert section_state(rounds("r1", 3, 3, DAY1), unfinished={"r1"}) == "learning"
    # 以前做完过一轮全对, 现在又开了一轮没做完: 看最近的那一轮
    earlier = rounds("r1", 10, 10, DAY1)
    assert section_state(earlier + rounds("r2", 1, 1, DAY2), unfinished={"r2"}) == "learning"


def test_a_finished_round_is_graded_by_the_pass_rate() -> None:
    assert section_state(rounds("r1", 5, 10, DAY1)) == "review"  # 50%: 不及格
    assert section_state(rounds("r1", 6, 10, DAY1)) == "familiar"  # 60%: 刚好及格
    assert section_state(rounds("r1", 9, 10, DAY1)) == "familiar"  # 没全对
    assert section_state(rounds("r1", 10, 10, DAY1)) == "star"  # 全对


def test_star_needs_enough_questions() -> None:
    # 混合练习里一节只有一两道: 全对也只到 familiar, 答错一道就是 review
    assert section_state(rounds("r1", 1, 1, DAY1)) == "familiar"
    assert section_state(rounds("r1", 4, 4, DAY1)) == "familiar"
    assert section_state(rounds("r1", 5, 5, DAY1)) == "star"
    assert section_state(rounds("r1", 0, 1, DAY1)) == "review"


def test_only_the_latest_round_counts() -> None:
    assert section_state(rounds("r1", 10, 10, DAY1) + rounds("r2", 2, 10, DAY2)) == "review"
    assert section_state(rounds("r1", 2, 10, DAY1) + rounds("r2", 10, 10, DAY2)) == "star"
