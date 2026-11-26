"""知识点图谱的评测: 改了提示词 / 整理规则后, 不用在网页上重新生成, 在这里跑一遍看指标变好还是变差.

为什么要它: 网页上每重新生成一次, 抽取那一步就要把几十节原文都过一遍模型, 花钱; 而且模型每次回答不一样,
很难分清指标变了是因为改动还是因为运气. 这里用两个办法:

    快照  先把一个知识库的输入 (各节原文、知识库名、文档名) 从本地数据库存成一个文件, 以后不再读数据库
    缓存  每次调模型, 按 (模型, 提示词, 输入, 最多几个 token) 算一个指纹, 回答存进 .cache/.
          下次同样的调用直接用存好的回答, 不花钱、结果也一样. 只改了「整理」的提示词时, 抽取那几十次调用
          都还在缓存里, 只有整理和它后面的几次会真的调模型 (这种做法常叫「录制 / 回放」)

运行 (在 services/api 下):
    uv run python -m eval.graph.run webpack --snapshot <kb_id>   存快照 (要本地 MongoDB 开着)
    uv run python -m eval.graph.run webpack               跑一遍: 有缓存的用缓存, 没有的调模型 (要 .env 里有平台 key)
    uv run python -m eval.graph.run webpack --offline     只用缓存, 一次都不调模型 (缓存里没有的算这次调用失败)
    uv run python -m eval.graph.run webpack --save-baseline   把这次的指标存成基线, 以后都和它比

快照 (inputs/) 和缓存 (.cache/) 里是你的文档原文, 不进 git; 基线 (baseline-<名字>.json) 只有数字, 进 git.
跑完的整张图写到 out/<名字>.json (不进 git), 想看具体分了哪些领域、留下哪些联系就打开它.
"""

import argparse
import asyncio
import hashlib
import json
from pathlib import Path
from typing import Any

from app.core.config import get_settings
from app.llm import get_llm
from app.llm.types import Completion
from app.modules.knowledge_graph import pipeline, service

from eval.graph.metrics import compare, measure

ROOT = Path(__file__).parent
INPUTS = ROOT / "inputs"
CACHE = ROOT / ".cache"
OUT = ROOT / "out"


class Tally:
    """这次一共调了几次模型: 用缓存的、真调的 (和真调花的 token)、失败的."""

    def __init__(self) -> None:
        self.cached = 0
        self.live = 0
        self.failed = 0
        self.input_tokens = 0
        self.output_tokens = 0

    async def usage(self, c: Completion) -> None:
        self.input_tokens += c.input_tokens
        self.output_tokens += c.output_tokens


def cached(ask: pipeline.AskJson | None, model: str, tally: Tally) -> pipeline.AskJson:
    """在调模型的函数外面包一层缓存. ask = None: 只用缓存. 失败 (None) 不存, 下次再试."""

    async def wrapped(system: str, message: str, max_tokens: int) -> Any:
        key = hashlib.sha256(json.dumps([model, system, message, max_tokens]).encode()).hexdigest()
        path = CACHE / key[:2] / f"{key}.json"
        if path.exists():
            tally.cached += 1
            return json.loads(path.read_text())["reply"]
        reply = await ask(system, message, max_tokens) if ask else None
        if reply is None:
            tally.failed += 1
            return None
        tally.live += 1
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"reply": reply}, ensure_ascii=False))
        return reply

    return wrapped


async def snapshot(kb_id: str, name: str) -> None:
    """把一个知识库生成图谱时的输入存下来 (和网页上生成时读的一模一样)."""
    from app.core import db as dbmod
    from app.modules.documents import api as documents
    from app.modules.knowledge_bases import api as knowledge_bases
    from app.modules.knowledge_graph import repository

    s = get_settings()
    await dbmod.connect(s.mongo_url, s.db_name)
    db = dbmod.get_db()
    # 主人: 生成过图谱的知识库, 生成记录里记着是谁
    build = await repository.get_build(db, kb_id)
    if build is None:
        raise SystemExit(f"知识库 {kb_id} 还没在网页上生成过图谱 (找不到主人)")
    kb = await knowledge_bases.require_owned(db, build["owner_id"], kb_id)
    ready = [d for d in await documents.list_by_kb(db, kb_id) if d.status == "ready"]
    data = {
        "kb_name": kb.name,
        "kb_description": kb.description or "",
        "doc_titles": [d.filename for d in ready],
        "sections": await service.load_sections(db, kb_id),
        "doc_names": {d.id: d.filename for d in ready},  # 只给报告用 (流程不读)
    }
    INPUTS.mkdir(exist_ok=True)
    path = INPUTS / f"{name}.json"
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1))
    print(
        f"快照 → {path.relative_to(ROOT)}: {len(data['sections'])} 节, {len(data['doc_titles'])} 份文档"
    )


async def run(name: str, offline: bool, save_baseline: bool) -> None:
    path = INPUTS / f"{name}.json"
    if not path.exists():
        raise SystemExit(f"还没有快照 {path.relative_to(ROOT)}: 先跑 {name} --snapshot <kb_id>")
    data = json.loads(path.read_text())
    s = get_settings()
    tally = Tally()
    live = None
    if not offline:
        gateway = get_llm()
        if gateway is None:
            raise SystemExit(
                "没有平台的模型 (.env 的 ASKFOLIO_LLM_API_KEY); 只想用缓存就加 --offline"
            )
        live = service.asker(gateway, tally.usage)
    ask = cached(live, s.llm_model, tally)

    async def progress(done: int, total: int) -> None:
        print(f"\r抽取 {done} / {total} 节", end="", flush=True)

    state = await pipeline.build_graph(ask=ask, progress=progress).ainvoke(data)
    print()

    now = measure(state)
    OUT.mkdir(exist_ok=True)
    (OUT / f"{name}.json").write_text(
        json.dumps(
            {k: state.get(k) for k in ("topic", "clusters", "concepts", "relations", "issues")},
            ensure_ascii=False,
            indent=1,
        )
    )
    baseline_path = ROOT / f"baseline-{name}.json"
    base = json.loads(baseline_path.read_text()) if baseline_path.exists() else None
    print(f"\n# {name} · {s.llm_model}\n")
    print(f"{'指标':<16}{'这次':>8}{'基线':>8}")
    for key, value, old, mark in compare(now, base):
        print(f"{key:<16}{value!s:>8}{'-' if old is None else old!s:>8}  {mark}")
    names = data.get("doc_names", {})
    per_doc = {names.get(d, d): n for d, n in now["sections_per_doc"].items()}
    print(f"\n各文档读了几节: {per_doc}")
    print(
        f"模型调用: 缓存 {tally.cached} 次, 真调 {tally.live} 次 "
        f"({tally.input_tokens} 输入 + {tally.output_tokens} 输出 token), 失败 {tally.failed} 次"
    )
    if save_baseline:
        baseline_path.write_text(json.dumps(now, ensure_ascii=False, indent=2) + "\n")
        print(f"基线 → {baseline_path.relative_to(ROOT)}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("name", help="快照的名字, 比如 webpack")
    parser.add_argument("--snapshot", metavar="KB_ID", help="从本地数据库存这个知识库的快照")
    parser.add_argument("--offline", action="store_true", help="只用缓存, 不调模型")
    parser.add_argument("--save-baseline", action="store_true", help="把这次的指标存成基线")
    args = parser.parse_args()
    if args.snapshot:
        asyncio.run(snapshot(args.snapshot, args.name))
    else:
        asyncio.run(run(args.name, args.offline, args.save_baseline))


if __name__ == "__main__":
    main()
