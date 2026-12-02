# Askfolio

一个学习型项目：RAG 知识库（上传文档 → 带引用的问答）+ 学习链路（按文档出题、批改、复习）。
作者在借它学 RAG 和 LangGraph，所以**讲清楚「为什么」和写对代码一样重要**；和作者交流、写文档都用中文。

## 先读这几份

- `docs/system.md`：整个系统的总地图（各端、身份、两条链路、学习、模型层、共享状态与扩容、观测、部署，加一次提问的完整旅程和名词表）
- `docs/architecture.md`：两条链路、五层、逐日计划表（**以它为准**，`PLAN.md` 已废弃）
- `docs/codemap.md`：每个目录 / 文件做什么，前端目录的依赖方向
- `docs/agents.md`：所有用到模型的流程（问答的研究智能体、练习一轮、自适应辅导、记忆、每日 Agent、图谱、编程题、MCP）从头到尾怎么走、上限多少、代码在哪；改了这些流程要同步改它
- `docs/engineering/harness.md`：这套「约束 + 验证 + 反馈」环境的现状和计划；`harness-plan.md` 是按天推进的清单；`fault-drills.md` 是故障演练（开发环境的故障开关 `ASKFOLIO_FAULTS` 怎么用、每次演练的结果）；`scale-checklist.md` 是用户到了多少人要提前做哪些事（上架前、日活百 / 千 / 万）
- 改界面之前：`.claude/skills/askfolio-ui-style/SKILL.md`（token、组件、禁止清单）

## 目录

- `apps/web`：Next.js 15 App Router（前端 + 少量 Route Handler），开发服务器在 **:3001**
- `apps/desktop`：Electron 桌面端，窗口里加载网页（界面和网页共用）
- `apps/mobile`：Expo 手机 App（iOS + 安卓），直接调后端（访问令牌）；怎么在手机上跑见 `apps/mobile/README.md`
- `packages/core`：三端共用的逻辑（接口类型、错误码和文案、中英文案、Learn 规则、日期格式化），不依赖 React / Next；`packages/tokens`：颜色（浅色 / 深色）三端只有这一份：手机直接用，网页的 `tokens.css` 由它生成（改完跑 `pnpm gen:tokens`，没重新生成测试会失败）
- 前端是一个 pnpm 工作区（根目录 `pnpm-workspace.yaml`），**依赖在仓库根装**：`pnpm install`
- `services/api`：FastAPI + MongoDB（后端、RAG、后台任务），开发服务器在 **:8000**
- `docs/`：`architecture` / `codemap` / `plan/YYYY-MM.md`（当月逐日计划，作者照着打勾）/ `log/dayNN`（每天做了什么）/ `product/design-log`（产品决定和理由）/ `release/`（上线，索引 `release/README.md`：清单 checklist.md、定价操作 pricing.md、商店文案 app-store-listing.md、营销操作 marketing.md、视频清单和发布日历 video-catalog.md、社交账号和每天的功课 `social/`、注册账号清单 account-signup.md、TestFlight testflight.md、博客文章 blog.md、域名和邮箱 domain.md、以后补上欧盟 eu.md、上线后的日常维护 operations.md）/ `ideas/`（想法，按方向分目录，总索引 `ideas/README.md`）/ `learning/`（通用知识笔记，按方向分目录，总索引 `learning/README.md`）/ `engineering/` / `interview/`（岗位对照和 AI 知识地图 `ai-roadmap.md`）

## 命令

| 做什么 | 在哪 | 命令 |
|---|---|---|
| 一条命令起本地环境（MongoDB + API + Web） | 仓库根 | `./scripts/dev.sh`（手机 App 开发时加 `--lan`，后端开放给局域网） |
| 装前端依赖（网页、桌面、共享包一起） | 仓库根 | `pnpm install` |
| 前端类型检查 / lint / 单元测试 | `apps/web` | `pnpm typecheck` / `pnpm lint` / `pnpm test` |
| 所有前端包一起类型检查 / lint / 单元测试 | 仓库根 | `pnpm typecheck` / `pnpm lint` / `pnpm test` |
| 前端端到端测试（要 dev 服务器和 MongoDB 开着） | `apps/web` | `pnpm test:e2e`（单个：`pnpm exec playwright test e2e/learn.spec.ts`） |
| 后端测试 / lint / 类型 / 分层 | `services/api` | `uv run pytest` / `uv run ruff check <文件>` / `uv run mypy app` / `uv run lint-imports` |
| 后端接口变了，重新生成前端类型（写进 `packages/core/src/api/`） | `apps/web` | `pnpm gen:api` |
| 改了颜色（`packages/tokens/src/index.ts`），重新生成网页的 `tokens.css` | `apps/web` | `pnpm gen:tokens` |
| RAG 评测（`--answers` 会调模型，花钱） | `services/api` | `uv run python -m eval.run` |
| 拍照识别评测（调 Gemini，花钱；照片放 `eval/ocr/photos/`，清单见那里的 README） | `services/api` | `uv run python -m eval.ocr.run`（`--draft` 先出正确文字的初稿） |
| 全对通关彩蛋的动图改了，重新生成（网页和手机各一份，要 ffmpeg） | 仓库根 | `node scripts/celebrate/build.cjs`（`--sheet` 只抽帧拼图看动作） |
| 手机端：打包服务（扫码）/ 网页预览 / 类型检查 / lint / 单元测试 | `apps/mobile` | `pnpm start` / `pnpm web` / `pnpm typecheck` / `pnpm lint` / `pnpm test` |
| 手机端端到端测试（网页预览 :8084 + 后端开着，后端要允许 :8084 跨域，见 `apps/mobile/playwright.config.ts`） | `apps/mobile` | `pnpm test:e2e` |
| 网页插画改了，同步到手机端 | `apps/mobile` | `pnpm gen:art`（改手机端界面前先读样式规范的「12.5 手机端」） |
| 桌面端：开窗口 / 类型检查 / e2e / 打包 | `apps/desktop` | `pnpm dev` / `pnpm typecheck` / `pnpm test:e2e` / `pnpm dist`（加载哪个网址见 `package.json` 的 `askfolio.url`） |

## 改完要跑什么

- **前端**：`pnpm typecheck` + `pnpm lint` + 相关的 e2e（全部 e2e 约 2.5 分钟）；纯函数规则改了跑 `pnpm test`；改了 `packages/` 在仓库根跑 `pnpm typecheck` + `pnpm lint` + `pnpm test`（几个包一起查）
- **后端**：`uv run pytest` + 对改到的文件 `uv run ruff check`；动了 import 跑 `uv run lint-imports`（后端按业务模块组织在 `app/modules/`，模块之间只通过对方的 `api.py` / `schemas.py` 来往；模块内部 router → api → service(s) → repository/repositories/clients 只能往下引用；根目录只放入口，每一层一个文件就平铺、多个就用目录；规则在 `pyproject.toml`，放法见 `docs/codemap.md`）
- **检索 / 切分 / 提示词**：跑评测，和 `services/api/eval/baseline.json` 比
- 说「做完了」之前要有证据（测试结果 / 截图），失败了照实说

## 不要做（前两条有 hook 拦着）

- **不要在本机跑 `pnpm build` / `next build`**：会覆盖 `apps/web/.next`，弄坏作者正在 :3001 跑的 `next dev`。检查用 `pnpm typecheck`
- **不要对整个目录跑 `ruff format`**：作者的文件没按 ruff 排版，会重排他手写的注释。只格式化自己新建的文件
- 不要杀掉或重启作者的 dev 服务器（:3001、:8000），也不要按端口 kill 进程
- **不经允许不 `git commit`**
- **几个会话同时干活时，不在同一个目录里各改各的**：大一点的改动（重构、新功能）开一个 git worktree + 分支（`git worktree add ../askfolio-<名字> -b <名字>`，在里面 `pnpm install`、复制 `services/api/.env` 和 `apps/web/.env.local`），做完再合回 main；要跑网页 e2e 就在那边另起开发服务器（例如后端 `--port 8011`、网页 `next dev -p 3002`），用 `E2E_WEB_URL=http://localhost:3002 ASKFOLIO_API_URL=http://localhost:8011 pnpm exec playwright test`，不碰作者的 :3001 / :8000。提交时只 `git add` 自己改的文件，不用 `git add -A`（2026-11-27 吃过亏：把另一个会话没做完的改动一起提交了）
- 不要把作者的邮箱等个人信息发给外部服务

## 工作方式

- **计划优先**：先把 `architecture.md` 里排好的天做完。中途冒出的新想法只讨论可行性，定下来后记到 `docs/ideas/`，不直接开工。`docs/ideas/` 按方向分目录（`rag/` 知识库与检索、`agent/` 智能体与编排、`learn/` 学习功能、`account/` 账号与分享、`platform/` 多端与上线、`engineering/` 后端工程），做完的不挪走，状态记在 `docs/ideas/README.md`（每项标出属于 `docs/interview/ai-roadmap.md` 的第几层）；新想法放进对应方向的目录并登记到索引。还没做的 AI 能力统一列在 `ai-roadmap.md` 第五部分
- **主观的视觉改动先出方案**：颜色、图标、位置这类，先截 2–3 个方案的图让作者挑，选定后再改，并清理掉没选中的方案留下的代码
- **界面开关在后端**：功能显不显示（还没上线的、先关着的）统一由后端配置决定，网页和 App 都读 `GET /app/config` 的 `features`（网页 `lib/features.ts`、手机 `src/features/app-config`）；不在前端写死常量、不用 `NEXT_PUBLIC_*` 做开关
- **界面文案进字典**：所有用户看得到的文字放在 `packages/core/src/locales/{en,zh}/`（网页和手机 App 共用），不在组件里写死；英文改了，中文也要跟着改（类型会检查键是否一致）
- **规则进共享包，两端只写界面**：网页和手机都要用的业务判断（什么时候显示什么、排序分组、比例和阈值、下一步给什么）写成 `packages/core` 里的纯函数并带测试，两端调用；不在组件里各写一份（详见 `docs/codemap.md`「枝叶怎么长」第 7 条）
- **新页面先出设计稿**：新页面、重新设计的界面先出 2–3 个方案截图让作者挑，定了再开发
- **组件库优先**：界面用 `apps/web/src/components/ui/` 里的组件和 `globals.css` 的 token，缺了就加到组件库，不在页面里各写一份

## 文档约定

- `docs/log/dayNN.md`：开头的格式见 `.cursor/rules/learning-docs.mdc`；开头先画两条链路，今天完成的一步写成 `【🟡步骤名】`，之前的 `✅`、没做的 `❌`。**只记产品形态、架构、取舍和教训，不记 UI 小调整**
- `docs/product/design-log.md`：产品决定的过程（试过什么、为什么放弃）
- `docs/learning/<方向>/*.md`（`ai/` `rag/` `agent/` `backend/` `frontend/` `mobile/` `learn/`，新笔记放进对应目录并登记到 `learning/README.md`）：**只写通用知识**，不写本项目的参数和决定（那些进 log / codemap）
- 措辞要降低阅读门槛：名词具体、术语先定义再用、一个概念只用一个叫法、逻辑讲完整但不啰嗦

## 自动检查（`.claude/settings.json` 的 hooks，脚本在 `.claude/hooks/`）

- 执行命令前：拦下 build 和整个目录的 `ruff format`（`guard-bash.mjs`，测试：`node .claude/hooks/guard-bash.test.mjs`）
- 改完一个文件：前端 `.ts/.tsx` 跑所在包的 eslint（网页、手机、共享包），后端 `.py` 跑 `ruff check`（先跳过 E501：已有的长注释还没整理），不通过会把错误交回来
- 结束一轮前：前端有改动就对改到的包跑类型检查（改了 `packages/` 就所有包一起查），不通过不让结束（同一批改动通过过就不再跑）
- 推到 GitHub 后：CI（`.github/workflows/ci.yml`）在干净环境里重跑前端类型检查 / lint（网页、手机、共享包）/ 单元测试、后端 pytest / ruff / mypy / lint-imports，并检查后端接口变了有没有重新 `pnpm gen:api`
- 每周一：`.github/workflows/eval.yml` 跑一遍检索评测、和 `eval/baseline.json` 比，掉得多就失败（要在 GitHub 配 `EVAL_GEMINI_API_KEY`，没配就跳过）
