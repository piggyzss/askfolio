"""模型单价: 每 100 万 token 多少美元 (输入, 输出). 只用来估算成本 (scripts/llm_costs.py), 不参与扣费.

价格会变, 而且各家常有缓存价、批量价, 这里只记标准价. 换模型或调价时手动更新, 写上来源和日期.
表里没有的模型, 统计时只显示 token, 不估钱.
"""

# 模型 id → (输入, 输出), 美元 / 100 万 token
PRICES: dict[str, tuple[float, float]] = {
    # 2026-11-19 查的第三方汇总 (getmaxim.ai / eesel.ai 等), 还没对照 Google 官方价目表 (ai.google.dev/pricing)
    "gemini-3.5-flash-lite": (0.30, 2.50),
}


def cost_usd(model: str, input_tokens: int, output_tokens: int) -> float | None:
    price = PRICES.get(model)
    if price is None:
        return None
    return (input_tokens * price[0] + output_tokens * price[1]) / 1_000_000
