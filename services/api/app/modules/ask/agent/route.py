"""先判断难度: 简单问题走原来的快路 (检索一次就回答), 复杂的交给智能体自己查.

设计稿 (docs/ideas/agent/agentic-rag.md 第一节 ③) 是「模型判断 + 检索结果兜底」, 模型判断放在改写问题的
那次调用里顺便做. 现在问答还是单轮的 (没有「前几轮对话」要改写), 单为分类多调一次模型, 每个简单问题都要
多等一两秒, 不划算. 所以第一版只用规则 + 检索结果, 都不调模型:

  看问题      对比、汇总、问流程 / 步骤、列出所有、各自……这类说法 → 复杂
  看检索结果  一段都没找到 (可能是换个说法就能找到) → 复杂;
              找到的段落分散在 3 份及以上文档里 (要跨文档拼答案) → 复杂

以后做多轮对话时, 改写问题那次调用顺带输出一个分类, 再和这里的规则合起来用.
"""

import re
from collections.abc import Sequence
from typing import Literal

Route = Literal["quick", "agent"]

# 问题里出现这些说法: 通常要查不止一处、要拼起来回答
_COMPLEX = re.compile(
    r"(比较|对比|区别|差异|异同|有什么不同|哪个更|流程|步骤|过程|经过哪些|有哪些|哪几|所有|全部|分别|各自|"
    r"各个|每个|汇总|总结|概括|梳理|列出|"
    r"\bcompare\b|\bcomparison\b|\bdifferen|\bversus\b|\bvs\.?\s|\bsteps?\b|\bprocess\b|\bworkflow\b|"
    r"\blifecycle\b|\bwhich (?:ones|of)\b|\ball (?:the )?\w+|\beach\b|\blist\b|\bsummar|\boverview\b)",
    re.IGNORECASE,
)

# 检索结果分散在这么多份文档里时, 交给智能体去拼
_SPREAD_DOCS = 3


def route(question: str, doc_ids: Sequence[str]) -> Route:
    """doc_ids: 先检索一次拿到的段落各自来自哪份文档 (一段一个, 可以重复)."""
    if _COMPLEX.search(question):
        return "agent"
    if not doc_ids:
        return "agent"
    if len(set(doc_ids)) >= _SPREAD_DOCS:
        return "agent"
    return "quick"
