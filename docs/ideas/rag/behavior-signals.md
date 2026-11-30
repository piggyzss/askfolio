# 存好行为信号：上架前先把「攒不回来的数据」存下来

> 状态：🟡 第 1 步（复习记录）2026-11-30 做完，其余是方案（2026-11-29 作者同意做，待作者看过再动手）。层：L5（评测、数据）· 是 [数据飞轮](data-flywheel.md) 的第一步

## 为什么现在做

[数据飞轮](data-flywheel.md) 里定过：训练模型现在不值得做，但**数据攒不回来**：上架后哪天想调复习排期、扩充评测集、改出题，前几个月的记录要是没存，就只能从零开始。

这里的「行为信号」指用户用产品时留下的、**只有 id、数字和选项**的记录：点开了哪个出处、复习时选了「记得」还是「忘了」、把哪道题标成「出得不好」。不存用户写的文字（反馈入口里用户主动写的除外，见 [反馈和后台](../engineering/feedback-and-admin.md)）。

## 现在缺什么（2026-11-29 查过代码）

| 信号 | 以后拿来做什么 | 现在 |
|---|---|---|
| **每一次复习的评分** | 复习排期算法 FSRS 的「优化器」按一个人的复习历史拟合出更适合他的参数（飞轮的第 1 条） | ✅ 2026-11-30 起存了：复习记录 `review_logs`，每评一次分一条（见下面第 1 步）。之前复习卡片（`review_cards`）只存最新状态，更早的历史没有了 |
| 每道题答对没有、有没有追问 | 哪类题、哪节容易错；出题质量 | ✅ 已有：作答记录 `learn_answers` |
| **点开了回答里的哪个出处** | 「问题 → 用户认可的段落」对：检索评测的真实样本，以后微调检索（飞轮第 2、4 条） | ❌ 缺：点开出处只在前端发生，后端不知道 |
| **回答「没帮上忙」** | 找出答得不好的问题，进评测集 | ❌ 缺 |
| **题目「出得不好」/「批改不对」** | 坏题样例库、批改评测的真实样本（飞轮第 3、5 条） | ❌ 缺 |
| 模型调用的步骤、耗时、花费 | 成本和速度 | ✅ 已有：`llm_usage` |

## 方案

```
  web / app                         api                          MongoDB
  ---------                         ---                          -------
  open a source   --+
  "not helpful"   --+--> POST /signals (batched, fire and forget) --> signals
  "bad question"  --+         (ids, numbers, one choice)
                                                                    review_logs
  review a card   ------> POST /review/{id} (exists) -- also logs -->  (one per review)
```

**1. 复习记录 `review_logs`（✅ 2026-11-30 做完）**

复习卡片 `review_cards` 只存一张卡**现在**的状态，每复习一次就覆盖一次；复习记录是另一个集合，每评一次分**追加**一条、从不改：

```
{ owner_id, card_id, kb_id, doc_id,
  rating,        # again / hard / good / easy (忘了 / 有点难 / 记得 / 很简单)
  state_before,  # 这次复习之前的 FSRS 状态 {state, step, stability, difficulty}
  elapsed_days,  # 距上一次复习多少天 (小数); 一张卡的第一条是 null
  reviewed_at }
```

- **什么时候写**：两处，都在 `learn/review/service.py`
  - `add_from_round`：一轮练习里第一次答这道题、生成卡片的那一下，评分按对错算（答错 again、追问后才答对 hard、直接答对 good）。只在卡片**真的插进去**时写：重试同一轮时卡片已经有了（按「人 + 轮次 + 题」唯一），记录也就不会多一条
  - `review`：复习页上评一次分。先存卡片的新状态、再写记录，中途出错最多少一条记录
- **为什么是这个格式**：FSRS 优化器（py-fsrs 的 `Optimizer`）要的输入是一串「哪张卡、什么时候、评了几分」（它的 `ReviewLog`：`card_id` 整数、`rating` 1–4、`review_datetime`、`review_duration`）。换过去时：`card_id` 给每张卡编个整数号，`rating` 按 again=1、hard=2、good=3、easy=4 换，`reviewed_at` 就是 `review_datetime`，`review_duration` 填空（我们没量每张卡看了多久）。`state_before`、`elapsed_days` 是优化器不要的冗余，查问题、做分析时方便
- **多存的 `doc_id`**：为了删文档时能把记录一起删掉
- **删除**：和复习卡片同一条规则。删文档、删知识库时一起删（记录离开卡片没有意义，内容删了也不该留着在上面的学习痕迹）；注销账号时按 `owner_id` 和 `kb_id` 都删一遍（登记在 `auth/repositories/user_data.py`）
- **索引**：`(owner_id, card_id, reviewed_at)`：按人、按卡取历史；另外 `kb_id`、`doc_id` 各一个，给删除用
- 界面没变，隐私政策也不用改：复习的评分本来就在存，只是不再被覆盖

**2. 一个通用的信号接口 `POST /signals`**

- 一次可以带好几条（最多 20 条），前端攒一会儿再发、发失败不重试也不提示用户：丢几条不要紧，**不能拖慢界面**
- 每条：`{ kind, refs, value }`，例如
  - `source_opened`：`refs = { answer_id, citation, chunk_id }`
  - `answer_unhelpful`：`refs = { answer_id }`
  - `question_flagged`：`refs = { round_id, question_id }`，`value` 是一个选项（`wrong_answer` 答案不对 / `unclear` 看不懂 / `not_in_doc` 原文里没有 / `grading_wrong` 批改不对）
- 后端只认登记过的 `kind` 和字段（不收任意 JSON），校验 id 属于这个用户，按人限流
- 存进 `signals` 集合：`{ owner_id, kind, refs, value, at, app: { platform, version } }`

**3. 前端的三个入口**

- 回答里点开出处：已有的点击处顺手记一条（网页、手机都有）
- 回答下面一个小的「没帮上忙」按钮
- 题目讲解下面一个「这题有问题」按钮，点开选一个原因（就是上面那四个选项）。这个按钮的样子、位置是主观的界面改动，先出 2–3 个方案截图给作者挑

## 隐私：要先改的

现在的隐私政策写的是数据「只用来运行 Askfolio」（`packages/core/src/locales/*/legal.ts`）。存这些信号是为了**发现问题、改进回答和出题**，要先改：

- 「我们收集什么」加一条「使用记录：点开了哪些出处、复习时的评分、你对回答和题目的反馈」
- 「怎么用」加一句「用来发现和修复问题、改进回答和练习的质量；不拿你的文档训练模型」
- App Store Connect 的隐私标签加「产品交互（Product Interaction）」，用途选 App Functionality 和 Analytics，关联到用户、不用于追踪
- 注销账号时这两个集合一起删（`auth/repositories/user_data.py` 里给它们分类，`tests/test_account.py` 会检查有没有漏）
- 中英文一起改；同意页的版本号（`VERSION`）要不要升，看改动大小再定

**还不做的**：「帮助改进 Askfolio」开关、把用户的提问原文拿去做评测集。这两件要用户主动开启，等上架两三个月看数据量再定（见飞轮的「我的建议」）。

## 工作量和顺序

| 步 | 内容 | 大约 |
|---|---|---|
| 1 ✅ | `review_logs`：复习时多写一条 + 注销时删 + 测试（2026-11-30） | 半天 |
| 2 | 隐私政策中英文、隐私标签 | 半天（隐私标签要你在 App Store Connect 改） |
| 3 | `POST /signals` + `signals` 集合 + 测试 | 半天 |
| 4 | 前端：点开出处（网页、手机）、「没帮上忙」、「这题有问题」（先出界面方案） | 一天 |

第 1 步单独先上了：不改界面、不涉及新的数据类型（复习评分本来就在存，只是不再被覆盖），隐私政策现在的说法也覆盖得到。

## 还没定的

- 「没帮上忙」和「这题有问题」要不要让用户顺便写一句话（写了就是文字，归到反馈里，不归到信号里）
- 信号存多久：先不过期；日活上千后再看要不要把一年以前的汇总归档
