# Harness 补齐清单（主线之外，每天做一点）

> 为什么做、整体长什么样，见 [`harness.md`](./harness.md)。这里只是**按顺序排好的小任务**。
> 规则：主线功能（`docs/architecture.md` 的逐日计划）优先；每天在功能开发的间隙做**一格**，一格 30–60 分钟，做完勾上、写日期。
> 每一格都要有「怎么算做完」：能跑的检查，或者能看到的结果。不允许「写了但没验证」。

## 状态

| # | 任务 | 环节 | 大概 | 状态 |
|---|---|---|---|---|
| H1 | 根目录 `CLAUDE.md`：命令、改完跑什么、不要做、工作方式、文档约定 | ② 规则 | 1 小时 | ✅ 2026-11-17 |
| H2 | hooks：拦危险命令、改完查当前文件、结束前类型检查 | ④ 约束 | 1 小时 | ✅ 2026-11-17 |
| H3 | 组件库的 ESLint 规则 | ④ 约束 | 45 分钟 | ⬜ |
| H4 | 前端静态检查进 CI（typecheck / lint / vitest） | ⑥ CI | 45 分钟 | 🟡 2026-11-19 写好，等推到 GitHub 验证 |
| H5 | 后端进 CI（pytest / ruff check / mypy） | ⑥ CI | 45 分钟 | 🟡 2026-11-19 写好，等推到 GitHub 验证 |
| H6 | 前后端接口一致性检查（`gen:api` 漂移） | ⑥ CI | 30 分钟 | 🟡 2026-11-19 写好，等推到 GitHub 验证 |
| H7 | 组件陈列页（开发用） | ⑤ 验证 | 1 小时 | ⬜ |
| H8 | 截图对比：组件陈列页 + 关键页面 | ⑤ 验证 | 1 小时 | ⬜ |
| H9 | e2e 进 CI（docker compose 起 MongoDB + API） | ⑥ CI | 1 小时 | ⬜ |
| H10 | RAG 评测的通过线（和 baseline 自动对比） | ⑤ 验证 | 45 分钟 | ⬜ |
| H11 | UI 规范 skill 和代码的一致性检查 | ② 规则 | 30 分钟 | ⬜ |
| H12 | LangGraph 评测的骨架（Day 12 做完） | ⑤ 验证 | 1 小时 | ✅ |
| H13 | LangGraph 链路追踪（LangSmith 或 Langfuse） | ⑧ 反馈 | 1 小时 | ⬜ |
| H14 | 前后端错误监控 | ⑧ 反馈 | 1 小时 | ⬜ |
| H15 | 回答 / 讲解的「有帮助吗」反馈，坏例子进评测集 | ⑧ 反馈 | 1 小时 | ⬜ |

**Day 19（2026-11-19 定）**：主线这天做成本统计（每次调模型记步骤和耗时）、H4–H6（CI 静态检查 + 接口一致）、故障演练；其余几格（H3 组件库 lint、H7 / H8 截图对比、H9 e2e 进 CI、H13 链路追踪等）照这张表在之后慢慢做。

顺序的理由：先做「每次改动都受益、又不依赖新功能」的（H3–H6）；截图对比要先有陈列页（H7 → H8）；e2e 进 CI 要起整套服务，放在静态检查之后；H12 起和 LangGraph 主线同步。

---

## 每一格

### H1 · `CLAUDE.md` ✅

- 做了什么：根目录 `CLAUDE.md`。原来只存在 AI 个人记忆里的规则（不 build、不整目录 format、计划优先、视觉改动先出方案、日志和学习文档的约定、措辞要求）搬进了仓库，Claude Code 每次都会读到
- 做完的标准：新开一个对话，不用交代就知道命令和禁忌

### H2 · hooks ✅

- 做了什么：`.claude/settings.json` + `.claude/hooks/` 里三个脚本
  - `guard-bash.mjs`（执行命令前）：拦下 `pnpm build` / `next build` 和整个目录的 `ruff format`；只看真正执行的程序，`echo "pnpm build"`、`grep build` 不会被误拦
  - `check-edited-file.mjs`（改完一个文件）：网页、手机、共享包的 `.ts/.tsx` 跑那个包自己的 eslint（警告也算；2026-11-27 起手机和共享包也有 eslint），后端 `.py` 跑 `ruff check`（暂时跳过 E501）
  - `stop-check.mjs`（结束一轮前）：前端有改动就对改到的包跑类型检查（网页 / 手机 / 桌面只查自己；改了共享包 core / tokens 就所有包一起查，因为三端都用它们），不通过不让结束；有防死循环；同一批改动通过过就不再跑。2026-11-27 以前只看 `apps/web`，手机和共享包改了没人查
- 做完的标准：`node .claude/hooks/guard-bash.test.mjs` 全过（Day 10 修了把 `>/dev/null` 当成目录的误判，现在 15 条）；故意写一个有未用 import 的文件，hook 当场报错（已验证）
- 留下的尾巴：E501 只是跳过了，见下面「以后」

### H3 · 组件库的 ESLint 规则

- 做什么：在 `apps/web/eslint.config.mjs` 用 `no-restricted-syntax` 检查 `className` 字符串，禁止：Tailwind 默认色板（`zinc-`、`gray-`…）、`text-white` / `bg-white`、十六进制颜色、`font-semibold` / `font-bold`、`dark:`（`theme-toggle` 除外）
- 先扫一遍现有代码：目前已知一处 `dark:`（知识库卡片水印的透明度），决定是加 token 还是列为例外
- 做完的标准：`pnpm lint` 通过；故意写一个 `bg-zinc-100` 会报错

### H4 / H5 / H6 · CI（2026-11-19 写好：`.github/workflows/ci.yml`，三个任务 frontend / api / contract 并行）

- 本地已按 CI 的命令跑过：所有包 typecheck、网页 lint、单元测试（core 17、mobile 11、web 30）；后端在**没有 `.env`** 的目录里跑 pytest（400 过，等于 CI 的干净环境）、`ruff check --ignore E501 .`、`mypy app`；`pnpm gen:api` 重新生成后和现有文件一致；`pnpm install --frozen-lockfile` 和 `uv lock --check` 都对得上
- 手机端的 `tsc` 不依赖 `expo start` 生成的 `.expo/types` 和 `expo-env.d.ts`（这两个不进 git；挪开后照样通过）
- 还差：推到 GitHub 看 Actions 是绿的，再各故意改坏一处看它变红

### H4 · 前端静态检查进 CI

- 做什么：`.github/workflows/web.yml`：装 pnpm → `pnpm typecheck` → `pnpm lint` → `pnpm test`
- 做完的标准：推一个分支，Actions 里是绿的；故意改坏一个类型，它变红

### H5 · 后端进 CI

- 做什么：`.github/workflows/api.yml`：装 uv → `uv run pytest` → `uv run ruff check` → `uv run mypy app`。pytest 要 MongoDB：用 Actions 的 `services: mongo`
- 先确认：`ruff check` 现在有 22 处 E501（都是已有的长注释）——要么先整理，要么 CI 里先 `--ignore E501`
- 做完的标准：同上，绿 / 故意改坏变红

### H6 · 前后端接口一致性检查

- 做什么：CI 里跑一次 `pnpm gen:api`，再 `git diff --exit-code apps/web/src/lib/api/`：后端改了接口却没重新生成前端类型，就失败
- 做完的标准：故意给后端加一个字段不生成类型，CI 变红

### H7 · 组件陈列页

- 做什么：只在开发环境打开的页面（比如 `/dev/ui`），把 `components/ui/` 的每个组件的各种状态摆出来：按钮的外观 × 尺寸、输入框、搜索框、选项卡片、胶囊、空状态、弹窗……
- 做完的标准：一页能看到所有基础组件；生产环境访问是 404

### H8 · 截图对比

- 做什么：Playwright 的 `toHaveScreenshot`，对组件陈列页和关键页面（首页、知识库三个标签、Learn 各层）存基准图，浅色 / 深色 / 手机三种
- 注意：截图依赖字体和系统，基准图在哪台机器上生成就在哪台比（本机或 CI 固定一个）
- 做完的标准：改一个按钮的内边距，对应的截图测试失败，并给出差异图

### H9 · e2e 进 CI

- 做什么：CI 里 `docker compose up -d mongo` → 起 API → `next build && next start`（CI 没有 dev 服务器，可以 build）→ `pnpm test:e2e`；LLM 照常被测试拦截回假数据，不花钱
- 做完的标准：Actions 里 e2e 全过；失败时能下载 trace

### H10 · RAG 评测的通过线

- 做什么：一个小脚本读最新的评测报告和 `eval/baseline.json`，主要指标（Recall@K、MRR、引用准确率）掉了超过设定值就失败。先只在本地 / 手动触发跑（要调嵌入接口，花钱）
- 通过线先拍一个起点（比如掉 3 个百分点），跑几次看波动再调
- 做完的标准：故意把检索的 top-k 调小，脚本失败并指出哪项掉了

### H11 · UI 规范和代码的一致性检查

- 做什么：一个脚本：从 SKILL.md 里找出提到的组件名和文件路径（反引号里的），检查它们在 `apps/web/src` 里还存在
- 为什么：Day 9 精简时发现规范还在讲已经删掉的 `Tour`、`in-flight-pill`
- 做完的标准：现在跑一遍全过；删一个组件不改规范，脚本报出来

### H12 · LangGraph 评测骨架 ✅（Day 12）

- 做了什么：`services/api/eval/learn/`：切节（语料按标题分 / 去掉标题让模型分）、出题有没有依据（出处能不能在原文里找到）、批改金标集 13 条、追问会不会泄露答案；结果写 `report.md`，基线 `baseline.json`，再跑时打印变化。纯函数部分有单元测试（`tests/test_learn_eval.py`）
- 第一次跑就抓到两个问题（出处找不到 5/10、追问泄露 2/5），改完 9/10、4/5，见 `docs/log/day12.md`

原来的计划：

- 做什么：`services/api/eval/` 下加学习链路的评测入口：出题有没有依据（题目和答案能在原文里检索到）、批改的金标集（「原文 / 学生答案 / 应得结论」）、追问有没有抓到漏掉的要点
- 做完的标准：每个节点做出来的同时，至少有 5 条用例能跑出分数

### H13–H15 · 线上反馈

- H13：LangGraph 每个节点的输入、输出、耗时、token 连成一条链路（调图的时候就有用，不必等上线）
- H14：前端和 API 的报错有地方看（比如 Sentry），能按错误码汇总
- H15：回答和讲解下面一个「有帮助吗」，标了「没帮助」的进一个待看列表，挑出来补进评测集

---

## 以后（还没排进格子）

- E501：仓库里 22 处长注释，整理后把 hook 和 CI 里的 `--ignore E501` 去掉（要作者决定怎么改注释）
- 改完 `.py` 时也跑 `mypy`（先看速度）
- 组件和 hook 的单元测试（比如 Ask 被隐藏时停止打字动画）
