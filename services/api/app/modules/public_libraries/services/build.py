"""建公共知识库、把文档站的内容导进去、之后更新 (只由平台的命令调用: scripts/public_library.py, 用户接口里没有).

规矩 (2026-12-01 定, docs/ideas/rag/web-docs-source.md「公共知识库」「建库前查许可证」):
  - **只收开源项目的文档**, 文档的许可证明确允许转载和改编 (ALLOWED_LICENSES). 看的是**文档**的许可证,
    不是代码的; 建库时要给出许可证的证据地址 (license_url), 记在库上
  - 每一页照样走单页导入那一套 (网站规则、防 SSRF、抽正文): 网站不让抓的页跳过, 记下原因
  - 慢慢抓 (每页之间等 delay 秒), 每次最多 max_pages 页
  - 大版本各是一个库; 小版本在原库里更新: 再跑一次 import_pages 就是更新

更新怎么认「同一页」: 按文档上记的原网址 (source.url).
    这次取到的内容和库里一样   → 上传按内容查重, 什么都不变 (unchanged)
    内容变了                  → 存成新文档, 删掉旧的那份 (updated)
    网站上没有这一页了         → 删掉 (removed): 删了的节不再计入学习进度
    以前没有                   → 新加 (added)
旧回答里引用的原文是回答当时存下的, 文档换了也照样能看 (见 ask 的出处).
"""

import asyncio
import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import DomainError
from app.modules.documents import api as documents
from app.modules.knowledge_bases import api as kb_api
from app.modules.knowledge_bases.schemas import CATALOG_TAGS, CatalogInfo, KnowledgeBase
from app.modules.public_libraries.schemas import FetchPlan
from app.rag.web import FetchedPage, WebImportError, fetch_page
from app.rag.web.site import SitePages, discover, from_index_pages, from_list

# 允许转载和改编的许可证 (SPDX 名字). CC BY-NC (非商业)、CC BY-ND (禁止改编) 不在里面: 我们是付费 App, 切段落也可能算改编
ALLOWED_LICENSES: frozenset[str] = frozenset(
    {
        "MIT",
        "Apache-2.0",
        "BSD-2-Clause",
        "BSD-3-Clause",
        "ISC",
        "0BSD",
        "CC0-1.0",
        "CC-BY-4.0",
        "CC-BY-SA-4.0",
        "PSF-2.0",  # Python 的文档
        # 不是许可证, 是没有著作权 (比如美国联邦政府的作品: VOA 慢速英语). 同样要给证据地址;
        # 公有领域的网站里常夹着别人的东西 (通讯社稿件、照片), 建库时要筛掉 (2026-12-01 定收 VOA)
        "public-domain",
    }
)

# 这几种是网络临时的问题, 再试一次可能就好了 (别的原因是网站明确说「不」, 不再试)
TRANSIENT = frozenset({"robots_unavailable", "unreachable", "timeout"})

Fetch = Callable[[str], Awaitable[FetchedPage]]
Find = Callable[[str, int], Awaitable[SitePages]]  # (source_url, max_pages) → 要导入的页


class BuildError(Exception):
    """建库的参数不合规矩 (许可证不在名单里、标签不在词表里…): 命令直接停, 不建."""


def user_agent() -> str:
    """建公共库时自报身份: 和用户导入单页时不同的一句, 网站在日志里看得出是在收录开源文档."""
    return (
        "AskfolioBot/1.0 (builds a library of open-source documentation under its license; "
        f"+{get_settings().web_fetch_info_url})"
    )


def _fetcher() -> Fetch:
    """取一页 (网站规则、防 SSRF、抽正文, 和用户导入单页同一套)."""
    s = get_settings()
    ua = user_agent()

    async def fetch(url: str) -> FetchedPage:
        return await fetch_page(
            url, user_agent=ua, max_bytes=s.web_fetch_max_bytes, timeout=s.web_fetch_timeout_seconds
        )

    return fetch


def _finder(plan: FetchPlan) -> Find:
    """按抓取设置找页: 精选清单 / 列表页上的链接 / 自动找 (见 FetchPlan)."""
    ua = user_agent()

    async def find(source_url: str, max_pages: int) -> SitePages:
        if plan.urls:
            return from_list(plan.urls, max_pages)
        if plan.index_pages:
            return await from_index_pages(
                plan.index_pages, plan.prefix or source_url, user_agent=ua, max_pages=max_pages
            )
        return await discover(source_url, user_agent=ua, max_pages=max_pages)

    return find


def check_license(license_: str, license_url: str) -> None:
    if license_ not in ALLOWED_LICENSES:
        raise BuildError(
            f"license {license_!r} is not allowed; only {', '.join(sorted(ALLOWED_LICENSES))}"
        )
    if not license_url.startswith(("https://", "http://")):
        raise BuildError("license_url must link to the license file or page (the evidence)")


async def create_library(
    db: Database,
    *,
    name: str,
    description: str,
    source_url: str,
    version: str,
    license_: str,
    license_url: str,
    tags: list[str],
    attribution: str = "",
    plan: FetchPlan | None = None,
) -> KnowledgeBase:
    check_license(license_, license_url)
    unknown = [t for t in tags if t not in CATALOG_TAGS]
    if unknown:
        raise BuildError(f"unknown tags {unknown}; pick from {', '.join(CATALOG_TAGS)}")
    info = CatalogInfo.model_validate(
        {
            "source_url": source_url,
            "version": version,
            "license": license_,
            "license_url": license_url,
            "checked_at": datetime.now(UTC),
            "tags": tags,
            "attribution": attribution.strip(),
            "share_alike": license_.startswith("CC-BY-SA"),
        }
    )
    return await kb_api.create_catalog(
        db, name, description, info, (plan or FetchPlan()).model_dump()
    )


async def _require_library(db: Database, kb_id: str) -> KnowledgeBase:
    kb = await kb_api.get_catalog(db, kb_id)
    if kb is None or kb.catalog is None:
        raise BuildError(f"{kb_id} is not a public library")
    return kb


async def get_plan(db: Database, kb_id: str) -> FetchPlan:
    await _require_library(db, kb_id)
    return FetchPlan.model_validate(await kb_api.get_fetch_plan(db, kb_id))


async def set_plan(db: Database, kb_id: str, plan: FetchPlan) -> None:
    """换抓取设置 (比如维基专题从「大纲页上的链接」换成精选清单). 下次 import 按新设置: 不在新设置里的页会被删掉."""
    await _require_library(db, kb_id)
    await kb_api.set_fetch_plan(db, kb_id, plan.model_dump())


@dataclass
class ImportReport:
    method: str  # 用哪种办法找到的页 (llms_txt / github / sitemap / crawl / index_pages / list)
    found: int
    truncated: bool
    added: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    unchanged: list[str] = field(default_factory=list)
    removed: list[str] = field(default_factory=list)
    skipped: dict[str, str] = field(default_factory=dict)  # 网址 → 原因 (网站不让、没有正文、太长…)


async def import_pages(
    db: Database,
    kb_id: str,
    *,
    max_pages: int = 200,
    delay: float = 1.0,
    fetch: Fetch | None = None,
    find: Find | None = None,
    retry_delay: float = 5.0,
) -> ImportReport:
    """找页 → 一页页取 → 存成文档 (入库由后台任务做). 再跑一次就是更新. fetch / find 可以注入 (测试不联网)."""
    kb = await _require_library(db, kb_id)
    assert kb.catalog is not None
    if kb.catalog.frozen:
        raise BuildError(
            f"{kb.name} is frozen (an older major version); build the new version instead"
        )
    plan = await get_plan(db, kb_id)
    fetch = fetch or _fetcher()
    owner = kb.owner_id

    async def fetch_once_more(url: str) -> FetchedPage:
        """临时的问题 (取不到 robots.txt、连不上、超时) 等几秒再试一次; 网站说「不」的 (robots、noai…) 不再试."""
        try:
            return await fetch(url)
        except WebImportError as e:
            if e.reason not in TRANSIENT:
                raise
            await asyncio.sleep(retry_delay)
            return await fetch(url)

    excluded = [re.compile(p, re.IGNORECASE) for p in plan.exclude_text]
    pages = await (find or _finder(plan))(kb.catalog.source_url, max_pages)
    report = ImportReport(method=pages.method, found=len(pages.urls), truncated=pages.truncated)
    before = {d.source.url: d for d in await documents.list_by_kb(db, kb_id) if d.source}
    seen: set[str] = set()

    for i, url in enumerate(pages.urls):
        if i and delay:
            await asyncio.sleep(delay)  # 同一个网站慢慢抓
        try:
            page = await fetch_once_more(url)
            if any(p.search(page.markdown) for p in excluded):
                report.skipped[url] = "excluded"  # 比如 VOA 根据通讯社稿件改编的: 不是公有领域
                continue
            doc, created = await documents.save_page(db, owner, kb_id, page)
        except WebImportError as e:
            report.skipped[url] = e.reason
            continue
        except DomainError as e:  # 太长、文件太大…: 这一页不收, 别的照常
            report.skipped[url] = type(e).__name__
            continue
        seen.add(url)
        old = before.get(url)
        if not created:
            report.unchanged.append(url)
        elif old is not None and old.id != doc.id:
            await documents.delete_document(db, owner, old.id)
            report.updated.append(url)
        else:
            report.added.append(url)

    # 网站上没有了的页 (或者不在新的抓取设置里了): 删掉. 这次被截断 (页数到上限) 时不删: 没列到的页不一定是没了
    if not pages.truncated:
        for url, old in before.items():
            if url not in seen and url not in report.skipped:
                await documents.delete_document(db, owner, old.id)
                report.removed.append(url)

    await kb_api.mark_checked(db, kb_id)
    return report


@dataclass
class Preview:
    """导入前先看一眼: 找到多少页、用哪种办法找到的、抽几页估出来的总字数 (入库的钱跟着字数走)."""

    method: str
    found: int
    truncated: bool
    sampled: int  # 实际取到了几页样本
    avg_chars: int
    est_chars: int
    skipped: dict[str, str] = field(default_factory=dict)


async def preview(
    source_url: str,
    *,
    plan: FetchPlan | None = None,
    max_pages: int = 200,
    sample: int = 5,
    fetch: Fetch | None = None,
    find: Find | None = None,
) -> Preview:
    """只找页 + 抽前几页量字数, 不建库、不存任何东西 (scripts/public_library.py preview)."""
    fetch = fetch or _fetcher()
    pages = await (find or _finder(plan or FetchPlan()))(source_url, max_pages)
    sizes: list[int] = []
    skipped: dict[str, str] = {}
    for url in pages.urls[:sample]:
        try:
            sizes.append(len((await fetch(url)).markdown))
        except WebImportError as e:
            skipped[url] = e.reason
    avg = sum(sizes) // len(sizes) if sizes else 0
    return Preview(
        method=pages.method,
        found=len(pages.urls),
        truncated=pages.truncated,
        sampled=len(sizes),
        avg_chars=avg,
        est_chars=avg * len(pages.urls),
        skipped=skipped,
    )


async def freeze(db: Database, old_id: str, newer_id: str) -> None:
    """新的大版本建好了: 旧库冻结 (不再更新, 照常能用), 页面顶部提示「有新版本」."""
    for kb_id in (old_id, newer_id):
        await _require_library(db, kb_id)
    await kb_api.freeze(db, old_id, newer_id)
