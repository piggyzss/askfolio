"""模型单价: 每 100 万 token 多少美元 (输入, 输出). 只用来估算成本 (scripts/llm_costs.py), 不参与扣费.

价格会变, 换模型或调价时手动更新, 写上来源和日期. 表里没有的模型, 统计时只显示 token, 不估钱.
第三个数是「从提示词缓存读的输入」的单价: 不知道就写 None, 这部分按普通输入价算 (宁可估高).
写缓存的加价 (Anthropic 约 1.25 倍) 不单独算: 量小, 而且网关没有把它和普通输入分开记.
"""

# 模型 id → (输入, 输出, 缓存读的输入), 美元 / 100 万 token
PRICES: dict[str, tuple[float, float, float | None]] = {
    # 2026-11-19 查的第三方汇总 (getmaxim.ai / eesel.ai 等), 还没对照 Google 官方价目表 (ai.google.dev/pricing)
    "gemini-3.5-flash-lite": (0.30, 2.50, None),
    # 2026-11-29 Anthropic 官方: 缓存读 $0.10 (0.05 倍)
    "claude-sonnet-5-5": (2.00, 10.00, 0.10),
}


def cost_usd(
    model: str, input_tokens: int, output_tokens: int, cached_input_tokens: int = 0
) -> float | None:
    price = PRICES.get(model)
    if price is None:
        return None
    full_in, out, cached_in = price
    cached = min(cached_input_tokens, input_tokens) if cached_in is not None else 0
    return ((input_tokens - cached) * full_in + cached * (cached_in or 0) + output_tokens * out) / 1_000_000
