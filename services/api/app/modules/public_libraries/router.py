"""公共知识库的接口 (目录、添加、移除). 建库和更新不在这里: 只由平台的命令做 (scripts/public_library.py).

    GET    /public-libraries                  目录 (全部; 已添加的排前面, 带标签词表和「已添加几个 / 最多几个」)
    GET    /public-libraries/added            我添加着的 (最近用过的在前): 切换抽屉的「公共知识库」一组
    GET    /public-libraries/{id}             一个公共库 (来源、版本、许可证、更新日期、我添加了没有)
    PUT    /public-libraries/{id}/membership  添加 (到上限 429 PUBLIC_LIBRARY_LIMIT)
    DELETE /public-libraries/{id}/membership  移除 (?erase_records=true: 同时删我的记录)
提问、练习就用普通的知识库接口 (/knowledge-bases/{id}/...): 权限检查认得公共库 (require_usable).
"""

from fastapi import APIRouter, Query, Response, status

from app.core.schemas import Resp, ok
from app.deps import CurrentUserId, Db
from app.modules.public_libraries.schemas import PublicLibrary, PublicLibraryList
from app.modules.public_libraries.services import catalog

router = APIRouter(prefix="/public-libraries", tags=["public-libraries"])


@router.get("")
async def list_public_libraries(db: Db, user_id: CurrentUserId) -> Resp[PublicLibraryList]:
    return ok(await catalog.catalog(db, user_id))


# /added 要写在 /{kb_id} 前面: 反过来 "added" 会被当成一个 id
@router.get("/added")
async def list_added_libraries(db: Db, user_id: CurrentUserId) -> Resp[list[PublicLibrary]]:
    return ok(await catalog.added_libraries(db, user_id))


@router.get("/{kb_id}")
async def get_public_library(kb_id: str, db: Db, user_id: CurrentUserId) -> Resp[PublicLibrary]:
    return ok(await catalog.get(db, user_id, kb_id))


@router.put("/{kb_id}/membership")
async def add_public_library(kb_id: str, db: Db, user_id: CurrentUserId) -> Resp[PublicLibrary]:
    return ok(await catalog.add(db, user_id, kb_id))


@router.delete("/{kb_id}/membership", status_code=status.HTTP_204_NO_CONTENT)
async def remove_public_library(
    kb_id: str,
    db: Db,
    user_id: CurrentUserId,
    erase_records: bool = Query(
        default=False, description="同时硬删我在这个库里的提问、练习、复习卡"
    ),
) -> Response:
    """移除: 默认只从列表里拿掉, 记录保留 (重新添加就回来)."""
    await catalog.remove(db, user_id, kb_id, erase_records=erase_records)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
