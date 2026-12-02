# 博客文章：计划和操作步骤

> 状态：2026-11-29 博客页做好（`askfolio.net/blog`），第一篇已写好。营销的整体安排见 [`marketing.md`](marketing.md)。

## 为什么要写文章

视频发出去一周左右就没人看了；**文章能被 Google 搜到好几年**。有人搜「how to study for finals」「active recall vs rereading」，搜到我们的文章，读完顺手下载。这是唯一一种「写一次、一直带来新用户」的推广方式，而且不花钱。

## 一、文章放在哪

| 放在哪 | 做什么 | 为什么 |
|---|---|---|
| **自己的网站 `askfolio.net/blog`（主阵地）** | 每篇都先发在这里 | 搜索排名积累在我们自己的域名上；结尾有下载按钮和网页版入口 |
| Medium | 一周后转发：用 Medium 的「Import a story」导入原文链接，它会自动标上「原文发表在 askfolio.net」（canonical） | 面向普通读者，有站内推荐流量 |
| dev.to / Hashnode | 只转技术文章（比如「我怎么让 AI 的回答带出处」）；发文设置里的 `canonical_url` 填原文地址 | 程序员读者；也是个人开发者账号的作品集 |
| LinkedIn 文章 | 技术文章和「我怎么做出来的」用个人账号发；开头一段 + 原文链接 | 看的人在意技术和思路 |
| Reddit | 不贴链接：把文章缩成一个文字帖（讲方法，不讲产品），评论里有人问再给链接 | Reddit 对外链很敏感，见 [`social/social-accounts.md`](social/social-accounts.md) |

**canonical 是什么**：告诉搜索引擎「这篇文章的正本在哪」。转发时标上它，Google 就把排名算给 askfolio.net，不会把转发的那份当成正本、和我们抢位置。网站自己的每篇文章已经带上了（指向 `https://askfolio.net/blog/<网址名>`）。

## 二、写一篇新文章（操作步骤）

1. 在 `apps/web/content/blog/` 新建一个 `.md` 文件。**文件名就是网址**：`how-to-study-for-finals.md` → `askfolio.net/blog/how-to-study-for-finals`。用小写英文和连字符，和标题的关键词一致，发出去以后不要改（改了旧链接就断了）
2. 文件开头写三行信息（frontmatter），下面是正文（Markdown）：

   ```markdown
   ---
   title: "How to Study for Finals in One Week"
   description: 一两句话的摘要（英文，150 字符左右），列表页和 Google 搜索结果里显示
   date: 2026-12-13
   ---

   **Short answer:** …第一段直接回答标题的问题…

   ## 第一个小标题
   ```

   - 标题里有冒号这类符号时加引号
   - **日期在今天之后的文章不会显示**：可以提前写好几篇，到那天自动出现（不用重新部署）
   - 文件名以 `_` 开头的是草稿，不显示
3. 正文从二级标题（`##`）开始，标题已经在页头了
4. 配图放在 `apps/web/public/assets/blog/<网址名>/`，正文里写 `![图片说明](/assets/blog/<网址名>/xxx.webp)`。只显示这个目录下的图；用 webp，宽 1200 左右
5. 链接：站内链接写 `/support` 这样的路径（在本页打开）；外部链接写完整网址（新标签页打开）
6. 本地看效果：dev 服务器开着时打开 `http://localhost:3001/blog`
7. 提交、推送、部署以后就上线了；`sitemap.xml` 会自动加上新文章

## 三、怎么写（每篇都对照）

- **标题就是别人会搜的问题**，比如「How to Study for Finals in One Week」，不写「我们的新功能」
- **第一段直接给答案**（加粗的「Short answer:」），搜索结果和 AI 摘要最常摘的就是这一段
- **中间讲方法，不是广告**：读者不下载也能用上文章里的方法，这样别人才愿意转发、链接
- **最后一节才提 Askfolio**（「Where Askfolio fits in」），一两段就够，页面底部还有下载入口
- 1000–1500 词；小标题让人扫一眼就知道讲了什么；配 2–3 张截图或视频截图
- 引用研究时写清楚是谁、哪年、发在哪，文末列参考文献；**不确定的数字不写**
- 不夸大：回答只来自你的文档，不说「永远不会错」；只有一个 agent，不说「多智能体」

## 四、写作计划（上线后每两周一篇，周二发）

| 发布日期 | 标题 | 讲什么 | 可以改写的已有材料 | 状态 |
|---|---|---|---|---|
| 2026-11-29 | Active Recall vs. Rereading: What the Research Says | 「读三遍还是忘」的原因；研究结论；今晚就能用的四个方法 | 宣传片的开场白 | ✅ 已发 |
| 2026-12-08（上架日） | How to Study for Finals in One Week | 期末一周怎么排：先测再读、间隔复习、混着练、睡眠；7 天和 3 天两种排法 | K7 Finals Week | ✅ 已写好，到日期自动出现 |
| 2026-12-22 | How to Study with Spaced Repetition (Without Making Flashcards) | 间隔复习是什么、为什么有效、怎么排复习 | `docs/learning/learn/spaced-repetition.md` | ⬜ |
| 2027-01-05 | The Feynman Technique: Learn Anything by Explaining It | 用自己的话讲一遍为什么有用、怎么做 | 「用自己的话讲」题型的设计 | ⬜ |
| 2027-01-19 | How to Turn a PDF into Practice Questions | 从一份讲义到一套练习题的方法 | `docs/learning/rag/rag.md`（切分成小节的部分） | ⬜ |
| 2027-02-02 | Can You Trust AI for Studying? Why Sources Matter | AI 为什么会编、怎么让回答有出处（讲给学生听的 RAG） | `docs/learning/rag/` | ⬜ |
| 2027-02-16 | How I Built an AI Tutor with RAG and LangGraph（技术向） | 检索 → 带出处的回答；出题 → 批改 → 追问的图 | `docs/architecture.md`、`docs/learning/agent/` | ⬜ 也转 dev.to、LinkedIn |

季节性的（每年都能再发一次，日期前两周发，让 Google 有时间收录）：Back to School（8 月中）、Midterms（10 月初）、Finals（11 月底 / 4 月底）、New Year Study Goals（12 月底）。

## 五、上线后要做的一次性设置

1. **Google Search Console**（让 Google 知道网站和文章，看搜索数据）：
   1. 打开 search.google.com/search-console → 添加资源 → 选「网域」→ 填 `askfolio.net`
   2. 它给一条 TXT 记录：到 Cloudflare → askfolio.net → DNS → Add record，类型 TXT、名称 `@`、内容粘贴进去 → 回 Search Console 点验证（几分钟到一小时）
   3. 左边「站点地图」→ 填 `sitemap.xml` → 提交
   4. 每发一篇新文章：顶部搜索框粘贴文章网址 →「请求编入索引」（不做也会被收录，只是慢几天）
2. **Bing Webmaster Tools**（bing.com/webmasters）：可以直接「从 Google Search Console 导入」，一步完成。ChatGPT 搜索用的是 Bing 的索引，值得做
3. 每月看一次 Search Console 的「效果」：哪些搜索词带来了点击。点击多的方向多写；排名在第 2 页（第 11–20 名）的文章，补内容、加小标题，最容易挤上第一页

## 六、做法（代码在哪）

- 文章文件：`apps/web/content/blog/*.md`；读文件、解析文件头：`apps/web/src/features/blog/`
- 页面：`apps/web/src/app/(site)/blog/`（列表、文章）；`sitemap.xml`、`robots.txt`：`apps/web/src/app/sitemap.ts`、`robots.ts`
- 正文用和回答、文档预览同一个 Markdown 组件（`components/markdown/markdown.tsx` 的 `article` 样式）
- 部署时文章文件要打进服务端的包：`next.config.ts` 的 `outputFileTracingIncludes`。**上线后第一次检查**：打开 `askfolio.net/blog` 能看到文章；看不到（报错或空列表）就是这一项没生效
