"""用户设置的领域层: 自己的模型和 key, "总是用我的 key" 开关, 今天的免费额度,
回答偏好 (语言, 长度), 模型参数 (temperature, 回答长度上限), 这个月的用量.

保存 key 之前先用它真的请求一次: key 填错, 没余额, 模型名拼错, 当场就告诉用户,
而不是等到他提问时才失败. 验证请求很小 (一句话的问题), 花的是用户自己的一点点 token.
"""

import asyncio
from datetime import UTC, datetime

from app.config import get_settings
from app.crypto import encrypt
from app.db import Database, MongoDoc
from app.errors import ApiKeyRequiredError
from app.llm import PROVIDERS, ChatMessage, GatewayFactory, LLMGateway
from app.models import (
    AnswerPreferences,
    FreeTurns,
    GenerationSettings,
    LlmCredential,
    LlmCredentialSave,
    LlmPreferenceUpdate,
    LlmProviderInfo,
    LlmSettings,
    UsageBySource,
    UsageSummary,
)
from app.repositories import llm_usage as usage_repo
from app.repositories import quota as quota_repo
from app.repositories import user_settings as settings_repo
from app.services import llm_access

_VERIFY_SYSTEM = "You are a connectivity check. Reply with the single word OK."


async def get(db: Database, platform: LLMGateway | None, user_id: str) -> LlmSettings:
    now = datetime.now(UTC)
    s = get_settings()
    # 三个查询互不依赖 (都只按当前用户查), 并发
    (own, prefer_own_key), used, (answer, generation) = await asyncio.gather(
        llm_access.own_key(db, user_id),
        quota_repo.used(db, llm_access.quota_key(user_id, now)),
        load_preferences(db, user_id),
    )
    return LlmSettings(
        providers=[
            LlmProviderInfo(
                id=p.id,
                name=p.name,
                models=list(p.models),
                key_url=p.key_url,
                supports_temperature=p.supports_temperature,
            )
            for p in PROVIDERS.values()
        ],
        credential=(
            LlmCredential(
                provider=own.provider,
                model=own.model,
                key_last4=own.key_last4,
                updated_at=own.updated_at,
            )
            if own
            else None
        ),
        prefer_own_key=prefer_own_key,
        free_turns=FreeTurns(
            available=platform is not None,
            limit=s.free_turns_per_day,
            used=used,
            resets_at=llm_access.next_reset(now),
            model=s.llm_model,
            max_output_tokens=s.free_max_output_tokens,
            supports_temperature=PROVIDERS[s.platform_provider].supports_temperature,
        ),
        answer=answer,
        generation=generation,
    )


async def load_preferences(
    db: Database, user_id: str
) -> tuple[AnswerPreferences, GenerationSettings]:
    """回答偏好和模型参数. 没改过 (或存的值已经不合法) 就是默认值: 设置页和提问都用它."""
    doc: MongoDoc = await settings_repo.get(db, user_id) or {}
    return (
        AnswerPreferences.model_validate(doc.get("answer") or {}),
        GenerationSettings.model_validate(doc.get("generation") or {}),
    )


async def update(db: Database, user_id: str, payload: LlmPreferenceUpdate) -> None:
    """只改传了的那几项. "总是用我的 key" 只有存了 key 才能打开 - 没 key 时打开了也没有意义."""
    fields: MongoDoc = {}
    if payload.prefer_own_key is not None:
        fields["prefer_own_key"] = payload.prefer_own_key
    if payload.answer is not None:
        fields["answer"] = payload.answer.model_dump()
    if payload.generation is not None:
        fields["generation"] = payload.generation.model_dump()
    await settings_repo.set_fields(db, user_id, fields)


async def usage(db: Database, user_id: str) -> UsageSummary:
    """这个月 (UTC, 从 1 号零点起) 的用量, 按免费 / 自己的 key 分开."""
    now = datetime.now(UTC)
    since = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    totals = await usage_repo.summarize(db, user_id, since)
    empty = {"answers": 0, "input_tokens": 0, "output_tokens": 0}
    return UsageSummary(
        since=since,
        free=UsageBySource(**totals.get("platform", empty)),
        own_key=UsageBySource(**totals.get("user", empty)),
    )


async def save_credential(
    db: Database, factory: GatewayFactory, user_id: str, payload: LlmCredentialSave
) -> None:
    api_key = payload.api_key.strip() if payload.api_key else None
    if api_key is None:
        api_key = await _stored_key(db, user_id, payload.provider)

    # 先验证, 通过了才落库: 用户永远不会存下一把用不了的 key
    gateway = llm_access.user_gateway(factory, payload.provider, payload.model, api_key)
    events = gateway.stream(system=_VERIFY_SYSTEM, messages=[ChatMessage("user", "ping")])
    async for _ in events:
        pass

    await settings_repo.set_llm(
        db,
        user_id,
        provider=payload.provider,
        model=payload.model,
        api_key_enc=encrypt(api_key),
        key_last4=api_key[-4:],
        now=datetime.now(UTC),
    )


async def delete_credential(db: Database, user_id: str) -> None:
    await settings_repo.clear_llm(db, user_id)


async def _stored_key(db: Database, user_id: str, provider: str) -> str:
    """没传新 key 时沿用存着的那把 - 前提是同一个服务商."""
    own, _ = await llm_access.own_key(db, user_id)
    if own is None or own.provider != provider:
        raise ApiKeyRequiredError(f"an API key is required for provider {provider}")
    return own.api_key
