# RAG 评测报告

- 语料：8 篇文档，152 个子块；问题：49 个（原题 33，难题 16；有答案 41，没答案 8）
- 配置：embedding `gemini-embedding-001`，切分 2000/400，检索 vector · 阈值按子块 · 标识符放行，top_k=8，阈值 0.6，上下文预算 8000 token
- 用时 278s

## 总览

- **原题**（33 题）：R@1 74%，R@3 96%，R@5 96%，MRR 0.840，答案进上下文 96%，该不该答判断对 97%
- **难题**（16 题）：R@1 71%，R@3 93%，R@5 93%，MRR 0.810，答案进上下文 93%，该不该答判断对 88%
- **全部**（49 题）：R@1 73%，R@3 95%，R@5 95%，MRR 0.829，答案进上下文 95%，该不该答判断对 94%

## 检索：答案排在第 3 名以后，或者没进上下文的题

- `sse-abort-en`（原题，How does clicking stop cancel generation all the way to the model provider?）：答案排第 —（没找到），没进上下文；向量最高分 0.696，答案所在子块的向量分 0.571
- `hard-kw-effort`（难题，effort 参数在平台 key 上设成什么，为什么？）：答案排第 —（没找到），没进上下文；向量最高分 0.635，答案所在子块的向量分 0.588

## 拒答：阈值定在哪（看每题的向量最高分）

- 有答案的问题，最高分：0.574 – 0.833
- 没答案的问题，最高分：0.462 – 0.672
- 阈值 0.50：判断准确率 86%
- 阈值 0.52：判断准确率 86%
- 阈值 0.54：判断准确率 86%
- 阈值 0.56：判断准确率 86%
- 阈值 0.58：判断准确率 90%
- 阈值 0.60：判断准确率 92%（现在）
- 阈值 0.62：判断准确率 94%（最好）
- 阈值 0.64：判断准确率 90%
- 阈值 0.66：判断准确率 86%
- 阈值 0.68：判断准确率 80%
- 阈值 0.70：判断准确率 65%
- 阈值 0.72：判断准确率 55%

## 上下文：答案进没进送给模型的段落（全部有答案的题）

- top_k=5：预算 3000 → 73%，预算 5000 → 88%，预算 8000 → 95%，预算 12000 → 95%
- top_k=8：预算 3000 → 73%，预算 5000 → 88%，预算 8000 → 95%，预算 12000 → 95%
- top_k=12：预算 3000 → 73%，预算 5000 → 88%，预算 8000 → 95%，预算 12000 → 95%

## 回答：模型用了没有（现在的设置，真实调用一遍）

- 引用率（有答案的问题里，回答标了 [n] 的比例）：100%
- 引用准确率（标的段落里真有答案的比例）：90%
- 拒答率（没答案的问题里，回答明确说没找到的比例）：100%

- `arch-two-levels`：引用正确 ✓
- `arch-child-size`：引用正确 ✓
- `rag-top-k`：引用正确 ✓
- `rag-threshold`：引用正确 ✓
- `rag-budget-lesson`：引用正确 ✓
- `rag-cosine-en`：引用正确 ✓
- `sse-get-only`：引用正确 ✓
- `sse-reconnect`：引用正确 ✓
- `sse-abort-en`：有引用但没指到答案 ✗
- `err-4090102`：引用正确 ✓
- `err-format`：引用正确 ✓
- `err-unique`：引用正确 ✓
- `auth-no-merge`：引用正确 ✓
- `auth-jwt-cost`：引用正确 ✓
- `auth-open-redirect`：引用正确 ✓
- `auth-session-id-en`：引用正确 ✓
- `auth-user-id`：引用正确 ✓
- `prompt-injection`：引用正确 ✓
- `prompt-cache-order`：引用正确 ✓
- `prompt-shouting`：引用正确 ✓
- `jobs-exactly-once`：引用正确 ✓
- `jobs-claim-race`：引用正确 ✓
- `jobs-lease`：引用正确 ✓
- `split-emoji`：引用正确 ✓
- `split-tokens`：引用正确 ✓
- `split-no-overlap`：引用正确 ✓
- `split-hard-delete`：引用正确 ✓
- `none-k8s`：拒答 ✓
- `none-kafka`：拒答 ✓
- `none-mongolia-en`：拒答 ✓
- `none-rn`：拒答 ✓
- `none-postgres`：拒答 ✓
- `none-css-grid`：拒答 ✓
- `hard-kw-xaccel`（难题）：引用正确 ✓
- `hard-kw-last-event-id`（难题）：引用正确 ✓
- `hard-kw-5030301`（难题）：引用正确 ✓
- `hard-kw-setoninsert`（难题）：引用正确 ✓
- `hard-kw-max-attempts`（难题）：引用正确 ✓
- `hard-kw-auth-secret`（难题）：有引用但没指到答案 ✗
- `hard-kw-effort`（难题）：有引用但没指到答案 ✗
- `hard-en-lease`（难题）：引用正确 ✓
- `hard-en-error-digits`（难题）：引用正确 ✓
- `hard-en-emoji`（难题）：引用正确 ✓
- `hard-en-no-transform`（难题）：引用正确 ✓
- `hard-en-heartbeat`（难题）：有引用但没指到答案 ✗
- `hard-para-upsert`（难题）：引用正确 ✓
- `hard-para-byok`（难题）：引用正确 ✓
- `hard-none-4290301`（难题）：拒答 ✓
- `hard-none-redis-lock-en`（难题）：拒答 ✓
