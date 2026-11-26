"""Splitter 的测试: 纯函数, 不需要数据库.

不逐个断言 "第 3 块应该从第 812 个字符开始" - 那种测试一调参数就全红, 也说明不了切得对不对.
测的是**不变式**: 不管文本长什么样, 上限设多少, 切出来的结果都必须满足的几条性质.
"""

from app.rag.splitter import estimate_tokens, split
from app.rag.types import Chunk

PARENT_MAX, CHILD_MAX = 60, 15


def split_small(text: str):
    return split(text, parent_max_tokens=PARENT_MAX, child_max_tokens=CHILD_MAX)


def assert_tiles(
    text: str, start: int, end: int, chunks: tuple[Chunk, ...] | list, max_tokens: int
):
    """chunks 按顺序铺满 text[start:end].

    区间对得上原文, 不超上限, 首尾没有空白, 块与块之间只隔着空白.
    """
    cursor = start
    for c in chunks:
        assert text[c.char_start : c.char_end] == c.text
        assert c.tokens == estimate_tokens(c.text) <= max_tokens
        assert c.text == c.text.strip()
        assert text[cursor : c.char_start].strip() == ""  # 和上一块之间没有漏掉内容
        cursor = c.char_end
    assert text[cursor:end].strip() == ""


def assert_valid(text: str, parents) -> None:
    assert_tiles(text, 0, len(text), parents, PARENT_MAX)
    assert [p.seq for p in parents] == list(range(len(parents)))
    children = [c for p in parents for c in p.children]
    assert [c.seq for c in children] == list(range(len(children)))  # 子块在整篇文档里连续编号
    for p in parents:
        assert p.children, "每个父块至少有一个子块"
        assert_tiles(text, p.char_start, p.char_end, p.children, CHILD_MAX)


SECTION = (
    "## {n}. Topic\n\n"
    "This paragraph explains topic {n} in a few short sentences. It is long enough.\n\n"
)


def test_estimate_tokens():
    assert estimate_tokens("") == 0
    assert estimate_tokens("abcd") == 1
    assert estimate_tokens("abcde") == 2  # 向上取整: 宁可估大
    assert estimate_tokens("你好，世界") == 5  # 中文和全角标点一个字一个 token


def test_blank_text_has_no_chunks():
    assert split("") == []
    assert split(" \n\n\t ") == []


def test_short_text_is_one_parent_with_one_child():
    text = "\n\n  # Hello\n\nworld  \n"
    [parent] = split(text)
    assert parent.text == "# Hello\n\nworld"
    assert [c.text for c in parent.children] == [parent.text]
    assert text[parent.char_start : parent.char_end] == parent.text  # 首尾空白不算进块里


def test_markdown_document_satisfies_invariants():
    text = "# Guide\n\n" + "".join(SECTION.format(n=n) for n in range(30))
    parents = split_small(text)
    assert len(parents) > 3
    assert_valid(text, parents)


def test_sections_are_not_cut_in_the_middle_when_they_fit():
    """每个小节都装得进一个父块时, 父块的切口全部落在标题前面."""
    text = "".join(SECTION.format(n=n) for n in range(20))
    parents = split_small(text)
    assert all(p.text.startswith("## ") for p in parents)


def test_chinese_text_without_spaces_or_newlines():
    """中文没有空格, 只能在句号这类标点处切."""
    text = "中文句子没有空格，也不换行。" * 60  # 每句 14 个字, 装得进一个子块
    parents = split_small(text)
    assert_valid(text, parents)
    assert all(c.text.endswith("。") for p in parents for c in p.children)


def test_text_without_any_boundary_is_hard_cut():
    text = "x" * 1000
    parents = split_small(text)
    assert_valid(text, parents)
    assert "".join(p.text for p in parents) == text


def test_offsets_count_characters_not_bytes():
    """emoji 和中文在 UTF-8 里占好几个字节, 偏移量按字符算, 切片才对得上."""
    text = ("😀 表情和中文混在一起。 " * 30).strip()
    assert_valid(text, split_small(text))


def test_split_is_deterministic():
    text = "# Guide\n\n" + "".join(SECTION.format(n=n) for n in range(10))
    assert split_small(text) == split_small(text)


def test_heading_break_keeps_a_heading_with_its_section():
    """heading_break (默认关): 当前块已经装了不少时, 下一节的标题另起一块, 不挂在上一块的末尾."""
    text = (
        "# One\n\n"
        + "alpha " * 80  # 约 120 token
        + "\n\n# Two\n\n"
        + "beta " * 20  # 约 30 token
        + "\n\n# Three\n\n"
        + "gamma " * 80
    )
    # 关着 (现在的行为): 第一块装满前会顺手装进「# Two」这一小节, 第二节被夹在块中间
    off = [
        c.text
        for p in split(text, parent_max_tokens=1000, child_max_tokens=200)
        for c in p.children
    ]
    assert [t.split("\n")[0] for t in off] == ["# One", "# Three"]
    on = [
        c
        for p in split(text, parent_max_tokens=1000, child_max_tokens=200, heading_break=0.5)
        for c in p.children
    ]
    assert [c.text.split("\n")[0] for c in on] == ["# One", "# Two"]
    assert all(c.tokens <= 200 for c in on)
    # 块还很空时不提前断开: 每个标题一块会切出太多小块 (「# Three」跟在「# Two」后面, 没有另起一块)
    assert "# Three" in on[1].text
