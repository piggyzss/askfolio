"""提示词缓存 (app/llm/chat/anthropic.py 开头): 系统提示词带缓存标记; 各家报的用量统一成「输入总数 + 其中命中缓存的」."""

from types import SimpleNamespace

from app.llm.chat.anthropic import AnthropicGateway
from app.llm.chat.openai import _cached
from app.llm.pricing import cost_usd
from app.llm.types import ChatMessage, ToolResult, ToolResults


async def test_claude_marks_the_system_prompt_for_caching_and_counts_cache_reads():
    gateway = AnthropicGateway(
        api_key="test", model="claude-sonnet-5-5", max_tokens=100, timeout_seconds=5, tuned=False
    )
    sent: dict = {}

    async def create(**kwargs):
        sent.update(kwargs)
        return SimpleNamespace(
            content=[],
            model="claude-sonnet-5-5",
            stop_reason="end_turn",
            # Anthropic 的 input_tokens 只算没命中缓存的部分
            usage=SimpleNamespace(
                input_tokens=100,
                output_tokens=5,
                cache_read_input_tokens=900,
                cache_creation_input_tokens=0,
            ),
        )

    gateway._client.beta.messages.create = create  # type: ignore[method-assign]
    turn = await gateway.tool_turn(system="RULES", messages=[], tools=[], max_tokens=50)

    # 标记在系统提示词末尾: 系统提示词 (和排在它前面的工具定义) 是每次一样的前缀
    assert sent["system"] == [
        {"type": "text", "text": "RULES", "cache_control": {"type": "ephemeral"}}
    ]
    # 换算成和 OpenAI 一样的口径: 输入总数 1000, 其中 900 读自缓存
    assert (turn.completion.input_tokens, turn.completion.cached_input_tokens) == (1000, 900)


def test_openai_compatible_cache_reads_come_from_prompt_token_details():
    usage = SimpleNamespace(
        prompt_tokens=2000, prompt_tokens_details=SimpleNamespace(cached_tokens=1536)
    )
    assert _cached(usage) == 1536
    assert _cached(SimpleNamespace(prompt_tokens=10)) == 0  # 服务商不报这个字段
    assert _cached(None) == 0


def test_cost_counts_cached_input_at_the_cache_price():
    full = cost_usd("claude-sonnet-5-5", 1_000_000, 0)
    cached = cost_usd("claude-sonnet-5-5", 1_000_000, 0, cached_input_tokens=900_000)
    assert full == 2.0
    assert cached is not None and abs(cached - (0.1 * 2.0 + 0.9 * 0.10)) < 1e-9
    # 不知道缓存价的模型: 缓存的部分也按普通输入价算 (宁可估高)
    assert cost_usd("gemini-3.5-flash-lite", 1_000_000, 0, 900_000) == cost_usd(
        "gemini-3.5-flash-lite", 1_000_000, 0
    )


async def test_agent_history_is_marked_so_the_next_step_reads_it_from_cache():
    gateway = AnthropicGateway(
        api_key="test", model="claude-sonnet-5-5", max_tokens=100, timeout_seconds=5, tuned=False
    )
    sent: dict = {}

    async def create(**kwargs):
        sent.update(kwargs)
        usage = SimpleNamespace(input_tokens=1, output_tokens=1)
        return SimpleNamespace(content=[], model="m", stop_reason="end_turn", usage=usage)

    gateway._client.beta.messages.create = create  # type: ignore[method-assign]
    results = ToolResults((ToolResult("t1", "found A"), ToolResult("t2", "found B")))
    await gateway.tool_turn(
        system="RULES", messages=[ChatMessage("user", "Q"), results], tools=[], max_tokens=50
    )

    first, last = sent["messages"]
    assert first == {"role": "user", "content": "Q"}  # 前面的不动
    # 最后一条 (这一步新加的工具结果) 的最后一块带标记: 下一步时, 到这里为止的整段历史读缓存
    assert "cache_control" not in last["content"][0]
    assert last["content"][1]["cache_control"] == {"type": "ephemeral"}
