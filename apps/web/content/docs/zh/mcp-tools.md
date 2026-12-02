---
title: 工具清单
description: 助手能调用的七个只读工具，以及每个返回什么。
nav: 工具
group: mcp
order: 3
feature: mcp
---

助手连上以后会看到这些工具和它们的说明，自己决定调哪一个。你不用亲自调用它们；了解它们，能帮你写出引导助手的提问。

除了第一个，每个工具都要带 `kb_id`：知识库的 id，助手从 `list_knowledge_bases` 拿到。

## 找到知识库

| 工具 | 参数 | 返回 |
|---|---|---|
| `list_knowledge_bases` | 无 | 你的知识库：id、名字、简介、文档数 |

## 检索和阅读文档

| 工具 | 参数 | 返回 |
|---|---|---|
| `search` | `kb_id`、`query`，可选 `doc_ids` | 和问题最相关的几段原文，每段带文件名和章节。`doc_ids` 把检索限定在某几篇文档里 |
| `list_documents` | `kb_id` | 已经处理好、可以检索的文档，格式是 `id: 文件名` |
| `get_outline` | `kb_id`、`doc_id` | 一篇文档的章节标题，每节带一个章节 id |
| `read_section` | `kb_id`、`doc_id`、`section_id` | 某一节的全文 |

`search` 适合回答具体问题。要看完整的流程、长列表或表格，让助手先打开目录、再读完整的那一节，效果更好。

## 知识点图谱

| 工具 | 参数 | 返回 |
|---|---|---|
| `list_topics` | `kb_id` | 这个知识库的图谱里有哪些主题 |
| `concept_relations` | `kb_id`、`name` | 一个概念的说明和它与其他概念的关系，每条关系注明出自哪一节（可以用 `read_section` 读） |

知识库生成过图谱，这两个工具才有内容。没有图谱时，它们会说明情况，助手会改用 `search`。

## 返回结果长什么样

结果是纯文字：先一句概况，然后是每段原文，前面标明出处：

```text
[1] refund-policy.pdf · 3.2 Refund states (doc 6650f0c2…)
A refund moves through four states: requested, approved, …
```

助手用错了工具（比如给了一个不在这个知识库里的文档 id），会收到一条错误，告诉它应该先调哪个工具，它通常会自己改过来。
