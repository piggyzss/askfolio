"""编程题: 出题 → 用户写代码 → 在沙箱里跑测试 → 判分 (+ 没全过时给一句提示).

    出题  挑一节编程资料 (有代码的优先) → 模型写题目、函数签名、参考答案、6 条测试
          → **参考答案先在沙箱里跑一遍, 全过才算合格的题** (防止模型写错测试); 不合格再出一次
    交卷  用户的代码 + 测试 + 判题脚本 → 沙箱 (不联网、有时限) → 逐条对错
          前 EXAMPLES 条测试给用户看 (输入、期望、实际); 其余只说过没过 (防止对着测试写死答案)
          没全过: 模型写一句提示 (不给答案), 不扣次数

花钱: 出一道题扣一次「学习」的免费次数 (和开一轮练习一样); 跑代码在沙箱里 (线上 E2B 按用量计费).
"""

import random
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

from app.core import tracing
from app.core.db import Database
from app.core.errors import CodingExerciseNotFoundError, LearnGenerationError, NothingToLearnError
from app.llm import LLMGateway
from app.llm.structured import UsageHook
from app.modules.documents import api as documents
from app.modules.documents.schemas import SectionText
from app.modules.knowledge_bases.api import require_learnable
from app.modules.learn.coding import harness
from app.modules.learn.coding import repository as repo
from app.modules.learn.coding.schemas import (
    CodingExample,
    CodingExercise,
    CodingResult,
    CodingTestResult,
)
from app.modules.learn.coding.writer import (
    CodingWriter,
    Exercise,
    LLMCodingWriter,
)
from app.modules.learn.services.models import LearnModels
from app.modules.settings import api as llm_access
from app.sandbox import CodeRunner

EXAMPLES = 2
SECTION_MAX_CHARS = 5000


@dataclass(frozen=True, kw_only=True)
class CodingDeps(LearnModels):
    """编程题要用到的外部东西. platform / factory / demo 和选 key 的方法来自 LearnModels.
    writer: (网关, 记用量) → 出题器; 演示用户拿到演示版 (路由里决定), 服务里不再判断."""

    runner: CodeRunner
    writer: Callable[[LLMGateway, UsageHook], CodingWriter] = LLMCodingWriter


async def _pick_section(db: Database, kb_id: str, section_id: str | None) -> SectionText:
    """挑一节: 指定了就用它; 否则在有代码的节里随机挑 (没有就在全部里挑)."""
    rows = await documents.ready_sections(db, kb_id)
    if section_id:
        rows = [r for r in rows if r.section_id == section_id]
    if not rows:
        raise NothingToLearnError("no ready sections to write a coding exercise from")
    candidates = await documents.read_section_texts(db, rows, SECTION_MAX_CHARS)
    with_code = [c for c in candidates if _has_code(c.text)]
    return random.choice(with_code or candidates)


def _has_code(text: str) -> bool:
    return "```" in text or "def " in text or "function " in text


async def run_tests(
    runner: CodeRunner, code: str, tests: list[dict[str, str]]
) -> tuple[list[dict[str, Any]], bool]:
    """在沙箱里跑 code 的全部测试. 返回 (每条的结果, 是否超时). 没拿到结果 (超时、崩溃) → 全部算没过."""
    files, command, nonce = harness.files(code, tests)
    result = await runner.run(files, command, harness.TIMEOUT)
    parsed = harness.parse(result.stdout, nonce, len(tests))
    if parsed is None:
        reason = (
            "Timed out"
            if result.timed_out
            else (result.stderr.strip().splitlines() or ["Crashed"])[-1][:300]
        )
        return [{"ok": False, "error": reason} for _ in tests], result.timed_out
    return parsed, False


@tracing.traced("coding.create")
async def create(
    db: Database, deps: CodingDeps, owner_id: str, kb_id: str, section_id: str | None
) -> CodingExercise:
    await require_learnable(db, owner_id, kb_id)
    section = await _pick_section(db, kb_id, section_id)
    lease = await deps.new_lease(db, owner_id, datetime.now(UTC))
    usage = llm_access.UsageRecorder.for_lease(db, owner_id, kb_id, lease)
    writer = deps.writer(lease.gateway, usage)

    exercise: Exercise | None = None
    try:
        for _ in range(2):  # 参考答案没通过自己的测试: 再出一次
            candidate = await writer.write(section.title, section.text)
            results, _ = await run_tests(deps.runner, candidate.reference_solution, candidate.tests)
            if all(r["ok"] for r in results):
                exercise = candidate
                break
    except BaseException:
        if usage.calls == 0:
            await llm_access.refund(db, lease)
        raise
    if exercise is None:
        raise LearnGenerationError("the model's reference solution failed its own tests")

    now = datetime.now(UTC)
    doc = {
        "_id": f"cod_{uuid4().hex[:16]}",
        "owner_id": owner_id,
        "kb_id": kb_id,
        "section_id": section.section_id,
        "section_title": section.title,
        "title": exercise.title,
        "prompt": exercise.prompt,
        "function_name": exercise.function_name,
        "starter_code": exercise.starter_code,
        "reference_solution": exercise.reference_solution,
        "tests": exercise.tests,
        "explanation": exercise.explanation,
        "llm_source": lease.source,  # 演示模式是 "platform"
        "attempts": 0,
        "solved": False,
        "last_code": None,
        "created_at": now,
    }
    await repo.insert(db, doc)
    return view(doc)


async def get(db: Database, owner_id: str, exercise_id: str) -> CodingExercise:
    doc = await repo.get_owned(db, owner_id, exercise_id)
    if doc is None:
        raise CodingExerciseNotFoundError("coding exercise not found")
    return view(doc)


@tracing.traced("coding.submit")
async def submit(
    db: Database, deps: CodingDeps, owner_id: str, exercise_id: str, code: str
) -> CodingResult:
    doc = await repo.get_owned(db, owner_id, exercise_id)
    if doc is None:
        raise CodingExerciseNotFoundError("coding exercise not found")
    results, timed_out = await run_tests(deps.runner, code, doc["tests"])
    tests = [
        CodingTestResult(
            index=i,
            visible=i < EXAMPLES,
            ok=bool(r.get("ok")),
            call=t["call"] if i < EXAMPLES else None,
            expected=t["expected"] if i < EXAMPLES else None,
            got=str(r["got"]) if i < EXAMPLES and r.get("got") is not None else None,
            # 错误信息 (异常类型和说明) 对隐藏的测试也给: 只说「抛了什么异常」, 不泄露输入
            error=str(r["error"]) if r.get("error") else None,
        )
        for i, (t, r) in enumerate(zip(doc["tests"], results, strict=True))
    ]
    passed = sum(t.ok for t in tests)
    solved = passed == len(tests)
    hint = None
    if not solved and code.strip():
        hint = await _hint(db, deps, owner_id, doc, code, tests)
    await repo.record_attempt(db, exercise_id, code, solved)
    return CodingResult(
        passed=passed,
        total=len(tests),
        tests=tests,
        solved=solved or doc["solved"],
        timed_out=timed_out,
        hint=hint,
        explanation=doc["explanation"] if solved else None,
    )


async def _hint(
    db: Database,
    deps: CodingDeps,
    owner_id: str,
    doc: dict[str, Any],
    code: str,
    tests: list[CodingTestResult],
) -> str | None:
    """没全过: 写一句提示 (用出题时选定的那一方的 key, 不再扣次数). 用不了模型就不给."""
    failures = [
        f"{doc['tests'][t.index]['call']} expected {doc['tests'][t.index]['expected']}"
        + (f", got {t.got}" if t.got else "")
        + (f", error {t.error}" if t.error else "")
        for t in tests
        if not t.ok
    ]
    try:
        lease = await deps.lease_again(db, owner_id, doc["llm_source"])
    except Exception:
        return None
    usage = llm_access.UsageRecorder.for_lease(db, owner_id, doc["kb_id"], lease)
    return await deps.writer(lease.gateway, usage).hint(doc["prompt"], code, failures)


def view(doc: dict[str, Any]) -> CodingExercise:
    """给前端的题: 不带参考答案; 测试只给前 EXAMPLES 条当例子."""
    return CodingExercise(
        id=doc["_id"],
        kb_id=doc["kb_id"],
        section_title=doc["section_title"],
        title=doc["title"],
        prompt=doc["prompt"],
        function_name=doc["function_name"],
        starter_code=doc["starter_code"],
        examples=[
            CodingExample(call=t["call"], expected=t["expected"]) for t in doc["tests"][:EXAMPLES]
        ],
        test_count=len(doc["tests"]),
        attempts=doc["attempts"],
        solved=doc["solved"],
        last_code=doc.get("last_code"),
    )
