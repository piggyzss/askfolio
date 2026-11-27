"""沙箱 + 编程题判分 (docs/ideas/agent/learner-agent.md 第 5 项).

本机沙箱真的运行代码 (测试跑在开发环境); E2B 用一个假的 SDK 测「开 → 写文件 → 跑 → 关」的顺序.
出题和提示用按系统提示词回答的假模型.
"""

import json

import pytest
from app.core.config import get_settings
from app.core.errors import SandboxUnavailableError
from app.modules.learn.coding import harness
from app.modules.learn.coding import writer as coding_writer
from app.modules.learn.coding.service import run_tests
from app.sandbox import e2b as e2b_runner
from app.sandbox import get_runner
from app.sandbox.local import LocalRunner
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb, run_worker, upload

TESTS = [
    {"call": "is_palindrome('abba')", "expected": "True"},
    {"call": "is_palindrome('abc')", "expected": "False"},
    {"call": "is_palindrome('Abba')", "expected": "True"},
    {"call": "is_palindrome('')", "expected": "True"},
]
RIGHT = "def is_palindrome(s):\n    s = s.lower()\n    return s == s[::-1]\n"
CASE_SENSITIVE = "def is_palindrome(s):\n    return s == s[::-1]\n"


# ----------------------------------------------------------------------------- 本机沙箱


async def test_local_runner_runs_code_with_an_empty_environment(monkeypatch) -> None:
    monkeypatch.setenv("ASKFOLIO_SECRET_FOR_TEST", "s3cret")
    code = "import os\nprint('hi', os.environ.get('ASKFOLIO_SECRET_FOR_TEST'))\n"
    r = await LocalRunner().run({"main.py": code}, ["python", "main.py"], 5)
    assert r.stdout.strip() == "hi None" and r.exit_code == 0  # 拿不到我们的环境变量


async def test_local_runner_stops_infinite_loops() -> None:
    r = await LocalRunner().run({"main.py": "while True: pass\n"}, ["python", "main.py"], 1)
    assert r.timed_out


async def test_local_runner_clips_huge_output() -> None:
    r = await LocalRunner().run({"main.py": "print('x' * 100000)\n"}, ["python", "main.py"], 5)
    assert len(r.stdout) < 25_000 and r.stdout.endswith("(output truncated)")


# ----------------------------------------------------------------------------- 判题


async def test_judging_right_wrong_and_broken_code() -> None:
    runner = LocalRunner()
    results, _ = await run_tests(runner, RIGHT, TESTS)
    assert [r["ok"] for r in results] == [True, True, True, True]
    results, _ = await run_tests(runner, CASE_SENSITIVE, TESTS)
    assert [r["ok"] for r in results] == [True, True, False, True]
    assert results[2]["got"] == "False"
    results, _ = await run_tests(runner, "def is_palindrome(s:\n", TESTS)
    assert all(not r["ok"] and "SyntaxError" in r["error"] for r in results)
    results, _ = await run_tests(runner, "def is_palindrome(s):\n    return 1 / 0\n", TESTS)
    assert "ZeroDivisionError" in results[0]["error"]


async def test_an_infinite_loop_fails_every_test() -> None:
    results, timed_out = await run_tests(
        LocalRunner(), "def is_palindrome(s):\n    while True: pass\n", TESTS
    )
    assert timed_out and all(r["error"] == "Timed out" for r in results)


async def test_printing_a_fake_result_line_does_not_count() -> None:
    # 用户代码自己打一行「全部通过」: 没有这次的 nonce, 判题脚本不认
    fake = json.dumps([{"ok": True}] * 4)
    code = (
        f"print('ASKFOLIO-0000000000000000:' + {fake!r})\ndef is_palindrome(s):\n    return False\n"
    )
    results, _ = await run_tests(LocalRunner(), code, TESTS)
    assert [r["ok"] for r in results] == [False, True, False, False]


def test_parse_ignores_lines_without_the_nonce() -> None:
    assert harness.parse("noise\nother", "N:", 1) is None
    assert harness.parse('N:[{"ok": true}]', "N:", 1) == [{"ok": True}]
    assert harness.parse('N:[{"ok": true}]', "N:", 2) is None  # 条数对不上


# ----------------------------------------------------------------------------- 选哪种沙箱


def test_the_local_sandbox_is_refused_outside_development(monkeypatch) -> None:
    s = get_settings()
    monkeypatch.setattr(s, "environment", "production")
    with pytest.raises(SandboxUnavailableError):
        get_runner()
    monkeypatch.setattr(s, "sandbox", "off")
    monkeypatch.setattr(s, "environment", "development")
    with pytest.raises(SandboxUnavailableError):
        get_runner()
    monkeypatch.setattr(s, "sandbox", "e2b")  # 没有 key
    with pytest.raises(SandboxUnavailableError):
        get_runner()


async def test_e2b_runner_creates_writes_runs_and_always_kills(monkeypatch) -> None:
    calls: list[object] = []

    class FakeSandbox:
        @classmethod
        async def create(cls, **kw):
            calls.append(("create", kw["allow_internet_access"]))
            return cls()

        def __init__(self) -> None:
            outer = self

            class Files:
                async def write(self, path, data):
                    calls.append(("write", path))

            class Commands:
                async def run(self, cmd, timeout):
                    calls.append(("run", cmd))
                    raise RuntimeError("network blip")

            self.files, self.commands, self._outer = Files(), Commands(), outer

        async def kill(self):
            calls.append("kill")

    monkeypatch.setattr(e2b_runner, "AsyncSandbox", FakeSandbox)
    with pytest.raises(RuntimeError):
        await e2b_runner.E2BRunner("key").run({"a.py": "x"}, ["python", "a.py"], 5)
    assert calls[0] == ("create", False)  # 不联网
    assert ("write", "/home/user/job/a.py") in calls
    assert calls[-1] == "kill"  # 出错了也关掉


# ----------------------------------------------------------------------------- 出题和交卷 (接口)

LESSON = (
    "# Strings in Python\n\n"
    "Strings can be reversed with slicing: `s[::-1]`. Use `s.lower()` to ignore case.\n\n"
    "```python\nword = 'Level'\nprint(word.lower() == word.lower()[::-1])\n```\n"
)


class CodingLLM(FakeLLM):
    def __init__(self, reference: str = RIGHT, suitable: bool = True) -> None:
        super().__init__([])
        self.reference = reference
        self.suitable = suitable

    async def stream(self, *, system, messages, options=None, **kw):
        if system == coding_writer.HINT_SYSTEM:
            body: dict = {"hint": "Think about upper and lower case."}
        elif not self.suitable:
            body = {"suitable": False}
        else:
            body = {
                "suitable": True,
                "title": "Palindrome",
                "prompt": "Write is_palindrome(s) ignoring case.",
                "function_name": "is_palindrome",
                "starter_code": "def is_palindrome(s):\n    pass\n",
                "reference_solution": self.reference,
                "tests": TESTS,
                "explanation": "Compare the lowercased string with its reverse.",
            }
        self.chunks = [json.dumps(body)]
        async for e in super().stream(system=system, messages=messages):
            yield e


async def lesson_kb(client, db) -> str:
    kb = await make_kb(client)
    await upload(client, kb, "strings.md", LESSON.encode())
    assert await run_worker(db)
    return kb


async def test_create_and_submit(client, db, use_llm) -> None:
    use_llm(CodingLLM())
    kb = await lesson_kb(client, db)
    r = await client.post(f"/knowledge-bases/{kb}/coding", json={}, headers=as_user(ALICE))
    assert r.status_code == 201, r.text
    ex = r.json()["data"]
    assert ex["function_name"] == "is_palindrome" and ex["test_count"] == 4
    assert len(ex["examples"]) == 2 and "reference_solution" not in ex

    me = as_user(ALICE)
    r = await client.post(f"/coding/{ex['id']}/submit", json={"code": CASE_SENSITIVE}, headers=me)
    result = r.json()["data"]
    assert (result["passed"], result["total"], result["solved"]) == (3, 4, False)
    hidden = result["tests"][2]
    assert hidden == {
        **hidden,
        "visible": False,
        "ok": False,
        "call": None,
        "expected": None,
        "got": None,
    }
    assert result["hint"] == "Think about upper and lower case."
    assert result["explanation"] is None  # 没做出来之前不给思路

    result = (
        await client.post(f"/coding/{ex['id']}/submit", json={"code": RIGHT}, headers=me)
    ).json()["data"]
    assert result["solved"] and result["hint"] is None and result["explanation"]
    again = (await client.get(f"/coding/{ex['id']}", headers=me)).json()["data"]
    assert again["attempts"] == 2 and again["solved"] and again["last_code"] == RIGHT
    # 别人看不到、交不了
    assert (await client.get(f"/coding/{ex['id']}", headers=as_user(BOB))).status_code == 404


async def test_a_reference_that_fails_its_own_tests_is_rejected(client, db, use_llm) -> None:
    use_llm(CodingLLM(reference=CASE_SENSITIVE))
    kb = await lesson_kb(client, db)
    r = await client.post(f"/knowledge-bases/{kb}/coding", json={}, headers=as_user(ALICE))
    assert r.status_code == 502
    assert await db["coding_exercises"].count_documents({}) == 0


async def test_non_programming_material_is_refused(client, db, use_llm) -> None:
    use_llm(CodingLLM(suitable=False))
    kb = await lesson_kb(client, db)
    r = await client.post(f"/knowledge-bases/{kb}/coding", json={}, headers=as_user(ALICE))
    assert r.status_code == 409


async def test_deleting_the_kb_deletes_its_exercises(client, db, use_llm) -> None:
    use_llm(CodingLLM())
    kb = await lesson_kb(client, db)
    await client.post(f"/knowledge-bases/{kb}/coding", json={}, headers=as_user(ALICE))
    await client.delete(f"/knowledge-bases/{kb}", headers=as_user(ALICE))
    assert await db["coding_exercises"].count_documents({}) == 0


# ----------------------------------------------------------------------------- 演示模式

DEMO = "github:e2e-user"  # 开发环境里用演示版的用户 (config.learn_demo_users)


async def test_demo_user_gets_the_scripted_exercise_and_hint(client, db) -> None:
    """演示用户: 路由组装依赖时换成演示版出题器. 不调模型, 不扣次数, 提示也是固定的一句."""
    kb = await make_kb(client, user=DEMO)
    await upload(client, kb, "strings.md", LESSON.encode(), user=DEMO)
    assert await run_worker(db)
    me = as_user(DEMO)

    r = await client.post(f"/knowledge-bases/{kb}/coding", json={}, headers=me)
    assert r.status_code == 201, r.text
    ex = r.json()["data"]
    assert ex["title"] == "Palindrome check"
    result = (
        await client.post(f"/coding/{ex['id']}/submit", json={"code": CASE_SENSITIVE}, headers=me)
    ).json()["data"]
    assert result["hint"] == "Demo hint: think about upper and lower case."
    assert await db["llm_usage"].count_documents({}) == 0
    assert await db["quota"].count_documents({}) == 0
