"""入库的内容审核 (app/llm/moderation.py): 只拦违法类别; 接口不可用时报错 (不当成没问题放过). 不调真接口."""

from types import SimpleNamespace

import httpx
import openai
import pytest
from app.core.errors import LLMUnavailableError
from app.llm.moderation import PIECE_CHARS, Moderator, pieces


class FakeCategories:
    def __init__(self, flagged: set[str]) -> None:
        self.flagged = flagged

    def model_dump(self, by_alias: bool = False) -> dict[str, bool]:
        names = ["sexual", "sexual/minors", "violence", "violence/graphic", "hate", "self-harm"]
        return {n: n in self.flagged for n in names}


class FakeClient:
    """按输入里的关键词决定标哪些类别."""

    def __init__(
        self, rules: dict[str, set[str]] | None = None, error: Exception | None = None
    ) -> None:
        self.rules = rules or {}
        self.error = error
        self.calls: list[list] = []
        self.moderations = SimpleNamespace(create=self.create)

    async def create(self, model: str, input: list):
        self.calls.append(input)
        if self.error:
            raise self.error
        results = []
        for item in input:
            text = item if isinstance(item, str) else item["image_url"]["url"]
            flagged = (
                set().union(*[cats for word, cats in self.rules.items() if word in text])
                if self.rules
                else set()
            )
            results.append(SimpleNamespace(categories=FakeCategories(flagged)))
        return SimpleNamespace(results=results)


def moderator(client: FakeClient) -> Moderator:
    return Moderator(api_key="test", client=client)  # type: ignore[arg-type]


async def test_only_illegal_category_blocks():
    # 战争、暴力、成人内容: 被接口标出来也不拦 (只拦违法的)
    client = FakeClient({"battle": {"violence", "violence/graphic"}, "adult": {"sexual"}})
    v = await moderator(client).check_texts(["The battle of Stalingrad", "adult health education"])
    assert not v.illegal

    client = FakeClient({"BAD": {"sexual", "sexual/minors"}})
    v = await moderator(client).check_texts(["fine text", "more fine", "BAD content"])
    assert v.illegal and v.category == "sexual/minors" and v.index == 2


async def test_long_text_split_and_batched():
    long = "x" * (PIECE_CHARS * 2 + 10)
    assert [i for i, _ in pieces([long, "", "  ", "y"])] == [0, 0, 0, 3]
    client = FakeClient()
    await moderator(client).check_texts(["a"] * 70)  # 70 段 → 每次最多 32 段, 3 次请求
    assert [len(c) for c in client.calls] == [32, 32, 6]


async def test_images_sent_as_data_urls():
    client = FakeClient({"data:image/jpeg": set()})
    v = await moderator(client).check_images([b"\xff\xd8jpeg1", b"\xff\xd8jpeg2"])
    assert not v.illegal
    assert all(c[0]["type"] == "image_url" for c in client.calls)


async def test_unavailable_is_an_error_not_a_pass():
    request = httpx.Request("POST", "https://api.openai.com/v1/moderations")
    busy = openai.RateLimitError("busy", response=httpx.Response(429, request=request), body=None)
    with pytest.raises(LLMUnavailableError):
        await moderator(FakeClient(error=busy)).check_texts(["anything"])
    with pytest.raises(LLMUnavailableError):
        await moderator(FakeClient(error=openai.APIConnectionError(request=request))).check_texts(
            ["anything"]
        )
