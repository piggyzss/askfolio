"""同一个镜像两种启动方式 (config.role): api 只接请求, worker 只跑后台, all 两样都做."""

import asyncio

import pytest
from app import main
from app.core.config import get_settings


@pytest.mark.parametrize(("role", "background"), [("all", True), ("api", False), ("worker", True)])
async def test_only_background_roles_start_the_worker_and_daily_agent(
    monkeypatch, role, background
):
    started: list[str] = []

    async def fake_worker(*a, **k):
        started.append("worker")
        await asyncio.Event().wait()

    async def fake_agenda(*a, **k):
        started.append("agenda")
        await asyncio.Event().wait()

    get_settings.cache_clear()
    s = get_settings()
    monkeypatch.setattr(s, "role", role)
    monkeypatch.setattr(s, "worker_enabled", True)
    monkeypatch.setattr(s, "daily_agent", True)
    monkeypatch.setattr(main.worker, "run_forever", fake_worker)
    monkeypatch.setattr(main.agenda_api, "run_forever", fake_agenda)

    async with main.lifespan(main.app):
        await asyncio.sleep(0.05)  # 让后台任务有机会开始

    assert sorted(started) == (["agenda", "worker"] if background else [])
