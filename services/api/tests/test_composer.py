"""Composer 的测试: 纯函数, 命中结果手工构造, 不需要数据库和检索."""

from app.rag.composer import Hit, compose
from app.rag.types import Chunk


def parent(doc_id: str, seq: int, tokens: int = 10) -> tuple[tuple[str, int], Chunk]:
    """一个父块: 每个父块占 100 个字符, 文字写明它是谁, 方便看断言."""
    start = seq * 100
    chunk = Chunk(
        seq=seq, char_start=start, char_end=start + 90, text=f"{doc_id}#{seq}", tokens=tokens
    )
    return (doc_id, seq), chunk


PARENTS = dict(parent(d, s) for d in ("a", "b") for s in range(6))


def texts(passages) -> list[str]:
    return [p.text for p in passages]


def test_hits_on_the_same_parent_are_included_once():
    passages = compose([Hit("a", 2, 0.9), Hit("a", 2, 0.5)], PARENTS, max_tokens=100)
    assert texts(passages) == ["a#2"]


def test_passages_follow_document_order_not_score_order():
    """同一文档内按原文位置排: 模型读到的是顺下来的原文, 不是被打乱的片段."""
    passages = compose([Hit("a", 4, 0.9), Hit("a", 1, 0.5)], PARENTS, max_tokens=100)
    assert texts(passages) == ["a#1", "a#4"]


def test_documents_are_ordered_by_their_best_hit():
    hits = [Hit("a", 1, 0.3), Hit("b", 3, 0.9), Hit("a", 4, 0.5)]
    assert texts(compose(hits, PARENTS, max_tokens=100)) == ["b#3", "a#1", "a#4"]


def test_adjacent_parents_are_merged_into_one_passage():
    hits = [Hit("a", 3, 0.9), Hit("a", 2, 0.8), Hit("a", 5, 0.7)]
    passages = compose(hits, PARENTS, max_tokens=100)
    assert texts(passages) == ["a#2\n\na#3", "a#5"]
    # 合并后的引用区间从第一个父块的开头到最后一个父块的结尾
    assert (passages[0].char_start, passages[0].char_end) == (200, 390)


def test_budget_keeps_the_most_relevant_parents():
    """预算只够两个父块: 留下分数最高的两个, 不是原文里排在前面的两个."""
    hits = [Hit("a", 0, 0.1), Hit("a", 2, 0.9), Hit("a", 4, 0.8)]
    assert texts(compose(hits, PARENTS, max_tokens=20)) == ["a#2", "a#4"]


def test_a_parent_that_does_not_fit_is_skipped_but_smaller_ones_still_fit():
    parents = dict([parent("a", 0, tokens=50), parent("a", 2, tokens=15), parent("a", 4, tokens=5)])
    hits = [Hit("a", 2, 0.9), Hit("a", 0, 0.8), Hit("a", 4, 0.7)]
    assert texts(compose(hits, parents, max_tokens=20)) == ["a#2", "a#4"]


def test_hits_without_a_parent_are_ignored():
    """父块取不到 (比如文档刚被删除) 就跳过, 不报错."""
    assert compose([Hit("gone", 0, 1.0)], PARENTS, max_tokens=100) == []


def test_passages_are_numbered_from_one():
    hits = [Hit("a", 0, 0.5), Hit("b", 0, 0.9)]
    assert [p.n for p in compose(hits, PARENTS, max_tokens=100)] == [1, 2]
