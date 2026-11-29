# 学习笔记索引

按主题整理的通用知识。本项目具体怎么做、参数怎么定，不写在这里，见 `docs/log/`、`docs/codemap.md` 和 `docs/ideas/`。

## `ai/` 大模型基础

| 文档 | 讲什么 |
|---|---|
| [`ai-basics.md`](./ai/ai-basics.md) | 从机器学习到大语言模型：做 LLM 应用需要的 AI 基础 |
| [`llm.md`](./ai/llm.md) | 大模型速记：原理（分词、注意力、KV Cache）、提示词、接口与调用 |
| [`prompt.md`](./ai/prompt.md) | Prompt 工程：怎么让模型稳定地照你说的做 |
| [`context-engineering.md`](./ai/context-engineering.md) | 上下文工程：每次调用模型时，上下文里放什么 |
| [`prompt-caching.md`](./ai/prompt-caching.md) | 提示词缓存：不变的放前面，让服务商记住每次都一样的开头（便宜、首字更快） |

## `rag/` 检索增强生成

| 文档 | 讲什么 |
|---|---|
| [`rag.md`](./rag/rag.md) | RAG 全流程：切分、嵌入、检索、拼 prompt、引用 |
| [`eval.md`](./rag/eval.md) | 检索与 RAG 的评测：指标、理论、常见的坑 |
| [`graphrag.md`](./rag/graphrag.md) | GraphRAG：把资料变成知识图谱，再用它回答 |

## `agent/` 智能体与编排

| 文档 | 讲什么 |
|---|---|
| [`agent-basics.md`](./agent/agent-basics.md) | **入口篇**：智能体是什么、和工作流的区别、由哪几部分组成、工具怎么设计、怎么管住、怎么评测；先读这篇 |
| [`langgraph-agent.md`](./agent/langgraph-agent.md) | LangGraph：编排多步的模型调用（工具调用、ReAct、存档器） |
| [`langgraph-runtime.md`](./agent/langgraph-runtime.md) | LangGraph 进阶：把执行过程推给页面（流式模式）、节点重试、节点缓存和键的粒度、图外的后台工作和单写者、存档时机、时间旅行、`Send` 并行分支、上下文压缩 |
| [`memory.md`](./agent/memory.md) | 记忆：让 AI 应用跨会话地「记住」用户 |
| [`background-agents.md`](./agent/background-agents.md) | 后台 Agent：不等用户来，自己定时干活 |
| [`mcp.md`](./agent/mcp.md) | MCP：让外部的 AI 工具调用你的服务 |
| [`sandbox.md`](./agent/sandbox.md) | 沙箱：安全地运行不可信的代码 |
| [`observability.md`](./agent/observability.md) | 可观测：看清 AI 每一次具体做了什么 |
| `sources/` | 转载的原文，只在本地（被 `.gitignore` 忽略） |

## `backend/` 后端

| 文档 | 讲什么 |
|---|---|
| [`backend.md`](./backend/backend.md) | 后端请求链路：NestJS 和 FastAPI 对照 |
| [`python.md`](./backend/python.md) | Python 类型注解：TypedDict、dataclass、Pydantic、Annotated |
| [`asyncio.md`](./backend/asyncio.md) | Python asyncio：协程、Task 和事件循环 |
| [`base.md`](./backend/base.md) | ASGI 事件循环；字节、编码解码、blob |
| [`sse.md`](./backend/sse.md) | SSE：服务端推送和流式输出 |
| [`caching-and-redis.md`](./backend/caching-and-redis.md) | 缓存和 Redis：缓存什么、键怎么定、用版本号作废、什么时候值得上 Redis |
| [`backpressure-locks-semaphores.md`](./backend/backpressure-locks-semaphores.md) | 背压、信号量、分布式锁：并发多了以后怎么不被拖垮；子进程隔离、拆接口和后台进程 |
| [`load-testing.md`](./backend/load-testing.md) | 压测：把贵的依赖换成假的、一波波加压、看拐点、算实例数 |
| [`errors.md`](./backend/errors.md) | 插曲：统一错误码 |
| [`auth.md`](./backend/auth.md) | 插曲：接入 GitHub / Google 登录 |
| [`backend-map.md`](./backend/backend-map.md) | 本项目后端与 LLM 层梳理（面试版） |

## `frontend/` 前端

| 文档 | 讲什么 |
|---|---|
| [`nextjs.md`](./frontend/nextjs.md) | Next.js 15 App Router：从渲染模型到缓存 |
| [`next.md`](./frontend/next.md) | Route Handler 速记 |

## `mobile/` 手机 App

| 文档 | 讲什么 |
|---|---|
| [`app-release.md`](./mobile/app-release.md) | 做一个 iPhone App 要走的流程：账号、签名、打包、安装 |

## `learn/` 学习方法

| 文档 | 讲什么 |
|---|---|
| [`spaced-repetition.md`](./learn/spaced-repetition.md) | 间隔重复：在快要忘记的时候复习（FSRS） |
