"""离线评测使用的最终答案生成：复用线上问答的 Prompt 构造，不经过用户额度和历史写入。"""

import asyncio

from app.core.errors import LLMUnavailableError
from app.llm import ChatMessage, LLMGateway, TextDelta, get_llm
from app.modules.ask.services.prompt import build_system_prompt, build_user_message
from app.modules.documents.services.retrieval import Context
from app.modules.settings.schemas import AnswerPreferences


async def generate_answer(
    context: Context, question: str, gateway: LLMGateway | None = None
) -> str:
    """使用线上相同的 system/user Prompt 生成答案，但不走计费、缓存或历史持久化。

    默认使用平台模型和默认回答偏好，适用于离线单轮基线。
    可以传入 gateway 供 Agent 评测复用同一个模型客户端。
    """
    model = gateway or get_llm()
    if model is None:
        raise SystemExit("answer evaluation needs the platform LLM key (ASKFOLIO_LLM_API_KEY)")

    for attempt in range(4):
        try:
            parts: list[str] = []
            async for event in model.stream(
                system=build_system_prompt(AnswerPreferences()),
                messages=[ChatMessage("user", build_user_message(context, question))],
            ):
                if isinstance(event, TextDelta):
                    parts.append(event.text)
            return "".join(parts)
        except LLMUnavailableError:
            await asyncio.sleep(20 * (attempt + 1))
    raise SystemExit("LLM kept failing; try again later")
