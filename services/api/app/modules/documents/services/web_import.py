"""从网页导入一份文档 (docs/ideas/rag/web-docs-source.md): 用户贴一个网址, 存成知识库里的一份 Markdown 文档.

    检查知识库是自己的 → 扣今天的导入次数 → app/rag/web 抓取 (网站的规则、防 SSRF、抽正文)
      → 存成 .md, 走普通上传 (查重、大小上限、入队索引都一样; 入库时同样过内容审核)

作者的要求是安全、合法地存: 只进抓取人自己的知识库 (分享链接整个关着; 以后重开, 带网页文档的知识库也不能分享),
记着原网址、抓取时间、许可证, 文档开头写明来源; 不能导入时说清楚是哪一条规则.
"""

import re
from datetime import UTC, datetime, timedelta
from urllib.parse import urlsplit

from app.core.config import get_settings
from app.core.days import utc_day
from app.core.db import Database
from app.core.errors import WebPageNotImportableError, quota_details
from app.core.logs import LogEvent, log_event
from app.modules.documents.schemas import Document, WebSource
from app.modules.documents.services import documents
from app.modules.knowledge_bases.api import require_owned
from app.modules.settings import api as settings
from app.rag.web import FetchedPage, WebImportError, fetch_page


def quota_key(owner_id: str, now: datetime) -> str:
    """今天导入次数的计数器 (扣在这里, 入口旁边「今天还剩几次」在 quotas.py 读同一个)."""
    return f"web_import:{owner_id}:{utc_day(now)[0].isoformat()}"


def user_agent() -> str:
    """自报身份: 网站在日志里看得到是 Askfolio、去哪了解 (robots.txt 里认的名字是 AskfolioBot)."""
    return f"AskfolioBot/1.0 (fetches a page when an Askfolio user imports it; +{get_settings().web_fetch_info_url})"


def file_name(title: str, url: str) -> str:
    """文档名: 网页标题 (去掉文件名里不能有的字符, 不超过 120 个字), 没有标题就用网址的主机名."""
    name = re.sub(r"\s+", " ", re.sub(r"[\\/:*?\"<>|\x00-\x1f]+", " ", title)).strip()[:120].strip() or (
        urlsplit(url).hostname or "web page"
    )
    return f"{name}.md"


def with_source_line(markdown: str, url: str) -> str:
    """正文开头写明来源 (署名): 查看原文时一眼看到出处. 不写日期 —— 同一个网页再导一次能认出是同一份 (按内容查重)."""
    return f"> Source: {url}\n\n{markdown}\n"


async def import_web_page(
    db: Database, owner_id: str, kb_id: str, url: str
) -> tuple[Document, bool]:
    await require_owned(
        db, owner_id, kb_id
    )  # 先确认是自己的知识库, 再去抓 (不替别人的知识库发请求)
    s = get_settings()
    now = datetime.now(UTC)
    # 次数在去抓之前扣, 抓不成 / 存不进 (网站不让、正文太长) 也不退: 这个上限防的是拿我们的服务器去刷别的网站,
    # 每一次请求都已经发出去了
    if not await settings.try_consume_quota(
        db, quota_key(owner_id, now), s.web_imports_per_day, now + timedelta(days=2)
    ):
        raise WebPageNotImportableError(
            "daily web import limit reached",
            details=quota_details(
                "web_imports",
                limit=s.web_imports_per_day,
                used=s.web_imports_per_day,
                resets_at=utc_day(now)[2],
                reason="daily_limit",
            ),
        )

    host = urlsplit(url.strip()).hostname
    try:
        page = await fetch_page(
            url,
            user_agent=user_agent(),
            max_bytes=s.web_fetch_max_bytes,
            timeout=s.web_fetch_timeout_seconds,
        )
    except WebImportError as e:
        log_event(LogEvent.WEB_IMPORT_REFUSED, reason=e.reason, host=host, detail=e.detail)
        raise WebPageNotImportableError(
            f"cannot import this page: {e.reason}", details={"reason": e.reason}
        ) from e

    return await save_page(db, owner_id, kb_id, page, host=host)


async def save_page(
    db: Database, owner_id: str, kb_id: str, page: FetchedPage, *, host: str | None = None
) -> tuple[Document, bool]:
    """把取好的一页存成文档 (开头写来源, 记原网址 / 抓取时间 / 许可证), 走普通上传和入库.
    单页导入 (上面) 和公共知识库的建库命令 (public_libraries) 都用它. 调用方已经确认过权限."""
    s = get_settings()
    # 正文太长时 upload 当场报 DocumentTooLongError (Markdown 是纯文本, 上传时就数字数)
    data = with_source_line(page.markdown, page.url).encode()
    document, created = await documents.upload(
        db,
        owner_id,
        kb_id,
        file_name(page.title, page.url),
        data,
        max_bytes=s.max_upload_bytes,
        source=WebSource(url=page.url, fetched_at=page.fetched_at, license=page.license),
    )
    log_event(
        LogEvent.WEB_PAGE_IMPORTED,
        doc=document.id,
        host=host or urlsplit(page.url).hostname,
        created=created,
        license=page.license,
    )
    return document, created
