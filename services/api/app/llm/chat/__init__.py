"""对话网关 (问答用的 LLM): base.py 是接口, 其余每个文件是一种协议的实现.

和 embeddings.py (向量), 以后的 rerank 并列, 都是 app/llm/ 这一层 (外部模型) 的一部分.

这里只导出接口. 实现由 app/llm/__init__.py 的 build_gateway 按需 import, 没用到某家时不加载它的 SDK.
"""

from app.llm.chat.base import LLMGateway

__all__ = ["LLMGateway"]
