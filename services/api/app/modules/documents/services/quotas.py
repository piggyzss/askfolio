"""拍照和网页导入今天还剩多少: 入口旁边显示「今天还剩 7 页」, 用完之前就让用户知道 (docs/ideas/platform/quota-notice.md 第 2 条).

只读, 不扣额度. 和真正扣额度的地方用同一个计数:
  照片   documents/photos/service.py 按「今天识别过几页」数 photo_pages 集合 (删掉的也算: 钱已经花了)
  网页   documents/services/web_import.py 用 settings 的计数器 (web_import.quota_key)
"""

from datetime import UTC, datetime

from app.core.config import get_settings
from app.core.days import utc_day
from app.core.db import Database
from app.modules.documents.photos import repository as photo_repo
from app.modules.documents.schemas import ImportQuotas, QuotaStatus
from app.modules.documents.services.web_import import quota_key
from app.modules.settings import api as settings


async def import_quotas(db: Database, owner_id: str, now: datetime | None = None) -> ImportQuotas:
    now = now or datetime.now(UTC)
    _, today, resets_at = utc_day(now)
    s = get_settings()
    photos = await photo_repo.count_since(db, owner_id, today)
    web = await settings.quota_count(db, quota_key(owner_id, now))
    return ImportQuotas(
        photo_pages=QuotaStatus(
            limit=s.photo_pages_per_day,
            used=min(photos, s.photo_pages_per_day),
            resets_at=resets_at,
        ),
        web_imports=QuotaStatus(
            limit=s.web_imports_per_day, used=min(web, s.web_imports_per_day), resets_at=resets_at
        ),
    )
