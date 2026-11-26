"""检索质量 (Day 8) 的纯函数.

关键词 (BM25), 融合 (RRF), 门槛, 重排后的排序, 上下文标签, LLM 打分的解析.
"""

import pytest
from app.core.errors import LLMUnavailableError
from app.llm.rerank import build_rerank_prompt, parse_scores
from app.rag.fusion import rrf
from app.rag.headers import headings, path_at, with_header
from app.rag.keyword import bm25_scores, identifiers, tokenize
from app.rag.ranking import Candidate, first_stage, passes_gate, reorder, to_hits


def cand(seq: int, score: float, doc: str = "a", parent: int = 0) -> Candidate:
    return Candidate(doc, seq, parent, f"text {seq}", score)


# --------------------------关键词--------------------------


def test_tokenize_keeps_identifiers_and_numbers_and_drops_english_stopwords():
    assert tokenize("How does useLayoutEffect handle error 4090102?") == [
        "uselayouteffect",
        "handle",
        "error",
        "4090102",
    ]


def test_tokenize_splits_chinese_into_bigrams():
    assert tokenize("清理函数") == ["清理", "理函", "函数"]


def test_bm25_ranks_the_chunk_with_the_rare_term_first():
    docs = ["error codes are listed", "error 4090102 means duplicate", "nothing relevant here"]
    scores = bm25_scores("what does error 4090102 mean", docs)
    assert scores[1] > scores[0] > 0 and scores[2] == 0


def test_bm25_rare_words_count_more_than_common_ones():
    # "error" 每块都有, 没有区分度; "lease" 只有一块有
    docs = ["error one", "error two lease", "error three"]
    scores = bm25_scores("error lease", docs)
    assert scores.index(max(scores)) == 1


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        ("5030301 和 5030302 有什么区别？", ["5030301", "5030302"]),
        ("max_attempts 用完之后呢", ["max_attempts"]),
        ("$setOnInsert 是干什么的", ["setOnInsert"]),
        ("X-Accel-Buffering: no", ["X-Accel-Buffering"]),
        # 产品名, 普通连字符词, 太短的数字: 不算 (在知识库里出现过不代表有答案)
        ("GitHub 和 JavaScript 的 EventSource", []),
        ("a server-side session", []),
        ("HTTP 429", []),
    ],
)
def test_identifiers_are_only_names_that_must_match_exactly(question, expected):
    assert identifiers(question) == expected


def test_bm25_with_no_usable_words_scores_zero():
    assert bm25_scores("the how", ["anything"]) == [0.0]


# --------------------------融合--------------------------


def test_rrf_prefers_items_that_both_rankings_like():
    # c 在两边都排第 2, a 只在一边排第 1: 两边都觉得不错的赢
    assert rrf([["a", "c", "x"], ["b", "c", "y"]])[0] == "c"


def test_rrf_keeps_items_found_by_only_one_ranking():
    assert set(rrf([["a"], ["b"]])) == {"a", "b"}


# --------------------------门槛, 融合, 重排, 交给 composer--------------------------


def test_chunk_gate_drops_each_low_chunk():
    kept = passes_gate([cand(1, 0.8), cand(2, 0.5)], min_score=0.6, scope="chunk")
    assert [c.seq for c in kept] == [1]


def test_question_gate_keeps_everything_once_the_best_passes():
    vector = [cand(1, 0.8), cand(2, 0.5)]
    assert passes_gate(vector, min_score=0.6, scope="question") == vector


def test_question_gate_drops_everything_when_the_best_fails():
    assert passes_gate([cand(1, 0.55)], min_score=0.6, scope="question") == []


def test_exact_identifier_lets_low_score_candidates_through_in_both_modes():
    vector = [cand(1, 0.57), cand(2, 0.4)]
    for scope in ("question", "chunk"):
        assert passes_gate(vector, min_score=0.6, scope=scope, exact_match=True) == vector
        assert passes_gate(vector, min_score=0.6, scope=scope) == []


def test_hybrid_adds_keyword_hits_but_not_when_the_gate_fails():
    vector = [cand(1, 0.7)]
    keyword = [cand(9, 12.0)]
    ranked = first_stage(vector, keyword, mode="hybrid", scope="question", min_score=0.6)
    assert {c.seq for c in ranked} == {1, 9}
    # 文档里没有答案 (向量最高分不到阈值): 关键词碰巧对上几个词也不要
    low = [cand(1, 0.5)]
    assert first_stage(low, keyword, mode="hybrid", scope="question", min_score=0.6) == []


def test_vector_mode_ignores_keyword_hits():
    ranked = first_stage(
        [cand(1, 0.7)], [cand(9, 12.0)], mode="vector", scope="chunk", min_score=0.6
    )
    assert [c.seq for c in ranked] == [1]


def test_reorder_follows_rerank_scores_and_keeps_ties_in_order():
    ranked = [cand(1, 0.9), cand(2, 0.8), cand(3, 0.7)]
    assert [c.seq for c in reorder(ranked, [0.1, 0.9, 0.1])] == [2, 1, 3]


def test_to_hits_scores_by_rank_and_cuts_at_top_k():
    hits = to_hits([cand(1, 0.1, parent=4), cand(2, 0.9, parent=7)], top_k=1)
    assert [(h.parent_seq, h.score) for h in hits] == [(4, 1.0)]


# --------------------------上下文标签--------------------------

DOC = """# Config

intro

## Timeout

The default is 30s.

```sh
# not a heading
```

## Retry

Three times.
"""


def test_heading_path_tracks_nesting_and_skips_code_comments():
    marks = headings(DOC)
    assert [h.title for h in marks] == ["Config", "Timeout", "Retry"]
    assert path_at(marks, DOC.index("The default")) == ["Config", "Timeout"]
    # 进了下一个同级标题, 上一个就结束了
    assert path_at(marks, DOC.index("Three")) == ["Config", "Retry"]
    # 代码块里的 # 注释不算标题
    assert path_at(marks, DOC.index("```sh") + 10) == ["Config", "Timeout"]


def test_with_header_puts_the_path_before_the_text():
    assert with_header("c.md", ["Config", "Timeout"], "30s") == "c.md > Config > Timeout\n\n30s"


# --------------------------LLM 打分的解析--------------------------


def test_parse_scores_reads_the_array_even_with_extra_words():
    assert parse_scores("Scores: [7, 0, 10]", 3) == [7.0, 0.0, 10.0]


@pytest.mark.parametrize("reply", ["no idea", "[1, 2]"])
def test_parse_scores_rejects_missing_or_wrong_length(reply):
    with pytest.raises(LLMUnavailableError):
        parse_scores(reply, 3)


def test_rerank_prompt_numbers_every_passage():
    prompt = build_rerank_prompt("q?", ["one", "two"])
    assert "<passage n=1>\none" in prompt and "<passage n=2>\ntwo" in prompt
