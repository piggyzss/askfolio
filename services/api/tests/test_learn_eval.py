"""学习评测里的纯函数 (eval/learn/metrics.py): 数据集读得出来, 指标算得对. 不调模型."""

from eval.learn.metrics import (
    accuracy,
    confusion,
    corpus_sections,
    grounded,
    leaked,
    load_grading,
    passage_for,
    section_ok,
    strip_headings,
)


def test_every_gold_case_finds_its_section() -> None:
    cases = load_grading()
    assert len(cases) >= 5
    assert {c.expected for c in cases} == {"right", "missing", "wrong"}
    for case in cases:
        passage = passage_for(case.doc, case.section)
        assert passage["text"]
        # 漏了要点的用例要列出 "追问里不该出现的词"
        assert case.expected != "missing" or case.leak


def test_corpus_sections_are_valid() -> None:
    text, spans = corpus_sections("rag.md")
    assert section_ok(spans, len(text), 2, 12)
    assert not section_ok(spans, len(text) + 1, 2, 12)  # 没覆盖到末尾


def test_strip_headings() -> None:
    assert strip_headings("# Title\ntext\n## Sub") == "Title\ntext\nSub"


def test_grading_metrics() -> None:
    pairs = [("right", "right"), ("missing", "right"), ("missing", "missing")]
    assert accuracy(pairs) == 2 / 3
    assert confusion(pairs) == {"missing": {"right": 1, "missing": 1}, "right": {"right": 1}}
    assert leaked("你说到了 8000 token", ["8000", "原文顺序"]) == ["8000"]


def test_grounded() -> None:
    passage = passage_for("errors.md", "错误码怎么编")
    found = {"name": "e", "before": "x", "highlight": "HTTP 状态码", "after": "y"}
    made_up = {"name": "e", "before": "", "highlight": "原文里没有这句", "after": ""}
    assert grounded(found, passage)
    assert not grounded(made_up, passage)
