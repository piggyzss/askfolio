"""离线答案生成复用线上 Prompt 的测试。"""

from typing import cast

from app.llm import LLMGateway
from app.modules.documents.schemas import AnswerSource
from app.modules.documents.services.retrieval import Context
from eval.answering import generate_answer
from tests.conftest import FakeLLM


async def test_generate_answer_uses_shared_prompt_and_returns_streamed_text() -> None:
    gateway = cast(LLMGateway, FakeLLM(["The lease expires after 60 seconds ", "[1]."]))
    context = Context(
        sources=[
            AnswerSource(
                n=1,
                doc_id="doc-1",
                filename="jobs.md",
                char_start=0,
                char_end=120,
            )
        ],
        texts=["A worker lease expires after 60 seconds."],
    )

    answer = await generate_answer(context, "When does the worker lease expire?", gateway)

    assert answer == "The lease expires after 60 seconds [1]."
    assert len(gateway.calls) == 1  # type: ignore[attr-defined]
    system, messages = gateway.calls[0]  # type: ignore[attr-defined]
    assert "Base your answer only on the passages" in system
    assert "[1] jobs.md" in messages[0].content
    assert "When does the worker lease expire?" in messages[0].content
