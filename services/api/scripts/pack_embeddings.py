"""把以前存成数字数组的向量转成二进制 (2026-11-30 起新写的都是二进制, 见 child_chunks 的 pack).

    cd services/api && uv run python -m scripts.pack_embeddings          # 先看有多少要转
    cd services/api && uv run python -m scripts.pack_embeddings --apply  # 真的转

线上: Railway 后端服务 → Shell 里跑. 可以重复跑 (只转还是数组的), 转的过程中检索照常:
读的地方两种格式都认, Atlas 的向量索引也两种都认. 每个向量从约 9.9 KB 变成约 3.1 KB.
"""

import argparse
import asyncio

from app.core import db as database
from app.core.config import get_settings
from app.modules.documents.index.repositories import chunks


async def main(apply: bool) -> None:
    s = get_settings()
    await database.connect(s.mongo_url, s.db_name)
    try:
        db = database.get_db()
        before = await chunks.count_unpacked(db)
        print(f"还是数字数组的向量: {before} 个")
        if not apply or before == 0:
            if before:
                print("加 --apply 才会真的转")
            return
        done = await chunks.pack_embeddings(db)
        print(f"转好了 {done} 个; 剩下 {await chunks.count_unpacked(db)} 个 (应该是 0)")
    finally:
        await database.disconnect()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--apply", action="store_true", help="真的转 (不加只数一数)")
    asyncio.run(main(ap.parse_args().apply))
