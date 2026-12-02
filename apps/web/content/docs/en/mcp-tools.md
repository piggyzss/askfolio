---
title: Tool reference
description: The seven read-only tools your assistant can call, and what each returns.
nav: Tools
group: mcp
order: 3
feature: mcp
---

Your assistant sees these tools and their descriptions when it connects, and picks which to call. You don't call them yourself; knowing them helps you write prompts that steer it.

Every tool except the first takes a `kb_id`: the id of a library, which your assistant gets from `list_knowledge_bases`.

## Finding a library

| Tool | Arguments | Returns |
|---|---|---|
| `list_knowledge_bases` | none | Your libraries: id, name, description and number of documents |

## Searching and reading documents

| Tool | Arguments | Returns |
|---|---|---|
| `search` | `kb_id`, `query`, optional `doc_ids` | The passages that best match the query, each with its file name and section. `doc_ids` limits the search to some documents |
| `list_documents` | `kb_id` | The documents that are ready to search, as `id: file name` |
| `get_outline` | `kb_id`, `doc_id` | A document's section headings, each with a section id |
| `read_section` | `kb_id`, `doc_id`, `section_id` | The full text of one section |

`search` is for specific questions. For a whole process, a long list or a table, your assistant gets better results by opening the outline and reading the section in full.

## Concept map

| Tool | Arguments | Returns |
|---|---|---|
| `list_topics` | `kb_id` | The topics in the library's concept map |
| `concept_relations` | `kb_id`, `name` | A concept's description and how it relates to others, each relation with the section it came from (readable with `read_section`) |

These only have content once the library has a concept map. Without one, they say so and your assistant falls back to `search`.

## What results look like

Results are plain text: one line of summary, then each passage, labelled with where it came from:

```text
[1] refund-policy.pdf · 3.2 Refund states (doc 6650f0c2…)
A refund moves through four states: requested, approved, …
```

If your assistant calls a tool wrongly, say with a document id that isn't in the library, it gets an error explaining which tool to call first, and usually corrects itself.
