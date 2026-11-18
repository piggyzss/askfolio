"""一次性补算: 给之前索引的文档切节, 出建议问题 (Day 12 切节, Day 13 建议问题上线之前的文档).

不补也能用: 学习出题时, 还没切节的文档会退回 "一个父块当一节" (app/learn/passages.py).
补了之后才有真正的章节 (标题, 连续的一段原文).

    cd services/api && uv run python -m scripts.backfill_sections          # 只看要补哪些
    cd services/api && uv run python -m scripts.backfill_sections --apply  # 真的补
    ... --apply --force   已经切过的也重新切 (切节规则改了以后用; 没标题的会再调一次模型)

没有标题的文档会调平台的模型 (每份一次, 只看每段开头); 用量记在文档主人名下.
Day 8 之前索引的 md / txt 没有存规范文本 (document_texts): 这里从原始文件现场解析一次并存下
(和索引时存的是同一份东西), 学习出题按节取原文时要读它.
"""

import asyncio
import sys

from app import db as database
from app.config import get_settings
from app.rag.parser import parse
from app.repositories import documents as doc_repo
from app.repositories import sections as section_repo
from app.repositories import texts as text_repo
from app.services.indexing import index_sections


async def main(apply: bool, force: bool) -> None:
    s = get_settings()
    await database.connect(s.mongo_url, s.db_name)
    db = database.get_db()
    await section_repo.ensure_indexes(db)
    try:
        ready = (
            await db["documents"]
            .find({"deleted": False, "status": "ready"}, {"_id": 1})
            .to_list(None)
        )
        # 节和建议问题都有了才算补过 (建议问题比切节晚上线: 切过节的文档也可能还没有)
        done = set(await db[section_repo.COLLECTION].distinct("doc_id")) & set(
            await db["document_suggestions"].distinct("_id")
        )
        todo = [str(d["_id"]) for d in ready if force or str(d["_id"]) not in done]
        label = "to re-split" if force else "without sections or suggestions"
        print(f"{len(ready)} ready documents, {len(todo)} {label}")
        for doc_id in todo:
            document = await doc_repo.get(db, doc_id)
            if document is None:
                continue
            parsed = await text_repo.get(db, doc_id)
            if parsed is None:
                data = await doc_repo.load_blob(db, doc_id)
                if data is None:
                    print(f"  skip {document.filename}: original file is missing")
                    continue
                parsed = await asyncio.to_thread(parse, data, document.content_type)
                if apply:
                    await text_repo.save(db, doc_id, parsed)
            if apply:
                await index_sections(db, document, parsed.text)
                n = await db[section_repo.COLLECTION].count_documents({"doc_id": doc_id})
                print(f"  {document.filename}: {n} sections")
            else:
                print(f"  would split {document.filename} ({len(parsed.text)} chars)")
    finally:
        await database.disconnect()


if __name__ == "__main__":
    asyncio.run(main("--apply" in sys.argv, "--force" in sys.argv))
