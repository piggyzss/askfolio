# Day 10 · LangGraph 第一步：线性图 + 一轮里的循环

> 先读 [`docs/ideas/agent/learn-graph.md`](../ideas/agent/learn-graph.md)（学习链路的 LangGraph 主流程），概念见 [`docs/learning/agent/langgraph-agent.md`](../learning/agent/langgraph-agent.md)。
> 日期：2026-11-17 ｜ 新功能 ｜ LangGraph 逐步实现的第 1 步（共 5 步，到 Day 14 接上界面）
> 开发内容：学习一轮的图（State、5 个节点、普通边和条件边、编译、调用），取原文和出题写成接口、测试里用假的实现，一整轮能跑通
> 学习重点：LangGraph 的 State 和 reducer、节点只返回要更新的字段、条件边做循环；工作流和 Agent 的区别

---

## 第一部分 · 今天之前和之后

```
链路 A · 写入   建库 ✅ → 上传 ✅ → 解析 ✅ → 切分 ✅ → 嵌入 ✅ → 存储 ✅
链路 B · 读取   提问 ✅ → 检索 ✅ → 重排 ✅ → 组装上下文 ✅ → LLM 生成 ✅ → 流式返回 ✅
横切            学习链路：界面（假数据）✅ → 【🟡LangGraph 线性图】 → 等作答 + 存档 ❌ → 追问 + 题型 ❌ → 切节 ❌ → 接界面 ❌
```

两条 RAG 链路没有变。今天在后端搭了学习链路的图，先不接模型、不接数据库，用假的出题跑通一整轮。

---

## 第二部分 · 开始前定下的四件事

（详细理由见 `learn-graph.md` 第七节）

1. **一次出一批题，一批 10 道**：开一轮时一次模型调用出完整轮的题（题目、答案、讲解、出处），后面每道题都是直接取。代价是第一题要等这一次出完。（2026-11-29 改：整轮的出题计划仍然开局定好，但先写前两道就开始，其余的在后台写，见 `learn-loop.md` 3.2。）
2. **题型在出题前定好，一轮里不能换**：所以前端去掉了一轮里的「Change」，首页的题型设置从下一轮生效。
3. **额度按「轮」算**，学习单独一份每日额度（N 待定），开一轮时扣。
4. **存档器**（Day 11 接）：FastAPI 和模型网关都是异步的（后来查明官方存档器的异步方法是在线程池里跑同步驱动，见 `day11.md` 第五部分）。软状态不直接写，只存作答记录，读的时候再算。

---

## 第三部分 · 今天搭的图

```
START → prepare_round → make_question → grade → record ─┬─ 还有下一题 → make_question
                                                       └─ 做完了 → summarize → END
```

LangGraph 画出来的样子（`get_graph().draw_mermaid()`，虚线是条件边）：

```mermaid
graph TD;
  __start__ --> prepare_round --> make_question --> grade --> record;
  record -.-> make_question;
  record -.-> summarize;
  summarize --> __end__;
```

| 节点 | 做什么 | 今天的实现 |
|---|---|---|
| `prepare_round` | 取原文 → 定每道题的题型 → 一次出 10 道题 | 原文和出题都通过接口拿，测试里是假的 |
| `make_question` | 从出好的题里取第 `index` 道 | 纯函数 |
| `grade` | 批改这一道 | 只有快速检查（比对选项下标，不调模型）；作答暂时从输入里取 |
| `record` | 记一条作答记录，题号 +1 | 纯函数；`results` 只返回新的一条，由 reducer 追加 |
| `summarize` | 这一轮的收获：答对的收获句、答错的整道题（带讲解和原文出处） | 模板，不调模型 |

代码在 `services/api/app/modules/learn/graph/`：`state.py`（状态）、`ports.py`（取原文、出题的接口）、`nodes.py`（节点）、`graph.py`（搭图）。测试 `tests/test_learn_graph.py`，7 个用例。

---

## 第四部分 · 学到的

### 1. State：一个带类型的字典，加上 reducer

`RoundState` 是一个 `TypedDict`。节点函数收到整个状态，**只返回要改的字段**，LangGraph 把它合并进去：

- 没写 reducer 的字段（`index`、`current`、`verdict`…）：返回什么就覆盖成什么；
- `results: Annotated[list[Result], operator.add]`：返回的列表**追加**到后面。所以 `record` 只返回 `{"results": [这一题的记录]}`，跑完 10 圈正好 10 条。

一个容易错的地方：带 reducer 的字段在调用时要给初始值（`results: []`），追加才有地方追加。

### 2. 循环就是一条指回去的条件边

`add_conditional_edges("record", after_record, ["make_question", "summarize"])`：判断函数看 `index` 有没有到 10，返回下一个节点的名字。指回 `make_question` 就形成了「每道题一圈」的循环，不用自己写 `for`。

### 3. 工作流 vs Agent

参考文章的 Agent，循环由**模型**驱动（模型说要用工具才去 `action`）；我们的循环由**代码**驱动（看题号）。用的是同一套积木，但我们的路线是写死的、可测试的。这也是一开始就定的原则：LangGraph 只做编排，模型只负责节点里的事。

### 4. 依赖做成接口，图才好测

`prepare_round` 要「取原文」和「出题」，这两件事以后要查数据库、调模型。今天把它们写成 `Protocol`（`PassageSource`、`QuestionWriter`），搭图时用 `functools.partial` 把具体实现装进节点。测试里换成假的，整张图在 2 秒内跑完，不需要模型 key。

### 5. 没做的（按计划）

- 作答是写死在输入里的（`scripted_answers`）：Day 11 换成 `interrupt`，真的停下来等用户作答。
- 没有存档器：Day 11 接 MongoDB，一轮可以中途离开、回来接着做。
- 只有快速检查：Day 12 加「用自己的话讲」（模型批改、追问一次）和闪卡。

---

## 第五部分 · 顺带：hook 拦住了我

写代码时，hooks（Day 9 加的自动检查）起了三次作用：

- 改完文件当场报出 import 顺序和行太长，当场修掉；
- 我想对新建的 `app/modules/learn/graph/` 目录跑 `ruff format`，被拦下（规则是「不对整个目录格式化」，哪怕这个目录全是新文件，规则照样执行）；
- 拦截脚本自己有一个误判：把 `>/dev/null` 当成了要格式化的目录。修好并补了测试（现在 15 条）。还有一个已知的限制：命令里用变量（`ruff format $FILES`）时，脚本看不到变量展开后是什么，会保守地拦下，写明文件名就行。
