"""平台建公共知识库、导入 / 更新内容、冻结旧版本 (docs/ideas/rag/web-docs-source.md「公共知识库」).

只有作者在服务器上跑, 用户接口里没有这些操作. 导进来的文档由后台任务入库 (和用户上传一样): worker 要开着.
第一批 7 个库的完整命令见 scripts/public_libraries/first_batch.sh.

    # 1. 建库: 许可证要在允许的名单里, 并给出证据地址 (看的是**文档**的许可证, 不是代码的)
    uv run python -m scripts.public_library create --name "Next.js 16 docs" \\
        --source https://nextjs.org/docs --version 16.4 \\
        --license MIT --license-url https://github.com/vercel/next.js/blob/canary/license.md \\
        --tags frontend,javascript --description "The official Next.js documentation (App Router)."

    # 怎么找页 (三选一, 不写就从 --source 自动找: llms.txt → GitHub 目录 → sitemap → 顺着链接):
    #   --index-pages a,b --prefix P   只取这几个列表页上的链接, 限定在 P 下面 (VOA 的系列列表页)
    #   --urls-file list.txt           精选清单: 一行一个网址, # 开头是注释 (维基百科专题)
    # --exclude-text REGEX             正文里出现这些的页不收 (可以写多次)

    # 2. 导入 (再跑一次就是更新: 没变的不动, 变了的换新, 网站上没了的删掉)
    uv run python -m scripts.public_library import <库 id> --max-pages 200 --delay 1

    # 先看一眼 (不建库、不存东西): 能找到多少页、用哪种办法、抽前几页估总字数 (入库的钱跟着字数走)
    uv run python -m scripts.public_library preview https://nextjs.org/docs --max-pages 300

    # 换一个库的找页办法 (之后再 import: 不在新设置里的页会删掉)
    uv run python -m scripts.public_library set-plan <库 id> --urls-file list.txt

    # 3. 新的大版本建好以后, 冻结旧库 (不再更新, 照常能用, 页面上提示有新版本)
    uv run python -m scripts.public_library freeze <旧库 id> --newer <新库 id>

    # 看有哪些公共库
    uv run python -m scripts.public_library list
"""

import argparse
import asyncio
from pathlib import Path

from app.core import db as database
from app.core.config import get_settings
from app.modules.knowledge_bases import api as kb_api
from app.modules.public_libraries.schemas import FetchPlan
from app.modules.public_libraries.services import build
from app.rag.web import fetch as web_fetch
from pydantic import ValidationError


def _urls_file(path: str) -> list[str]:
    lines = Path(path).read_text(encoding="utf-8").splitlines()
    return [line.strip() for line in lines if line.strip() and not line.lstrip().startswith("#")]


def _plan(args: argparse.Namespace) -> FetchPlan:
    try:
        return FetchPlan(
            index_pages=[p.strip() for p in args.index_pages.split(",") if p.strip()],
            prefix=args.prefix,
            urls=_urls_file(args.urls_file) if args.urls_file else [],
            exclude_text=args.exclude_text or [],
        )
    except ValidationError as e:
        raise build.BuildError(str(e)) from e


def _plan_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--index-pages", default="", help="only take links on these pages (comma-separated)")
    p.add_argument("--prefix", default="", help="with --index-pages: keep links under this URL prefix")
    p.add_argument("--urls-file", default="", help="a curated list: one URL per line, # comments")
    p.add_argument(
        "--exclude-text", action="append", help="skip pages whose text matches this regex (repeatable)"
    )


async def _run(args: argparse.Namespace) -> None:
    s = get_settings()
    web_fetch.trust_fake_ip_dns(s.web_fetch_trusts_fake_ip)
    await database.connect(s.mongo_url, s.db_name)
    db = database.get_db()
    try:
        if args.command == "create":
            kb = await build.create_library(
                db,
                name=args.name,
                description=args.description,
                source_url=args.source,
                version=args.version,
                license_=args.license,
                license_url=args.license_url,
                tags=[t.strip() for t in args.tags.split(",") if t.strip()],
                attribution=args.attribution,
                plan=_plan(args),
            )
            print(f"created {kb.id}  {kb.name}")
        elif args.command == "import":
            r = await build.import_pages(db, args.kb_id, max_pages=args.max_pages, delay=args.delay)
            print(f"found {r.found} pages via {r.method}" + (" (truncated)" if r.truncated else ""))
            print(
                f"added {len(r.added)} · updated {len(r.updated)} · unchanged {len(r.unchanged)} · removed {len(r.removed)}"
            )
            for url, reason in r.skipped.items():
                print(f"  skipped {url}: {reason}")
        elif args.command == "preview":
            p = await build.preview(
                args.source, plan=_plan(args), max_pages=args.max_pages, sample=args.sample
            )
            print(
                f"found {p.found} pages via {p.method}"
                + (" (truncated at --max-pages)" if p.truncated else "")
            )
            print(
                f"sampled {p.sampled}: about {p.avg_chars:,} characters per page, about {p.est_chars:,} in total"
            )
            for url, reason in p.skipped.items():
                print(f"  skipped {url}: {reason}")
        elif args.command == "set-plan":
            await build.set_plan(db, args.kb_id, _plan(args))
            print(f"updated the fetch plan of {args.kb_id}; run import to apply it")
        elif args.command == "freeze":
            await build.freeze(db, args.kb_id, args.newer)
            print(f"froze {args.kb_id}; newer version is {args.newer}")
        else:
            for kb in await kb_api.list_catalog(db):
                assert kb.catalog is not None
                c = kb.catalog
                state = " (frozen)" if c.frozen else ""
                print(
                    f"{kb.id}  {kb.name}{state}  v{c.version}  {c.license}  {kb.document_count} docs  {c.source_url}"
                )
    finally:
        await database.disconnect()


def main() -> None:
    parser = argparse.ArgumentParser(description="Build and update Askfolio public libraries")
    sub = parser.add_subparsers(dest="command", required=True)

    c = sub.add_parser("create")
    c.add_argument("--name", required=True)
    c.add_argument("--description", default="")
    c.add_argument(
        "--source", required=True, help="docs site, or github.com/<owner>/<repo>/tree/<branch>/<dir>"
    )
    c.add_argument("--version", required=True)
    c.add_argument("--license", required=True, help="SPDX name of the DOCS license, e.g. MIT, CC-BY-4.0")
    c.add_argument("--license-url", required=True, help="where the docs license is stated (the evidence)")
    c.add_argument("--tags", default="")
    c.add_argument("--attribution", default="", help="credit text exactly as the license holder asks for it")
    _plan_args(c)

    i = sub.add_parser("import")
    i.add_argument("kb_id")
    i.add_argument("--max-pages", type=int, default=200)
    i.add_argument("--delay", type=float, default=1.0, help="seconds between pages")

    pv = sub.add_parser("preview", help="look before importing: page count and estimated size, stores nothing")
    pv.add_argument("source")
    pv.add_argument("--max-pages", type=int, default=200)
    pv.add_argument("--sample", type=int, default=5, help="how many pages to fetch to estimate size")
    _plan_args(pv)

    sp = sub.add_parser("set-plan", help="change how a library finds its pages (applies on the next import)")
    sp.add_argument("kb_id")
    _plan_args(sp)

    f = sub.add_parser("freeze")
    f.add_argument("kb_id")
    f.add_argument("--newer", required=True)

    sub.add_parser("list")
    try:
        asyncio.run(_run(parser.parse_args()))
    except build.BuildError as e:
        raise SystemExit(f"error: {e}") from e


if __name__ == "__main__":
    main()
