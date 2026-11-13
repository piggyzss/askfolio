# RAG 评测报告

- 语料：8 篇文档，152 个子块；问题：33 个（有答案 27，没答案 6）
- 配置：embedding `gemini-embedding-001`，top_k=8，阈值 0.6，上下文预算 8000 token
- 用时 189s

## 检索：找到了没有

- Recall@1：74%
- Recall@3：96%
- Recall@5：100%
- Recall@8：100%
- MRR：0.847

答案排在第 3 名以后的问题：

- `sse-abort-en`（How does clicking stop cancel generation all the way to the model provider?）：答案排第 5，最高分 0.696

## 拒答：阈值定在哪

- 有答案的问题，最高分：0.628 – 0.833
- 没答案的问题，最高分：0.462 – 0.622
- 阈值 0.50：判断准确率 85%
- 阈值 0.52：判断准确率 85%
- 阈值 0.54：判断准确率 85%
- 阈值 0.56：判断准确率 85%
- 阈值 0.58：判断准确率 94%
- 阈值 0.60：判断准确率 97%（现在）
- 阈值 0.62：判断准确率 97%（最好）
- 阈值 0.64：判断准确率 94%
- 阈值 0.66：判断准确率 91%
- 阈值 0.68：判断准确率 85%
- 阈值 0.70：判断准确率 67%
- 阈值 0.72：判断准确率 64%

## 上下文：答案进没进送给模型的段落（阈值用现在的设置）

- top_k=5：预算 3000 → 74%，预算 5000 → 89%，预算 8000 → 96%，预算 12000 → 96%
- top_k=8：预算 3000 → 74%，预算 5000 → 89%，预算 8000 → 96%，预算 12000 → 96%
- top_k=12：预算 3000 → 74%，预算 5000 → 89%，预算 8000 → 96%，预算 12000 → 96%

用现在的设置，答案没进上下文的问题：

- `sse-abort-en`（How does clicking stop cancel generation all the way to the model provider?）：答案所在子块的分数 0.571

## 回答：模型用了没有（现在的设置，真实调用一遍）

- 引用率（有答案的问题里，回答标了 [n] 的比例）：100%
- 引用准确率（标的段落里真有答案的比例）：96%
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
