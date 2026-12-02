"""按天算的额度用的「今天」: 一律按 UTC 零点切 (每天的拍照页数、网页导入次数…), 界面上的「几点重置」也从这里来."""

from datetime import UTC, date, datetime, time, timedelta


def utc_day(now: datetime) -> tuple[date, datetime, datetime]:
    """(今天的日期, 今天零点, 明天零点 = 重置时间)."""
    today = now.astimezone(UTC).date()
    start = datetime.combine(today, time.min, tzinfo=UTC)
    return today, start, start + timedelta(days=1)
