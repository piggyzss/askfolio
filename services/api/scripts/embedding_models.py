"""文本块的向量是哪个 embedding 模型算的: 各有多少块, 和现在配置的模型 (ASKFOLIO_EMBEDDING_MODEL) 对不对得上.

为什么要看: 不同模型算出来的向量不能互相比. 换了模型 (或者服务商把模型下线了) 以后, 旧模型算的块
在检索里分数全是乱的, 却不会报错. 换模型前后跑一下, 就知道还有多少块要重新算.

    cd services/api && uv run python -m scripts.embedding_models
    ... --backfill gemini-embedding-001     给 2026-11-28 以前没记模型的块补上模型名
                                            (确认那时一直是这个模型才用; 本项目 Day 6 起就是它)
线上: 在 Railway 的服务里打开 Shell 跑同样的命令 (连的是线上的库).
"""

import argparse
import asyncio

from app.core import db as database
from app.core.config import get_settings
from app.modules.documents.index.repositories import chunks


def describe(counts: dict[str | None, int], current: str) -> list[str]:
    """报告的每一行 (纯函数, 测试直接喂数字)."""
    if not counts:
        return ["no embedded chunks yet"]
    lines = []
    for model, n in sorted(counts.items(), key=lambda kv: -kv[1]):
        if model == current:
            mark = "current"
        elif model is None:
            mark = "not recorded (before 2026-11-28; run --backfill once you know the model)"
        else:
            mark = "STALE: re-index these documents"
        lines.append(f"{n:>8}  {model or '(none)'}  {mark}")
    stale = sum(n for m, n in counts.items() if m is not None and m != current)
    if stale:
        lines.append(
            f"{stale} chunks were embedded with another model; their search scores are meaningless"
        )
    return lines


async def main(backfill: str | None) -> None:
    s = get_settings()
    await database.connect(s.mongo_url, s.db_name)
    db = database.get_db()
    if backfill:
        print(
            f"backfilled {await chunks.backfill_embedding_model(db, backfill)} chunks with {backfill}"
        )
    print(f"current model: {s.embedding_model}")
    for line in describe(await chunks.count_by_embedding_model(db), s.embedding_model):
        print(line)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Which embedding model each chunk was embedded with"
    )
    parser.add_argument(
        "--backfill", metavar="MODEL", help="record MODEL on chunks that have no model yet"
    )
    asyncio.run(main(parser.parse_args().backfill))
