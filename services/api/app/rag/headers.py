"""上下文标签 (Contextual Chunk Headers): 子块算向量之前, 在前面拼上 "文件名 > 各级标题". 纯函数.

为了解决切分的 "标题丢失" (docs/learning/rag/rag.md 第三部分 3-2):
一个长小节被切成几个子块, 只有第一块带着标题, 后面几块只剩正文 ("它的默认值是 30 秒"),
向量里没有 "这是在讲哪个配置" 的信息, 问 "timeout 的默认值" 时就匹配不上.

拼上标签以后, 算向量用的文字变成:
    config.md > 超时设置
    它的默认值是 30 秒……
只改**算向量用的文字**, 存进库里的块 (text, char_start, char_end) 一个字不变 -
引用溯源靠的 text == 原文[char_start:char_end] 照样成立.
"""

import re
from dataclasses import dataclass

_HEADING = re.compile(r"^(#{1,6})[ \t]+(.+?)[ \t#]*$")
_FENCE = re.compile(r"^[ \t]*(```|~~~)")


@dataclass(frozen=True)
class Heading:
    start: int  # 标题行在原文里的起点
    level: int  # 1-6
    title: str


def headings(text: str) -> list[Heading]:
    """一篇 Markdown 里的全部标题, 按出现顺序. 代码块里的 # 开头的行 (注释) 不算."""
    out: list[Heading] = []
    in_fence = False
    pos = 0
    for line in text.splitlines(keepends=True):
        if _FENCE.match(line):
            in_fence = not in_fence
        elif not in_fence and (m := _HEADING.match(line.rstrip("\r\n"))):
            out.append(Heading(pos, len(m.group(1)), m.group(2)))
        pos += len(line)
    return out


def path_at(all_headings: list[Heading], pos: int) -> list[str]:
    """原文 pos 位置所在的各级标题 (从大到小). 只看 pos 之前的标题.

    遇到一个 n 级标题, 就把同级和更低级的旧标题换掉: ## A 下面的 ### B, 碰到 ## C 时 B 也结束了.
    """
    stack: list[Heading] = []
    for h in all_headings:
        if h.start >= pos:
            break
        while stack and stack[-1].level >= h.level:
            stack.pop()
        stack.append(h)
    return [h.title for h in stack]


def with_header(filename: str, path: list[str], text: str) -> str:
    """算向量用的文字: 第一行是 "文件名 > 标题 > 子标题", 空一行, 再接块的原文."""
    return " > ".join([filename, *path]) + "\n\n" + text
