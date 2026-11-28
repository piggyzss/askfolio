"""「关于你」的接口 (注册后第一次进来问一次, 偏好页里随时改):

GET  /me/learner-profile   现在选的 (answered=False: 还没回答也没跳过, 客户端弹「先认识一下你」)
PUT  /me/learner-profile   整份替换; 全空 = 跳过
"""

from fastapi import APIRouter

from app.core.schemas import Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db
from app.modules.learner_profile import service
from app.modules.learner_profile.schemas import LearnerProfile, LearnerProfileUpdate

router = APIRouter(prefix="/me/learner-profile", tags=["learner-profile"])


@router.get("")
async def get_learner_profile(db: Db, user_id: CurrentUserId) -> Resp[LearnerProfile]:
    return ok(await service.get(db, user_id))


@router.put("", responses={422: error_response_doc("细分不属于所选的身份")})
async def save_learner_profile(
    payload: LearnerProfileUpdate, db: Db, user_id: CurrentUserId
) -> Resp[LearnerProfile]:
    return ok(await service.save(db, user_id, payload))
