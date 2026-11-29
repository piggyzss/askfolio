"""提问的压测: 一波一波加大同时提问的人数, 看首字时间、成功率、被闸门挡回的比例.

要先起一个用假模型的后端 (不花钱, 见 README.md), 再跑:

    uv run python -m loadtest.ask_load --phase setup --users 200     # 后端用很快的假模型 (0.05 秒) 时: 建用户、传文档、等处理完
    uv run python -m loadtest.ask_load --phase load --waves 10,25,50,100,200   # 后端换成 5 秒的假模型后: 压测

分两段是因为每份文档入库要调模型出建议问题, 用 5 秒的假模型时 200 份要排半个多小时.
建好的用户和知识库记在 loadtest/.users.json (不进 git), 第二段直接用.

每一波: N 个不同的用户 (每人一个知识库) 同时问一个问题, 等所有人都结束再下一波.
用不同的用户, 是因为每人同时最多 2 个回答、每天免费 3 次: 同一个人压不出并发.

量的东西:
  first p50/p95   从发出请求到收到第一段字 (用户感觉到的「快不快」)
  total p50       整个回答写完
  ok / busy / err 成功 / 被全局闸门挡回 (503 LLM_UNAVAILABLE, 「人多, 稍后再试」) / 其他错误
"""

import argparse
import asyncio
import json
import statistics
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

import httpx


@dataclass
class Result:
    status: str  # ok / busy / error
    first_ms: float | None
    total_ms: float
    detail: str = ""


def pct(values: list[float], p: float) -> str:
    if not values:
        return "-"
    values = sorted(values)
    return f"{values[min(len(values) - 1, int(p * len(values)))]:.0f}ms"


async def setup_user(client: httpx.AsyncClient, run: str, i: int) -> tuple[str, str]:
    """一个用户 + 一个有一份文档的知识库 (提问要求知识库里有处理好的文档). 返回 (用户 id, 知识库 id)."""
    user = f"github:load-{run}-{i}"
    h = {"X-User-Id": user}
    r = await client.post(
        "/knowledge-bases",
        json={"name": f"load {i}", "description": "", "visibility": "private"},
        headers=h,
    )
    r.raise_for_status()
    kb_id = r.json()["data"]["id"]
    files = {
        "file": ("notes.md", b"# Notes\n\nDeploy the api to railway, then push.", "text/markdown")
    }
    (
        await client.post(f"/knowledge-bases/{kb_id}/documents", files=files, headers=h)
    ).raise_for_status()
    return user, kb_id


async def wait_ready(client: httpx.AsyncClient, users: list[tuple[str, str]]) -> None:
    """等所有文档处理完 (后端的 worker 在跑)."""
    for user, kb_id in users:
        for _ in range(120):
            r = await client.get(f"/knowledge-bases/{kb_id}/documents", headers={"X-User-Id": user})
            if all(d["status"] in ("ready", "failed") for d in r.json()["data"]["items"]):
                break
            await asyncio.sleep(0.5)


async def ask_once(client: httpx.AsyncClient, user: str, kb_id: str) -> Result:
    start = time.perf_counter()
    first: float | None = None
    try:
        async with client.stream(
            "POST",
            f"/knowledge-bases/{kb_id}/ask",
            json={"question": "how do I deploy the api?"},
            headers={"X-User-Id": user},
        ) as r:
            if r.status_code != 200:
                body = json.loads(await r.aread())
                code = str(body.get("code", r.status_code))
                status = "busy" if r.status_code == 503 else "error"
                return Result(status, None, (time.perf_counter() - start) * 1000, code)
            event = ""
            async for line in r.aiter_lines():
                if line.startswith("event: "):
                    event = line[7:]
                    if event == "delta" and first is None:
                        first = (time.perf_counter() - start) * 1000
                    if event == "error":
                        status = "error"
                elif line.startswith("data: ") and event == "error":
                    code = str(json.loads(line[6:]).get("code", ""))
                    busy = code.startswith("503") or "UNAVAILABLE" in code
                    return Result(
                        "busy" if busy else "error",
                        first,
                        (time.perf_counter() - start) * 1000,
                        code,
                    )
    except httpx.HTTPError as e:
        return Result("error", first, (time.perf_counter() - start) * 1000, type(e).__name__)
    return Result("ok", first, (time.perf_counter() - start) * 1000)


async def wave(client: httpx.AsyncClient, users: list[tuple[str, str]]) -> list[Result]:
    return await asyncio.gather(*(ask_once(client, u, k) for u, k in users))


def report(n: int, results: list[Result], seconds: float) -> str:
    ok = [r for r in results if r.status == "ok"]
    busy = sum(r.status == "busy" for r in results)
    err = [r for r in results if r.status == "error"]
    firsts = [r.first_ms for r in ok if r.first_ms is not None]
    totals = [r.total_ms for r in ok]
    errs = ",".join(sorted({r.detail for r in err}))[:60]
    return (
        f"{n:>5} | {len(ok):>4} {busy:>5} {len(err):>4} | {pct(firsts, 0.5):>8} {pct(firsts, 0.95):>8} | "
        f"{pct(totals, 0.5):>8} | {seconds:>5.1f}s | {statistics.mean([r.total_ms for r in results]) / 1000:.1f}s {errs}"
    )


USERS_FILE = Path(__file__).with_name(".users.json")


async def main(base: str, phase: str, users_n: int, waves: list[int]) -> None:
    limits = httpx.Limits(max_connections=max(waves + [users_n]) + 10)
    async with httpx.AsyncClient(base_url=base, timeout=120, limits=limits) as client:
        if phase in ("setup", "all"):
            run = uuid.uuid4().hex[:6]
            print(f"setting up {users_n} users ...")
            users = await asyncio.gather(*(setup_user(client, run, i) for i in range(users_n)))
            await wait_ready(client, list(users))
            USERS_FILE.write_text(json.dumps(users))
            print(f"ready; saved to {USERS_FILE.name}")
        if phase in ("load", "all"):
            users = [tuple(u) for u in json.loads(USERS_FILE.read_text())]
            print("    N |   ok  busy  err |  first50  first95 |  total50 |  wave | avg")
            for n in waves:
                start = time.perf_counter()
                results = await wave(client, list(users[:n]))
                print(report(n, results, time.perf_counter() - start), flush=True)
                await asyncio.sleep(2)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8012")
    ap.add_argument("--phase", choices=["setup", "load", "all"], default="all")
    ap.add_argument("--users", type=int, default=200)
    ap.add_argument("--waves", default="10,25,50,100,200")
    args = ap.parse_args()
    asyncio.run(main(args.base, args.phase, args.users, [int(x) for x in args.waves.split(",")]))
