"""出处的位置: 给还没有位置的出处补上 (这一句在整份文档里的字符区间, 点出处时文档抽屉高亮它).

新出的题在定位出处时就算好了位置 (tutor.locate). 这里管的是早先存下的数据:
作答记录 (learn_answers) 和存档里进行中的一轮, 都是加位置之前写的, 出处里只有文字.

补的办法: 出处的 "前文 + 标亮" 是从原文片段里原样切出来的, 而片段又是文档原文的一段,
所以在文档原文里找这串字, 找到的地方往后挪过前文, 就是标亮那一句的起点.
没有前文 (这一句正好在片段开头) 时只找标亮那一句. 找不到 (模型改过字, 文档重新上传过) 就不补.

只在有出处缺位置时才读文档原文, 每份文档最多读一次; 新数据不多花一次读取.
"""

from collections.abc import Iterable

from app.db import Database
from app.learn.state import Source
from app.repositories import texts
from app.repositories.sections import split_section_id


async def fill_missing_positions(db: Database, items: Iterable[tuple[str, list[Source]]]) -> None:
    """items: (出处所属的 section_id, 那道题的出处). 原地补上 doc_id / char_start / char_end."""
    cache: dict[str, str] = {}
    for section_id, sources in items:
        doc_id = split_section_id(section_id)[0]
        for source in sources:
            if "char_start" in source or not doc_id or not source["highlight"]:
                continue
            if doc_id not in cache:
                parsed = await texts.get(db, doc_id)
                cache[doc_id] = parsed.text if parsed else ""
            start = locate_in(cache[doc_id], source["before"], source["highlight"])
            if start is not None:
                source |= {
                    "doc_id": doc_id,
                    "char_start": start,
                    "char_end": start + len(source["highlight"]),
                }


def locate_in(text: str, before: str, highlight: str) -> int | None:
    """标亮那一句在文档原文里的起点; 找不到是 None."""
    at = text.find(before + highlight)
    return None if at < 0 else at + len(before)
