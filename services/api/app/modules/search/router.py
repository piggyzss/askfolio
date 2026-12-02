"""顶栏搜索的接口: GET /search?q= → 名字里有这个词的知识库、文件名里有这个词的文档 (不搜正文)."""

from fastapi import APIRouter, Query

from app.core.schemas import Resp, ok
from app.deps import CurrentUserId, Db
from app.modules.search.schemas import SearchResults
from app.modules.search.service import search

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def search_titles(db: Db, user_id: CurrentUserId, q: str = Query(default="", max_length=100)) -> Resp[SearchResults]:
    return ok(await search(db, user_id, q))
