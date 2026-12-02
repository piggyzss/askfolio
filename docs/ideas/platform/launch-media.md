# 媒体发布计划：上架前后发什么、发在哪、配什么文案

> 状态：计划（2026-11-27）。先上海外区，所以发布平台和文案都面向海外（英文）。时间线以 **D 日 = App Store 上架当天** 倒推和顺推，上架日期定了再换成具体日期。
> **每条视频的文件、内容、封面、发布日期、标题和文案都在 [`docs/release/video-catalog.md`](../../release/video-catalog.md)**（逐条清单 + 2026-12 到 2027-03 的发布日历）；这里只讲策略：发在哪些平台、为什么这样排、几点发、上架当天怎么安排、一次性的帖子文案。视频怎么做的见 [宣传视频策划](promo-videos.md)；账号怎么分工、怎么避免限流见 [`social-accounts.md`](../../release/social/social-accounts.md)。
> 2026-11-29：上架日定为 **12/8**，涨价挪到 **2027-01-12**（不是原来的第 4 周），K4 / K5 跟着改到 1/5、1/11。

## 一、发之前要准备好的

- [x] **旁白和配乐**（2026-11-28 完成）：所有 YouTube / 社交媒体版视频都有 Zephyr 旁白 + 代码合成的配乐（旁白响起时音乐自动压低），按旁白调过节奏，响度约 -14 LUFS；封面已按新节奏重选。App Store 预览按设计不配声音；Folio 小短片只有配乐和音效
- [ ] App Store 链接（上架后才有）；上架前的帖子写「Coming soon to the App Store」
- [ ] 账号：品牌号（TikTok、Instagram、YouTube）统一叫 **Askfolio**（handle 尽量都是 `@askfolio`），头像用 App 图标，简介用同一句：*Turn your notes into a tutor. Ask with sources, practice with an AI agent.*；X、LinkedIn、Reddit、Product Hunt 用个人开发者账号。分工、注册和养号见 [`social-accounts.md`](../../release/social/social-accounts.md)
- [ ] 一个落地页链接（网站首页，或者先用 App Store 链接），所有简介里放同一个
- [ ] 各平台都打开自动字幕（很多人静音刷视频；我们的画面本身有大标题，静音也看得懂）

## 二、平台和发什么

| 平台 | 发什么 | 用哪个视频文件 | 说明 |
|---|---|---|---|
| **YouTube**（品牌号） | 完整版；模块视频一个播放列表「Askfolio features」；教程 H1–H3（`howto/`）一个播放列表「How to use Askfolio」，网站 Support 页也嵌这三条 | `youtube/askfolio-full-landscape-1920x1080.mp4`；`youtube/askfolio-{1-library-and-ask,2-learn,3-report-and-tutor,4-anywhere}-voice-1080x1920.mp4` | 完整版用横屏（电脑端没有黑边）；封面 `covers/askfolio-full-landscape-cover.png` |
| **YouTube Shorts**（品牌号） | 9 条短视频 + 完整版竖屏 | `shorts/askfolio-short-*-1080x1920.mp4`；`youtube/askfolio-full-portrait-1080x1920.mp4` | 竖屏 60 秒以内的会自动进 Shorts |
| **TikTok**（品牌号） | 9 条短视频 + 完整版竖屏 | 同上 | 年轻学生最多的地方；文案最短，多用话题标签 |
| **Instagram Reels**（品牌号，同步到 Threads） | 9 条短视频 + 完整版竖屏；再发一组商店截图做轮播帖 | 同上；截图 `apps/mobile/store/screenshots/en-v2/` | Reels 封面要单独选：用 `covers/` 里对应的那张 |
| **X (Twitter)**（个人号为主） | 上架当天发完整版并置顶；之后每条短视频一条帖子，回复里串成一个 thread | 完整版横屏；短视频 | 置顶帖放 App Store 链接 |
| **LinkedIn**（个人号） | 上架当天发完整版 + 一段「我怎么做出来的」（RAG、LangGraph agent） | 完整版横屏 | 这里看的人在意技术和产品思路，不只是功能 |
| **Product Hunt**（个人 maker 账号） | 上架当天发布（太平洋时间 00:01） | 视频填完整版的 YouTube 链接；图库用商店截图 en-v2（6 张） | 周二到周四发最好；当天在评论里回答每一个问题 |
| **Reddit**（个人号） | 学习类和做产品的社区各发一次 | 完整版竖屏或 S3 | 先看各个版的规则，很多版禁止自我推广；用「我做了这个，想听听意见」的口气，不要像广告 |

不做的：国内平台（小红书、B 站、抖音）等国内区上架以后再说；Facebook 主页先不开，Instagram 够了。

## 二之二、视频总清单

移到 [`docs/release/video-catalog.md`](../../release/video-catalog.md)：每条视频的文件、时长、内容、封面（哪一帧）、发在哪个账号的哪种形式、发布日期、标题和文案，以及上传时封面怎么用、App Store 预览视频。

## 三、发布节奏和日历

### 频率（为什么这样排）

| 阶段 | 时间 | 短视频平台（TikTok、Reels、Shorts、X） | 说明 |
|---|---|---|---|
| 预热 | D-7 到 D-1 | 2 条（D-7、D-3） | 还没有 App Store 链接，文案写「Coming soon」 |
| 上架首月 | D 到涨价前一天（12/8–1/11） | **每天 1 条**（D 日 2 条） | 新账号在 TikTok / Reels 上靠稳定的日更起量；功能短视频（S）、小短片（C）、营销视频（K）交替，避免连着几天都是功能介绍 |
| 日常 | 涨价那天（1/12）起，约两个月 | **每 2 天 1 条**小短片 + 每周 1 条「回放」（把数据最好的 S 或 C 再发一次，换个标题） | 小短片还剩 26 部不带季节的，两个月刚好发完；之后看数据决定要不要再做新的 |
| 季节节点 | 每年固定日期 | 当天插队，那天的日常帖顺延 | 见下面「季节节点」 |

- **一条视频在四个平台同一天、同一个时间发**（同一个文件），文案按平台改长短：TikTok / Reels 用文案原文；YouTube Shorts 用「标题」；X 用文案去掉话题标签
- **Instagram Stories**：每条 Reel 发出后，把它转发到 Stories（不用另外做）；K4、K5 另外加倒计时贴纸（见第四节）
- **YouTube 长视频**（完整版、模块视频、教程）只在 D 日一次传齐，之后不再定期发
- **不发的日子**：如果某天拿不出时间，宁可跳过也不要一天发两条补上（同一天两条会互相抢流量）；跳过的那条顺延

### 几点发（美国东部时间 ET；上线两周后按各平台后台的「粉丝活跃时间」再调）

| 平台 | 平时 | 说明 |
|---|---|---|
| TikTok、Instagram Reels、YouTube Shorts | 周一到周五 **19:00 ET**；周六日 **11:00 ET** | 学生放学后 / 周末上午刷得最多 |
| X | 和短视频同一时间 | 发成一个 thread 的后续回复（见第四节 X） |
| Instagram Stories | Reel 发出后 10 分钟内转发 | K5 Last Day 当天早上 9:00 ET 再发一条提醒 |
| LinkedIn | 只在 D 日发，**周二到周四 8:00–10:00 ET** | |
| Reddit | 只在 D 日（或之后一两天）发，**9:00–11:00 ET** | 每个社区只发一次，发之前读版规 |
| Product Hunt | D 日 **00:01 PT**（= 03:01 ET） | Product Hunt 按太平洋时间算一天 |

**D 日最好选周二、周三或周四**（Product Hunt 这几天流量最大，LinkedIn 也是工作日上午最好）。

### D 日逐小时

| 时间（ET） | 做什么 |
|---|---|
| 03:01 | Product Hunt 上线（作者第一条评论同时发）；把 App Store 宣传文本改成首发价那句（`pricing.md` 第二节） |
| 09:00 | YouTube 完整版首映（Premiere）+ 两个播放列表（模块、教程）公开；X 发完整版横屏并**置顶**；LinkedIn 长帖 |
| 10:00 | Reddit（r/SideProject 先发；学习类社区隔一两天，避免同一天刷屏） |
| 12:00 | Instagram 截图轮播帖；TikTok / Reels / Shorts 发 **F2 完整版竖屏** |
| 19:00 | TikTok / Reels / Shorts / X 发 **K1 Launch Price**，在 TikTok 和 Instagram 主页**置顶**（置顶到 1/12 涨价那天换成 F2） |
| 全天 | 回复 Product Hunt、Reddit、各平台的每一条评论 |

### 逐日日历

按具体日期排好的日历（含节日插队、涨价前的 K4 / K5）在 [`video-catalog.md`](../../release/video-catalog.md) 第九节。排法：首月功能短视频（S）、小短片（C）、营销视频（K）交替，避免连着几天都是功能介绍；节日和价格这类日期绑定的插队，那天的日常帖顺延。

### 季节节点（插队，那天的日常帖顺延一天）

| 时间 | 发什么 |
|---|---|
| 每年 8 月最后一周 | K6 Back to School；同一周再发 C5 Snooze |
| 期中（10 月中、3 月中） | C33 Popcorn（Pop quiz!）；回放 S1、S3 |
| 期末前一两周（12 月初、5 月初） | K7 Finals Week；隔两天 C7 Coffee，再隔两天 C12 Pomodoro；回放 S5 |
| 12 月 1 日 / 10 日 / 20 日 / 24 日 | 圣诞系列 K9 Study Advent / K10 Deck the Tree / K11 Winter Break / K12 Secret Santa（K12 在 11:00 ET 发）；中间穿插 C17 Snowball |
| 12 月 31 日 | K8 New Year |
| 6–7 月 | C37 Surf、C41 Sandcastle |
| 上架日期正好落在这些时间里 | 首月日历优先，季节帖往后放 |

## 四、文案

原则：第一句就说清这条视频讲什么；一句一个亮点；**只有营销视频 K1–K5 写价格**（其他视频一年后还能发，写了价格会过时）；不夸大（只有一个 agent，不说「多智能体」；回答只来自你的文档，不说「永远不会错」）。

### 品牌通用

- **一句话**：Turn your notes into a tutor.
- **简介（各平台 bio）**：Upload your notes. Ask with sources. Practice with an AI agent that writes the questions. 📚
- **常用标签**：`#studytok` `#studytips` `#studywithme` `#AIstudy` `#studyapp` `#examprep` `#notes`（技术向加 `#RAG` `#LangGraph` `#buildinpublic`）

### 每条视频的标题和文案

完整版、9 条短视频（含预热版文案）、营销视频 K1–K12、Folio 小短片 C1–C49、模块视频、教程的标题和文案都在 [`video-catalog.md`](../../release/video-catalog.md) 里，和文件、封面、发布日期放在一起。下面只留不属于某一条视频的帖子。

### Instagram 截图轮播（D 日 12:00）

图用 `apps/mobile/store/screenshots/en-v2/` 的 6 张，按商店页的顺序。文案：

> Meet Askfolio 📚 Swipe to see how it works:
> 1️⃣ Add PDFs, docs or a photo of a page
> 2️⃣ Ask anything, with the exact source
> 3️⃣ Practice with an AI agent that writes your questions
> 4️⃣ Watch every section level up
> Launch price $0.99 until January 12 (US price). Link in bio.
> #studytok #studyapp #AIstudy

### Instagram Stories（K4、K5）

- **K4 7 Days Left（1/5）**：转发 Reel 后加「倒计时」贴纸（Countdown），名字填 *$0.99 ends*，时间设到 1/11 23:59 ET；再加一个「链接」贴纸指向 App Store
- **K5 Last Day（1/11）**：早上 9:00 ET 先发一张图（K5 的封面）+ 文字 *Last day at $0.99 ⏳ Tomorrow it's $2.99* + 链接贴纸；19:00 Reel 发出后再转发一次

### X 怎么串

D 日 09:00 那条置顶帖（见下面「X 上架当天」）是主帖；之后每天的视频都**回复在这条主帖下面**，串成一个 thread（文案用短视频那一栏，去掉话题标签），这样点进主页的人能一路往下看。K1–K5 例外：单独发、不回复在 thread 里（价格信息要让人一眼看到）。

### X 上架当天（个人号，置顶）

> Askfolio is live on the App Store 🎉
> Turn your notes into a tutor:
> 📄 PDFs, Word docs, photos of your textbook
> 💬 Answers that cite the exact passage
> 🤖 An AI agent that quizzes you and follows up on what you missed
> <App Store 链接>

### LinkedIn 上架当天（个人号）

> I built Askfolio to learn RAG and LangGraph, and it turned into an app I actually use.
> You upload your notes. Every answer cites the exact passage it came from. Then an AI agent, built with LangGraph, writes questions from each section, grades what you write, and asks a follow-up when you miss a point. A study report tracks what you know, and the tutor picks what to explain or ask next.
> Now on the App Store for iPhone and iPad: <App Store 链接>
> Happy to talk about the retrieval and agent design in the comments.
> #RAG #LangGraph #AI #buildinpublic #edtech

### Product Hunt

- **Name**：Askfolio
- **Tagline**（60 字以内）：Turn your notes into a tutor that quizzes you
- **Description**：Upload PDFs, Word docs or photos of your textbook. Ask anything and every answer cites the exact passage. Then practice with an AI agent that writes questions from your notes, checks your answers and follows up on what you missed. A study report shows what to review next. iPhone and iPad.
- **First comment（作者的第一条评论）**：讲为什么做（「读三遍还是忘」）、怎么做到回答有出处（RAG）、出题的 agent 怎么决定下一步（LangGraph），最后问大家最想要什么新练法。

### Reddit

- **r/GetStudying、r/studytips**：标题像「I made an app that turns your notes into quizzes (and shows where each answer came from). Feedback welcome」，正文说清是自己做的、怎么用、想要什么反馈，附完整版竖屏；**先读版规，禁止推广的版不发**
- **r/SideProject**：同上，多讲做的过程
- **r/LangChain**：讲 agent 的设计（出题 → 批改 → 追问的图），视频用 S3 或 S8；技术讨论为主，链接放最后
