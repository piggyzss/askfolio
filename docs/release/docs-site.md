# 文档站（/docs）：规划和写法

> 状态：2026-11-30 第一版做好。现在有「入门」1 页 +「MCP」5 页，中英文各一份。
> **整个文档站跟着 MCP 一起上线**（2026-12-02 作者定：现在的内容主要是 MCP 的配置指南，MCP 关着时只剩一页介绍，太空）：`features.mcp` 关着时顶栏的文档图标、页脚的「文档」链接、sitemap 里的文档都不出现，`/docs` 下面全是 404。开关在 `apps/web/src/lib/features.ts` 的 `docsSiteOpen`，以后有了不靠 MCP 的内容改这一处。
> 「MCP」整组另外也跟着 `features.mcp`（页面文件头的 `feature: mcp`）。
> 文章页：正文放在一张白色卡片里（`panelClasses`，2026-12-02 作者：灰底上读长文太累），组名是品牌色小标签，上一页 / 下一页在卡片里、正文末尾一条细线下面，是两行文字链接（灰色小字「上一页 / 下一页」+ 标题，下一页的标题是品牌色）。
> 目录页（2026-12-02 作者选的方案 A）：页头和设置页一样（返回链接 → 左对齐的标题和一句话；原来居中，和设置页放在一起看着割裂），组名用区块标题（墨色、大一号，作者觉得等宽小标签不够显眼），每组三列小卡片：标题放在图标右边（卡片矮一截），下面一句话；每页一个产品自己的线性图标 + 淡色图块（`features/docs/components/page-icon.tsx` 按 slug 挑，新页没登记时是一本书）。搜索框以后放在顶栏，做成全站搜索（`docs/ideas/platform/global-search.md`）。

## 为什么要

- 官网只有落地页、博客和三个法律页面，**没有地方讲「产品怎么用」**，尤其是 MCP：要生成令牌、贴命令、知道有哪些工具，光靠设置页的一段说明不够。
- 文档页能被搜索引擎搜到（「askfolio mcp」「claude code knowledge base mcp」），也是给开发者看的作品集。
- 以后上架 Claude / ChatGPT 的连接器目录，审核要求有一页公开的使用说明和隐私说明，文档站就是这个地方。

## 结构

```
 /docs                 index: centered title, groups (brand eyebrow) of 3-column cards: icon tile + title + one line
 ├── Get started
 │   └── introduction        what Askfolio is: libraries, ask, learn, apps
 └── MCP                    (hidden when features.mcp is off)
     ├── mcp                 Overview: what MCP does, scenarios, limits
     ├── mcp-setup           Setup: token, Claude Code / Cursor / VS Code / others
     ├── mcp-tools           Tools: the 7 tools, args, returns
     ├── mcp-prompts         Example prompts by scenario
     └── mcp-tokens          Troubleshooting: tokens, errors

 /settings?tab=connect ──"Setup guide…"──▶ /docs/mcp
 header (book icon) / footer ──"Docs"──▶ /docs
```

以后按需要加的组（加组 = 改 `features/docs/meta.ts` 的 `GROUPS` + 两份文案里的 `docs.groups`）：

- **知识库**：上传 / 拍照 / 网页导入、处理状态、公开知识库
- **提问**：出处、研究智能体、额度
- **学习**：一轮怎么出题和批改、复习、学习报告、更多练法
- **App**：iPhone / iPad、桌面端
- **常见问题 / 隐私**

## 写一页（操作步骤）

1. 在 `apps/web/content/docs/en/` 新建 `<网址名>.md`，**文件名就是网址**（`mcp-setup.md` → `/docs/mcp-setup`），发出去以后不要改。
2. 文件头：

   ```markdown
   ---
   title: Connect Claude Code, Cursor or VS Code
   nav: Setup            # 可选：左边目录里的短名字，不写就用 title。目录要一眼扫完，所以写 1–2 个词
   description: 一句话（目录页和搜索结果里显示）
   group: mcp            # 属于哪一组：start / mcp
   order: 2              # 组内先后，小的在前
   feature: mcp          # 可选：后端开关关着时整页不显示
   ---
   ```

3. 正文是 Markdown（表格、代码块都行，代码块会高亮、带复制按钮）。站内链接写 `/docs/<网址名>`。
4. 要写「这个网站连的后端地址」时用占位符 `{{MCP_URL}}`，页面上会换成真实地址（本地是 `http://localhost:8000/mcp`，线上是线上后端）。漏填的占位符会原样显示，一眼能看出来。
5. 中文版放 `content/docs/zh/` 下**同名**文件，文件头的 `group` / `order` / `feature` 和英文一致（`title` / `nav` / `description` 写中文）。没有中文版就显示英文（线上现在只有英文界面，见后端开关 `locale_switch`）。
6. 文档写的是**代码现在的做法**：工具、限制、按钮名改了，这里跟着改（按钮名以 `packages/core/src/locales/` 为准）。

## 还没做

- [x] 落地页（没登录时的首页）「价格」上面一块「MCP 服务：在 Claude Code 和 Cursor 里用你的知识库」：左边文字和按钮「Set up MCP」→ `/docs/mcp`，右边一段终端示意（助手调用 askfolio 的 search，回答带出处）。代码 `features/home/components/landing/landing-connect.tsx`，跟着 `features.mcp`。2026-12-01 从三个方案里选了这个（另两个是一条横幅、三张场景卡）
- [x] 线上打开 `features.mcp` 之前：按令牌限流（2026-12-01 已做，见 `docs/ideas/agent/mcp.md`）。打开它的同时文档站也一起出现
- [ ] 做了 OAuth 以后，「MCP」组加一页「在 Claude / ChatGPT 里连接」，设置页加「已授权的应用」列表。
- [ ] 其他组（上面「以后按需要加的组」）。
