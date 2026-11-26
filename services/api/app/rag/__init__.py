"""RAG 的几个纯函数角色 (见 docs/architecture.md 第三节).

  parser    文件字节 → 纯文本
  splitter  纯文本 → 父块[], 每个父块里有子块[]
  composer  检索命中 → 带引用编号的上下文段落

这里的代码**不碰数据库, 不调模型**: 输入确定, 输出就确定.
所以它们可以脱离 MongoDB 和 LLM 单独测试, Day 8 换切分策略做对比时也只动这里.
读写数据库在 documents/index/repositories/chunks.py, 编排在 documents/index/services/indexing.py.
"""
