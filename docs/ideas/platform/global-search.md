# 顶栏的全站搜索

> 状态：✅ 第一版已做（2026-12-02，分支 `release-2026-12`）：只按名字和标题找，不搜正文。层：产品

## 想法

网页顶栏放一个搜索框（快捷键 ⌘K 打开），一个地方就能快速找到：

- **文档**：自己知识库里的文件（按文件名；以后可以按内容）
- **知识库**：自己的、添加了的公共库
- **docs**：文档站 `/docs` 的页面（标题和小节）

起因：文档站首页的几个改版方案里都留了「Search the docs」这个位置（2026-12-02 的设计稿），作者希望它不只搜 docs，而是做成全站的快速查找。

## 要想清楚的问题

- 范围：只搜标题 / 文件名（快、便宜），还是也搜正文（要用检索，结果怎么和「提问」区分开）
- 手机端要不要一样的入口
- 公共库的文档（几百篇）是否也进搜索结果，还是只搜到库这一层

## 定下来的（2026-12-02 作者）

- **只搜名字和标题，不搜正文**：知识库的名字（自己的 + 添加着的公共库）、文档的标题（文件名，添加着的公共库里的也算）、我们自己的使用说明（`/docs` 的页面：标题、导航名、一句话简介）。文档里面的内容不在搜索范围：那是「提问」的事，搜索只负责「快速找到并打开」
- 手机端先不做；以后要搜正文再单独讨论（要用检索，花钱、更慢，和提问重叠）

## 做了什么

```
 header  [ Search  ⌘K ]  ──click / ⌘K──▶  Dialog: search box
                                              │ type (200 ms pause)
             ┌────────────────────────────────┼──────────────────────────────┐
             ▼                                ▼                              ▼
   Libraries: name contains        Documents: filename contains     Help pages: title / nav /
   (own + added public)            (in those libraries only)        description (filtered in browser)
             └──────────── GET /search?q= (backend) ──┘              pages passed in by the layout
   ↑↓ to move, Enter / click to open: library page · document drawer on its library page · /docs/<page>
```

- 后端：新模块 `app/modules/search/`（`GET /search?q=`，只在这个人能用的知识库里找，每类最多几条）；文档模块加了 `search_titles`（按文件名、不分大小写、只看没删的）。测试 `tests/test_search.py`（标题能找到、正文搜不到、别人的和没添加的公共库搜不到）
- 网页：`features/search/`（`GlobalSearch` 弹窗 + `searchAction`）；顶栏在文档图标左边放入口（宽屏是搜索胶囊 + ⌘K，手机是放大镜图标），由 `app/(site)/layout.tsx` 作为 slot 传给 `SiteChrome`（components 不能引用 features），使用说明的页面列表也由布局传进来；没登录时只能搜使用说明，文档站也关着（跟着 MCP）时不显示入口。e2e `e2e/search.spec.ts`
