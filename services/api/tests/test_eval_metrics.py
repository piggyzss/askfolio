"""评测指标的单元测试 (eval/metrics.py): 指标算错了, 后面根据它做的所有调参都是错的."""

from eval import metrics
from eval.metrics import Span

GOLD = Span("a.md", 100, 120)


def test_covers_needs_same_doc_and_half_the_answer():
    assert metrics.covers(Span("a.md", 0, 500), GOLD)
    assert metrics.covers(Span("a.md", 0, 110), GOLD)  # 盖住一半: 算 (答案被父块边界切开的情况)
    assert not metrics.covers(Span("a.md", 0, 105), GOLD)  # 只盖住 1/4
    assert not metrics.covers(Span("b.md", 0, 500), GOLD)  # 别的文档同一个位置


def test_rank_recall_and_mrr():
    ranked = [Span("b.md", 0, 50), Span("a.md", 90, 130), Span("a.md", 0, 500)]
    assert metrics.first_hit_rank(ranked, GOLD) == 2
    assert metrics.first_hit_rank(ranked[:1], GOLD) is None
    ranks = [1, 2, None, 4]
    assert metrics.recall_at(ranks, 1) == 0.25
    assert metrics.recall_at(ranks, 3) == 0.5
    assert metrics.mrr(ranks) == (1 + 0.5 + 0.25) / 4


def test_threshold_accuracy_and_best_threshold():
    answerable, unanswerable = [0.70, 0.66, 0.62], [0.55, 0.58]
    assert metrics.threshold_accuracy(answerable, unanswerable, 0.60) == 1.0
    assert metrics.threshold_accuracy(answerable, unanswerable, 0.64) == 0.8  # 0.62 被误拒
    # 0.59 / 0.60 / 0.61 / 0.62 都全对: 取中间的, 离两边都远
    assert (
        metrics.best_threshold(answerable, unanswerable, [0.56, 0.59, 0.60, 0.61, 0.62, 0.64])
        == 0.61
    )


def test_citation_correct_looks_at_cited_passages_only():
    sources = [Span("b.md", 0, 50), Span("a.md", 90, 130)]
    assert metrics.cited_numbers("A [2]. B [1][2].") == [2, 1]
    assert metrics.citation_correct("答案在这 [2]。", sources, GOLD)
    assert not metrics.citation_correct("答案在这 [1]。", sources, GOLD)  # 引了, 但引错了段
    assert not metrics.citation_correct("没有引用", sources, GOLD)
    assert not metrics.citation_correct("编了一个 [7]", sources, GOLD)  # 编号对不上任何段落


def test_refusal_is_saying_not_found_even_with_a_related_citation():
    # 系统提示词允许 "没找到, 但文档讲了相关的 X [1]": 这仍然是正确的拒答
    answer = "我无法在您的文档中找到关于 MVCC 的信息。文档主要讨论了任务状态机 [1]。"
    assert metrics.is_refusal(answer)
    assert metrics.is_refusal("I couldn't find this in your documents.")
    assert metrics.is_refusal("这个问题和文档无关。")  # 没有引用任何段落
    assert not metrics.is_refusal("MVCC 通过版本号实现 [1]。")
