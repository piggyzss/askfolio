"""间隔重复复习的接口: 答过的题变成复习卡片, 按 FSRS 排下次复习. 不调模型. 由 learn/router.py 挂上.

    GET  /knowledge-bases/{kb_id}/review   现在到期的卡片
    POST /review/cards/{card_id}           复习一张
"""

from fastapi import APIRouter

from app.core.schemas import Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db
from app.modules.learn.review import service as review
from app.modules.learn.review.schemas import ReviewAnswer, ReviewDeck, ReviewOutcome

router = APIRouter()


@router.get(
    "/knowledge-bases/{kb_id}/review",
    responses={404: error_response_doc("知识库不存在或没有权限")},
)
async def review_deck(kb_id: str, db: Db, user_id: CurrentUserId) -> Resp[ReviewDeck]:
    """这个知识库现在到期的复习卡片 (最多 20 张, 最早到期的在前)."""
    return ok(await review.due_deck(db, user_id, kb_id))


@router.post(
    "/review/cards/{card_id}",
    responses={404: error_response_doc("卡片不存在或不是你的")},
)
async def review_card(
    card_id: str, payload: ReviewAnswer, db: Db, user_id: CurrentUserId
) -> Resp[ReviewOutcome]:
    """复习一张: 选择题按选的对不对评分, 其他题型用自己评的四档; 返回下次到期的时间."""
    return ok(await review.review(db, user_id, card_id, payload.rating, payload.choice))
