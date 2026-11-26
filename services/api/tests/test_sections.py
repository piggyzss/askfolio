"""切节: 有标题按标题分, 没标题让模型按段落分 (结果由代码检查), 模型用不了就均匀分.

文档索引时切好, 删除时一起删.
"""

import json

import pytest
from app.llm import Completion, get_llm
from app.main import app
from app.modules.documents.index.services.sectioning import split_document
from app.rag.sections import (
    MAX_PARAGRAPH,
    MAX_SECTIONS,
    SectionSpan,
    check,
    evenly,
    from_headings,
    from_starts,
    is_toc,
    paragraphs,
)
from tests.conftest import ALICE, as_user, make_kb, run_worker, upload
from tests.learn_fakes import tutor_for


def body(words: int = 120) -> str:
    return " ".join(["word"] * words) + "\n"


def doc(*titles: str, level: int = 2) -> str:
    return "".join(f"{'#' * level} {t}\n\n{body()}\n" for t in titles)


async def no_usage(_: Completion) -> None:
    return None


# ----------------------------------------------------------------------------- 有标题


def test_headings_become_sections_and_cover_the_text() -> None:
    text = "# Handbook\n\nIntro words.\n\n" + doc("State", "Effects", "Custom hooks")
    spans = from_headings(text)
    assert spans is not None
    check(spans, len(text))
    # 只出现一次的一级标题 (文档标题) 跳过; 前言并进第一节
    assert [s.title for s in spans] == ["State", "Effects", "Custom hooks"]
    assert spans[0].char_start == 0


def test_short_sections_merge_into_the_previous_one() -> None:
    text = doc("State") + "## Tiny\n\nshort.\n\n" + doc("Effects")
    spans = from_headings(text)
    assert spans is not None
    assert [s.title for s in spans] == ["State", "Effects"]
    check(spans, len(text))


def test_too_many_sections_are_merged_down_to_the_limit() -> None:
    text = doc(*[f"Topic {i}" for i in range(30)])
    spans = from_headings(text)
    assert spans is not None
    assert len(spans) == MAX_SECTIONS
    check(spans, len(text))


def test_table_of_contents_merges_into_the_next_section() -> None:
    text = "# Handbook\n\n## 目录\n\n- State\n- Effects\n\n" + doc("State", "Effects")
    spans = from_headings(text)
    assert spans is not None
    assert [s.title for s in spans] == ["State", "Effects"]
    check(spans, len(text))
    assert is_toc("Table of Contents") and is_toc("目录：") and not is_toc("目录结构设计")


def test_uneven_heading_levels_still_give_enough_sections() -> None:
    # 一个 ## 下面二十个 ###: 只用最高一级只有一节, 不能退到它; 用两级, 合并到上限
    many = "# Handbook\n\n## Chapter\n\n" + doc(*[f"Part {i}" for i in range(20)], level=3)
    spans = from_headings(many)
    assert spans is not None and len(spans) == MAX_SECTIONS
    check(spans, len(many))


def test_a_bare_chapter_heading_merges_forward_and_keeps_its_title() -> None:
    # "## Ch2" 后面直接是 "### 2.0": 并进 2.0, 标题保留章名; 不能挂到第一章末尾
    text = doc("Ch1") + "## Ch2\n\n" + doc("2.0 Start", "2.1 More", level=3)
    spans = from_headings(text)
    assert spans is not None
    assert [s.title for s in spans] == ["Ch1", "Ch2 · 2.0 Start", "2.1 More"]
    check(spans, len(text))


def test_no_headings_means_no_heading_sections() -> None:
    assert from_headings("just text\n\nmore text") is None


# ----------------------------------------------------------------------------- 没有标题


def test_paragraph_positions_point_into_the_text() -> None:
    text = "first para\nstill first\n\n\n  second para\n\nthird"
    paras = paragraphs(text)
    assert [p.text for p in paras] == ["first para\nstill first", "second para", "third"]
    assert all(text[p.start : p.start + len(p.text)] == p.text for p in paras)


def test_long_text_without_blank_lines_is_still_split() -> None:
    # 很多 PDF / 纯文本一整页都没有空行: 按换行, 再按句末拆, 每段不超过 MAX_PARAGRAPH
    lines = "\n".join(f"第 {i} 行，讲某个话题的一句话。" + "内容" * 30 for i in range(300))
    one_line = "这是一句很长的话。" * 400
    for text in (lines, one_line):
        paras = paragraphs(text)
        assert len(paras) > 1
        assert all(len(p.text) <= MAX_PARAGRAPH for p in paras)
        assert all(text[p.start : p.start + len(p.text)] == p.text for p in paras)
    spans = evenly(lines)
    check(spans, len(lines))
    assert len(spans) >= 5


def test_from_starts_rejects_bad_boundaries() -> None:
    text = "a\n\nb\n\nc"
    paras = paragraphs(text)
    with pytest.raises(ValueError, match="paragraph 0"):
        from_starts(text, paras, [(1, "x")])
    with pytest.raises(ValueError, match="increasing"):
        from_starts(text, paras, [(0, "x"), (2, "y"), (1, "z")])
    with pytest.raises(ValueError, match="beyond"):
        from_starts(text, paras, [(0, "x"), (9, "y")])


def test_even_split_covers_the_text() -> None:
    text = "\n\n".join(f"Paragraph {i} " + "word " * 120 for i in range(40))
    spans = evenly(text)
    check(spans, len(text))
    assert 5 <= len(spans) <= MAX_SECTIONS
    assert spans[0].title.startswith("Paragraph 0")


def test_check_catches_gaps() -> None:
    with pytest.raises(ValueError, match="contiguous"):
        check([SectionSpan(0, "a", 0, 5), SectionSpan(1, "b", 6, 10)], 10)


# ----------------------------------------------------------------------------- 选哪种方法


PLAIN = "\n\n".join(f"Paragraph {i}. " + "word " * 100 for i in range(20))


async def test_model_splits_text_without_headings() -> None:
    reply = {"sections": [{"start": 1, "title": "Opening"}, {"start": 8, "title": "Middle"}]}
    _, llm, _ = tutor_for(reply)
    spans, method = await split_document(PLAIN, "notes.txt", llm, no_usage)
    assert method == "model"
    assert [s.title for s in spans] == ["Opening", "Middle"]
    assert PLAIN[spans[1].char_start :].startswith("Paragraph 7.")  # 第 8 个单位 = 第 7 段
    _, messages = llm.calls[0]
    assert "[20] Paragraph 19." in messages[0].content  # 每段只给开头


@pytest.mark.parametrize(
    "reply",
    [
        "not json",
        {"sections": [{"start": 3, "title": "Skips the start"}]},
        {"sections": [{"start": 1, "title": "A"}, {"start": 99, "title": "B"}]},
    ],
)
async def test_bad_model_output_falls_back_to_an_even_split(reply) -> None:
    _, llm, _ = tutor_for(reply if isinstance(reply, str) else json.dumps(reply))
    spans, method = await split_document(PLAIN, "notes.txt", llm, no_usage)
    assert method == "even"
    check(spans, len(PLAIN))


async def test_headings_and_short_docs_need_no_model() -> None:
    _, llm, _ = tutor_for({"sections": []})
    text = "# Title\n\n" + doc("State", "Effects", "Hooks")
    assert (await split_document(text, "a.md", llm, no_usage))[1] == "headings"
    assert (await split_document("Short note.", "b.txt", llm, no_usage))[1] == "whole"
    assert llm.calls == []


# ----------------------------------------------------------------------------- 索引, 删除


async def test_indexing_stores_sections_and_delete_removes_them(client, db) -> None:
    kb_id = await make_kb(client)
    text = "# Handbook\n\n" + doc("State", "Effects", "Custom hooks")
    doc_id = (await upload(client, kb_id, "react.md", text.encode())).json()["data"]["id"]
    assert await run_worker(db)

    rows = await db.document_sections.find({"doc_id": doc_id}).sort("seq", 1).to_list(None)
    assert [r["title"] for r in rows] == ["State", "Effects", "Custom hooks"]
    assert {r["method"] for r in rows} == {"headings"}

    r = await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))
    assert r.status_code == 204
    assert await db.document_sections.count_documents({"doc_id": doc_id}) == 0


async def test_plain_text_is_split_evenly_without_a_platform_model(client, db) -> None:
    # 测试环境里平台没配模型: 没标题的文档按段落均匀分, 照样 ready
    assert app.dependency_overrides.get(get_llm) is None
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "notes.txt", PLAIN.encode())).json()["data"]["id"]
    assert await run_worker(db)
    methods = await db.document_sections.distinct("method", {"doc_id": doc_id})
    assert methods == ["even"]
