# 媒体发布计划：上架前后发什么、发在哪、配什么文案

> 状态：计划（2026-11-27）。先上海外区，所以发布平台和文案都面向海外（英文）。时间线以 **D 日 = App Store 上架当天** 倒推和顺推，上架日期定了再换成具体日期。
> 视频清单和做法见 [宣传视频策划](promo-videos.md)；文件都在 `apps/mobile/store/video/`，封面在同目录的 `covers/`。

## 一、发之前要准备好的

- [x] **旁白和配乐**（2026-11-28 完成）：所有 YouTube / 社交媒体版视频都有 Zephyr 旁白 + 代码合成的配乐（旁白响起时音乐自动压低），按旁白调过节奏，响度约 -14 LUFS；封面已按新节奏重选。App Store 预览按设计不配声音；Folio 小短片只有配乐和音效
- [ ] App Store 链接（上架后才有）；上架前的帖子写「Coming soon to the App Store」
- [ ] 各平台的账号统一叫 **Askfolio**（handle 尽量都是 `@askfolio` 或 `@askfolio.app`），头像用 App 图标，简介用同一句：*Turn your notes into a tutor. Ask with sources, practice with an AI agent.*
- [ ] 一个落地页链接（网站首页，或者先用 App Store 链接），所有简介里放同一个
- [ ] 各平台都打开自动字幕（很多人静音刷视频；我们的画面本身有大标题，静音也看得懂）

## 二、平台和发什么

| 平台 | 发什么 | 用哪个视频文件 | 说明 |
|---|---|---|---|
| **YouTube**（主频道） | 完整版；模块视频一个播放列表「Askfolio features」；教程 H1–H3（`howto/`）一个播放列表「How to use Askfolio」，网站 Support 页也嵌这三条 | `youtube/askfolio-full-landscape-1920x1080.mp4`；`youtube/askfolio-{1-library-and-ask,2-learn,3-report-and-tutor,4-anywhere}-voice-1080x1920.mp4` | 完整版用横屏（电脑端没有黑边）；封面 `covers/askfolio-full-landscape-cover.png` |
| **YouTube Shorts** | 9 条短视频 + 完整版竖屏 | `shorts/askfolio-short-*-1080x1920.mp4`；`youtube/askfolio-full-portrait-1080x1920.mp4` | 竖屏 60 秒以内的会自动进 Shorts |
| **TikTok** | 9 条短视频 + 完整版竖屏 | 同上 | 年轻学生最多的地方；文案最短，多用话题标签 |
| **Instagram Reels**（同步到 Threads） | 9 条短视频 + 完整版竖屏；再发一组商店截图做轮播帖 | 同上；截图 `apps/mobile/store/screenshots/en-v2/` | Reels 封面要单独选：用 `covers/` 里对应的那张 |
| **X (Twitter)** | 上架当天发完整版并置顶；之后每条短视频一条帖子，回复里串成一个 thread | 完整版横屏；短视频 | 置顶帖放 App Store 链接 |
| **LinkedIn** | 上架当天发完整版 + 一段「我怎么做出来的」（RAG、LangGraph agent） | 完整版横屏 | 这里看的人在意技术和产品思路，不只是功能 |
| **Product Hunt** | 上架当天发布（太平洋时间 00:01） | 视频填完整版的 YouTube 链接；图库用商店截图 en-v2（6 张） | 周二到周四发最好；当天在评论里回答每一个问题 |
| **Reddit** | 学习类和做产品的社区各发一次 | 完整版竖屏或 S3 | 先看各个版的规则，很多版禁止自我推广；用「我做了这个，想听听意见」的口气，不要像广告 |

不做的：国内平台（小红书、B 站、抖音）等国内区上架以后再说；Facebook 主页先不开，Instagram 够了。

## 二之二、视频总清单（文件、封面、发在哪）

文件都在 `apps/mobile/store/video/`，封面都在 `apps/mobile/store/video/covers/`（1080×1920，完整版横屏的是 1920×1080）。每条的标题和文案见第四节。

**上传时封面怎么用**
- **YouTube（含 Shorts）**：在「自定义缩略图」上传对应的封面 PNG（YouTube 要求 2 MB 以内：上传前转成 JPG，`ffmpeg -i x.png -q:v 3 x.jpg`）。竖屏视频的缩略图会被裁成横的，所以竖屏视频在 YouTube 上就用视频里选帧，或者用同一张 PNG 让它自己裁
- **TikTok**：发布页「Select cover」→ 在视频里拖到封面那一秒（下表「封面是哪一帧」），或者上传封面图
- **Instagram Reels**：「Edit cover」→「Add from camera roll」上传封面图；顺带勾上「Show in profile grid」，网格里显示的就是它
- **X / LinkedIn**：没有封面设置，会用第一帧（片头的 Folio），不用管
- **App Store 预览视频**：在 App Store Connect 里拖到「海报帧」那一秒（见下面 App Store 那一节）

| # | 视频 | 文件 | 封面 | 封面是哪一帧 | 发在哪 |
|---|---|---|---|---|---|
| F1 | 完整版（横屏） | `youtube/askfolio-full-landscape-1920x1080.mp4` | `askfolio-full-landscape-cover.png` | Meet Askfolio | YouTube 主视频、X、LinkedIn、Product Hunt |
| F2 | 完整版（竖屏） | `youtube/askfolio-full-portrait-1080x1920.mp4` | `askfolio-full-portrait-cover.png` | Meet Askfolio | Shorts、TikTok、Reels、Reddit |
| S1 | Answers with sources | `shorts/askfolio-short-1-sources-1080x1920.mp4` | `askfolio-short-1-sources-cover.png` | 带出处角标的回答 | Shorts、TikTok、Reels、X |
| S2 | How Folio finds the answer | `shorts/askfolio-short-2-how-it-finds-1080x1920.mp4` | `askfolio-short-2-how-it-finds-cover.png` | 带角标的回答卡片 + 被选中的两节 | 同上 |
| S3 | How Folio writes your questions | `shorts/askfolio-short-3-questions-1080x1920.mp4` | `askfolio-short-3-questions-cover.png` | 绿色「That's the missing piece.」+ 机器人笑眼 | 同上；Reddit r/LangChain |
| S4 | Explain it in your own words | `shorts/askfolio-short-4-explain-1080x1920.mp4` | `askfolio-short-4-explain-cover.png` | 讲解题的批改结果 + 原文 | 同上 |
| S5 | Flashcards | `shorts/askfolio-short-5-flashcards-1080x1920.mp4` | `askfolio-short-5-flashcards-cover.png` | 「Perfect round!」彩蛋 | 同上 |
| S6 | Level up to a gold star | `shorts/askfolio-short-6-level-up-1080x1920.mp4` | `askfolio-short-6-level-up-cover.png` | 各节的等级（熟悉 / 金星） | 同上 |
| S7 | Your study report | `shorts/askfolio-short-7-report-1080x1920.mp4` | `askfolio-short-7-report-cover.png` | Folio 的点评 + 下一步 | 同上 |
| S8 | A tutor that adapts | `shorts/askfolio-short-8-tutor-1080x1920.mp4` | `askfolio-short-8-tutor-cover.png` | 机器人在分叉处选路 | 同上；Reddit r/LangChain |
| S9 | Day and night, iPhone and iPad | `shorts/askfolio-short-9-anywhere-1080x1920.mp4` | `askfolio-short-9-anywhere-cover.png` | iPhone 浅色 + iPad 深色 | 同上 |
| M1 | 模块 1：建库和提问 | `youtube/askfolio-1-library-and-ask-voice-1080x1920.mp4` | `askfolio-1-library-and-ask-cover.png` | 带出处的回答 | YouTube 播放列表「Askfolio features」 |
| M2 | 模块 2：学习 | `youtube/askfolio-2-learn-voice-1080x1920.mp4` | `askfolio-2-learn-cover.png` | 讲解题批改 | 同上 |
| M3 | 模块 3：报告和辅导 | `youtube/askfolio-3-report-and-tutor-voice-1080x1920.mp4` | `askfolio-3-report-and-tutor-cover.png` | 学习报告 | 同上 |
| M4 | 模块 4：白天黑夜、iPhone 和 iPad | `youtube/askfolio-4-anywhere-voice-1080x1920.mp4` | `askfolio-4-anywhere-cover.png` | iPhone 浅色 + iPad 深色 | 同上 |
| P | 主宣传片（旁白版） | `youtube/askfolio-promo-voice-1080x1920.mp4` | `askfolio-promo-cover.png` | 讲解题 +「That's the missing piece.」卡片 | 备用（完整版之前的短版，30 秒左右的广告位用） |
| H1 | How to: use your own AI model | `howto/askfolio-howto-1-own-model-1080x1920.mp4` | `askfolio-howto-1-own-model-cover.png` | 「3 · Paste your API key」 | YouTube 播放列表「How to use Askfolio」、网站 Support 页 |
| H2 | How to: set your preferences | `howto/askfolio-howto-2-preferences-1080x1920.mp4` | `askfolio-howto-2-preferences-cover.png` | 「Question types」 | 同上 |
| H3 | How to: 3 ways to add your notes | `howto/askfolio-howto-3-add-notes-1080x1920.mp4` | `askfolio-howto-3-add-notes-cover.png` | 「2 · Scan pages」，课本照片和认出的文字 | 同上 |

| C1–C49 | Folio 小短片（49 部） | `films/folio-*-1080x1920.mp4` | `folio-*-cover.png` | 见下面「Folio 小短片清单」 | Shorts、TikTok、Reels、X |

| K1–K12 | 营销视频（首发价倒计时 + 季节节点 + 圣诞系列） | `marketing/askfolio-*-1080x1920.mp4` | `askfolio-*-cover.png` | 见下面「营销视频清单」 | Shorts、TikTok、Reels、X；K1、K5 也发 Instagram Stories |

**App Store 预览视频**（App Store Connect → 版本页 → App 预览，iPhone 6.9 英寸，886×1920，不接片头，15–30 秒，最多 3 条）：

| 顺序 | 文件 | 海报帧（在 App Store Connect 里拖到） |
|---|---|---|
| 1 | `askfolio-app-preview-886x1920.mp4`（主宣传片） | 讲解题 +「That's the missing piece.」卡片（约 17.5 秒） |
| 2 | `askfolio-2-learn-app-preview-886x1920.mp4` | 讲解题批改（约 11 秒） |
| 3 | `askfolio-1-library-and-ask-app-preview-886x1920.mp4` | 带出处的回答（约 19 秒） |

（模块 3、4 的 App Store 版也做好了，名额只有 3 条，先放上面这三条；上架后可以按转化率换。）

## 三、发布节奏和日历

### 频率（为什么这样排）

| 阶段 | 时间 | 短视频平台（TikTok、Reels、Shorts、X） | 说明 |
|---|---|---|---|
| 预热 | D-7 到 D-1 | 2 条（D-7、D-3） | 还没有 App Store 链接，文案写「Coming soon」 |
| 上架首月 | D 到 D+28 | **每天 1 条**（D 日 2 条） | 新账号在 TikTok / Reels 上靠稳定的日更起量；功能短视频（S）、小短片（C）、营销视频（K）交替，避免连着几天都是功能介绍 |
| 日常 | D+29 起，约两个月 | **每 2 天 1 条**小短片 + 每周 1 条「回放」（把数据最好的 S 或 C 再发一次，换个标题） | 小短片还剩 26 部不带季节的，两个月刚好发完；之后看数据决定要不要再做新的 |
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
| 19:00 | TikTok / Reels / Shorts / X 发 **K1 Launch Price**，在 TikTok 和 Instagram 主页**置顶**（置顶到 D+28 涨价那天换成 F2） |
| 全天 | 回复 Product Hunt、Reddit、各平台的每一条评论 |

### 逐日日历

| 日 | 发什么 | 类型 |
|---|---|---|
| D-7 | S3 How Folio writes your questions（预热版文案） | S |
| D-3 | S1 Answers with sources（预热版文案） | S |
| **D** | F2 完整版竖屏（12:00）+ K1 Launch Price（19:00）；其他平台见上面「D 日逐小时」 | F / K |
| D+1 | C1 Paper Plane | C |
| D+2 | S4 Explain it in your own words | S |
| D+3 | C2 Highlighter | C |
| D+4 | S5 Flashcards | S |
| D+5 | C3 2 a.m. | C |
| D+6 | S2 How Folio finds the answer | S |
| D+7 | K2 Less Than a Latte | K |
| D+8 | S8 A tutor that adapts | S |
| D+9 | C4 Copycat 🤖 | C |
| D+10 | S7 Your study report | S |
| D+11 | C5 Snooze | C |
| D+12 | S6 Level up to a gold star | S |
| D+13 | C6 Letter Rain | C |
| D+14 | K3 Pay Once | K |
| D+15 | S9 Day and night, iPhone and iPad | S |
| D+16 | C8 Gold Star | C |
| D+17 | C13 Chef Bot 🤖 | C |
| D+18 | C9 Fishing | C |
| D+19 | C16 Hide & Seek 🤖 | C |
| D+20 | C10 Bookworm | C |
| D+21 | K4 7 Days Left（+ Stories 倒计时贴纸） | K |
| D+22 | C11 Paper Boat | C |
| D+23 | C39 Detective 🤖 | C |
| D+24 | C14 Domino | C |
| D+25 | C38 Snap（拍照上传） | C |
| D+26 | C15 Balloon | C |
| D+27 | **K5 Last Day**（19:00；当天 9:00 ET 先发一条 Stories 提醒） | K |
| D+28 | 涨到 2.99（苹果自动改）；发 C20 Rocket；TikTok / Instagram 置顶换成 F2；App Store 宣传文本换回原文 | C |
| D+30 起每 2 天 | C18 Juggle → C19 Sticky Notes → C21 Library Night → C22 Puzzle → C23 Seesaw 🤖 → C24 Typewriter → C25 Garden → C26 Treasure Map → C27 Recharge 🤖 → C28 Constellation 🤖 → C29 Kite → C30 Skateboard → C31 Ice Cream → C32 Magic Hat 🤖 → C34 Bubble Wrap → C35 Laundry → C36 Dance Party 🤖 → C40 Paper Toss → C42 Cat Nap → C43 Piano → C44 Hourglass → C45 Chalkboard 🤖 → C46 Roller Coaster → C47 Fireflies → C48 Pen Pals 🤖 → C49 Campfire 🤖（共 26 条，到 D+80） | C |
| 每周日（D+35 起） | 回放：数据最好的一条 S 或 C 再发一次，换一个标题（标题用「Part 2」或换个问法，不要原样重复） | S / C |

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

### 完整版（YouTube 主视频）

- **标题**：Askfolio: Turn Your Notes Into a Tutor (AI Study App for iPhone & iPad)
- **简介**：
  > Read it three times and still forget it? Askfolio turns your notes into a tutor.
  > 📄 Add PDFs, Word docs, a photo of a page, or a link to any web page
  > 💬 Ask anything: every answer cites the exact passage
  > 🤖 Practice with an AI agent that writes questions from your notes, checks your answers, and follows up on what you missed
  > 📈 Watch every section level up to a gold star
  > 🧠 Folio remembers your goals, how you like to learn, and the spots you keep slipping on
  > 🎙️ Ask out loud, and study on iPhone, iPad, or the web
  > Available on the App Store: <App Store 链接>
  >
  > 00:00 Intro · 00:12 Add your notes · 00:27 Ask with sources · 00:38 Practice with an AI agent · 01:00 Progress and memory · 01:17 Voice, iPhone, iPad and web

  章节时间按 2026-11-29 重做的 95 秒版本。YouTube 要求每章至少 10 秒，所以「登场」并进开头，「记住你」并进进度，「语音」和「多端」合成一章。

### 完整版（竖屏，TikTok / Reels / Shorts）

> Read it three times and still forget it? 😵‍💫 Let your notes quiz you instead. Askfolio turns PDFs, docs and photos of your textbook into a tutor 📚✨ #studytok #studytips #AIstudy

### 预热版文案（D-7、D-3：还没有 App Store 链接）

| 日 | 视频 | 文案（TikTok / Reels / X） | 标题（Shorts） |
|---|---|---|---|
| D-7 | S3 | Your notes are about to become a quiz master 🤖 An AI agent that writes the question, checks your answer, and follows up on what you missed. Coming soon to the App Store. #studytok #AIstudy #comingsoon | Coming soon: an AI that quizzes you on your own notes |
| D-3 | S1 | 3 days. 📚 Ask your notes anything, and every answer shows the exact passage it came from. Askfolio is coming to iPhone and iPad. #studytips #AIstudy #comingsoon | Coming soon: answers with sources |

### Instagram 截图轮播（D 日 12:00）

图用 `apps/mobile/store/screenshots/en-v2/` 的 6 张，按商店页的顺序。文案：

> Meet Askfolio 📚 Swipe to see how it works:
> 1️⃣ Add PDFs, docs or a photo of a page
> 2️⃣ Ask anything, with the exact source
> 3️⃣ Practice with an AI agent that writes your questions
> 4️⃣ Watch every section level up
> Launch price $0.99 for the first 4 weeks (US price). Link in bio.
> #studytok #studyapp #AIstudy

### Instagram Stories（K4、K5）

- **K4 7 Days Left（D+21）**：转发 Reel 后加「倒计时」贴纸（Countdown），名字填 *$0.99 ends*，时间设到 D+27 23:59 ET；再加一个「链接」贴纸指向 App Store
- **K5 Last Day（D+27）**：早上 9:00 ET 先发一张图（K5 的封面）+ 文字 *Last day at $0.99 ⏳ Tomorrow it's $2.99* + 链接贴纸；19:00 Reel 发出后再转发一次

### X 怎么串

D 日 09:00 那条置顶帖（见下面「X 上架当天」）是主帖；之后每天的视频都**回复在这条主帖下面**，串成一个 thread（文案用短视频那一栏，去掉话题标签），这样点进主页的人能一路往下看。K1–K5 例外：单独发、不回复在 thread 里（价格信息要让人一眼看到）。

### 9 条短视频

| # | 视频 | 标题（YouTube Shorts） | 文案（TikTok / Reels / X 通用，X 去掉标签） |
|---|---|---|---|
| S1 | Answers with sources | Every answer shows its source | No more "trust me bro" answers. Ask your notes anything and tap the number to see the exact passage 🔍 #studytips #AIstudy |
| S2 | How Folio finds the answer | How AI finds answers in your notes | How does it know? It splits your notes into sections, picks the ones that match, and answers only from those, with citations 🧩 #AI #RAG #studytok |
| S3 | How Folio writes your questions | An AI agent that writes your quiz | Your notes, now a quiz master 🤖 It writes the question, checks what you got, and follows up on the part you missed. #studytok #AIstudy #examprep |
| S4 | Explain it in your own words | Explain it, and get real feedback | Multiple choice is easy. Explaining is learning. Write it your way and Folio tells you exactly what's missing ✍️ #studytips #feynmantechnique |
| S5 | Flashcards | Flashcards that throw you a party | Flip, rate, repeat 🃏 Get them all right and Folio throws a little party 🪩 #flashcards #studytok |
| S6 | Level up to a gold star | Watch your notes level up | New → familiar → gold star ⭐ See every section of your notes level up as you practice. #studymotivation #studytok |
| S7 | Your study report | Know what you actually know | Stop guessing what to review. Your study report shows what you've mastered and what to focus on next 📊 #examprep #studytips |
| S8 | A tutor that adapts | A tutor that adapts to you | It reads your report, sets goals from your weak spots, then decides: explain first, or ask? 🎯 Every goal, checked off. #AIstudy #studytok |
| S9 | Day and night, iPhone and iPad | Study by day… or by night | Bright for the library, dark for 2 a.m. cram sessions 🌙 One library on your iPhone and iPad. #studywithme #darkmode |

### 营销视频清单（K1–K12：按时间节点发，12–13 秒，有配乐和音效，没有旁白）

文件在 `apps/mobile/store/video/marketing/`，封面在 `covers/`，**名字一一对应**：`marketing/askfolio-<名字>-1080x1920.mp4` ↔ `covers/askfolio-<名字>-cover.png`。

价格都按 `docs/release/pricing.md` 定下来的：**首发 0.99 美元，上线第 4 周涨到 2.99 美元，买断、没有订阅**。注意：
- 画面里写的是美元价格。其他国家和地区苹果按汇率换成当地价格，所以文案末尾带一句「US price」
- K4、K5 一定要在价格表里那次涨价**之前**发；如果上线后决定推迟涨价，这两条也跟着推迟（不然就成了虚假的「最后一天」）
- K6–K8 不写价格，每年都能再发

| # | 名字 | 片名 | 讲了什么 | 什么时候发 | 标题（YouTube Shorts） | 文案（TikTok / Reels / X 通用，X 去掉话题标签） |
|---|---|---|---|---|---|---|
| K1 | `launch-price` | Launch Price | 礼物盒蹦三下，盖子一弹 Folio 跳出来，价签荡进来：~~$2.99~~ $0.99 | D 日 | Askfolio is here! $0.99 launch price 🎁 | Surprise! 🎁 Askfolio just launched, and for the first 4 weeks it's only $0.99. Pay once, no subscription. Then it goes to $2.99. (US price) #studytok #AIstudy #newapp |
| K2 | `less-than-a-latte` | Less Than a Latte | 左边一杯拿铁两口喝光（9:00 am · gone），右边 Folio 的闪卡一天天攒到第 30 天 | D+7 | Less than a latte ☕ | One latte lasts an hour. ☕ Askfolio lasts all semester. Launch price $0.99, pay once. (US price) #studytips #studentlife #studytok |
| K3 | `pay-once` | Pay Once | 「Renew?」「Monthly fee?」的弹窗围上来，Folio 跳起来盖一个「PAY ONCE」章，弹窗全变成星星 | D+14 | No subscription. Ever. ✅ | Tired of "renew?" and "upgrade now!"? 😵‍💫 Askfolio is pay once, yours to keep. Launch price $0.99. (US price) #nosubscription #studytok #AIstudy |
| K4 | `7-days-left` | 7 Days Left | 日历从 28 哗哗翻到 7；Folio 牵着 $0.99 的小气球，旁边 $2.99 的大气球越吹越大 | D+21 | 7 days left at $0.99 ⏳ | The $0.99 launch price ends in 7 days. 🎈 After that it's $2.99. Grab it while it's small. (US price) #lastchance #studytok #studentdeals |
| K5 | `last-day` | Last Day | 写着 $0.99 的小店卷帘门在往下落，Folio 狂奔，最后一刻滑铲钻进去 | D+27（涨价前一天） | Last day at $0.99! 🏃 | Today's the last day at $0.99. 🏃💨 Tomorrow Askfolio is $2.99. Folio made it in. Will you? (US price) #lastday #studytok #studentdeals |
| K6 | `back-to-school` | Back to School | 开学清单一条条打勾：铅笔、笔记本、零食……最后一项「Study buddy」，书包里探出机器人挥手 | 每年 8 月底–9 月初 | Back to school packing list 🎒 | Pencils ✓ Notebook ✓ Snacks ✓ Study buddy ✓ 🎒 Askfolio turns your notes into a tutor that quizzes you. #backtoschool #studytok #studytips |
| K7 | `finals-week` | Finals Week | 考卷越堆越高，Folio 转晕；机器人递来闪卡，一轮轮练完卷子越来越矮，Folio 安心睡着 | 每年期末前一两周 | Finals week survival 😵‍💫 | Finals week: 📚📚📚📚📚 With Askfolio's AI tutor quizzing you on your own notes, the pile gets smaller. Finals? Handled. #finalsweek #studytok #examprep |
| K8 | `new-year` | New Year | 夜空放烟花，Folio 和机器人一起蹦；新年愿望清单打勾：Read more / Ask more questions / Actually remember it | 每年 12 月 31 日–1 月 1 日 | New year, new notes 🎆 | New year's resolution: actually remember what you read. 🎆 Askfolio can help with that. #newyear #resolutions #studytok |
| K9 | `xmas-advent` | Study Advent | 降临节日历的门一扇扇打开：闪卡、星星、灯泡、书、靶心……第 24 扇门蹦出戴圣诞帽的机器人 | 12 月 1 日 | Study advent calendar 🎄 | Behind every door: one little thing to learn. 🎄 Door 24 is our favorite. #adventcalendar #christmas #studytok |
| K10 | `xmas-tree` | Deck the Tree | Folio 和机器人用闪卡、星星装饰圣诞树；顶上的金星够不着，Folio 踩着机器人放上去，满树灯亮 | 12 月 10 日左右 | Deck the halls with flashcards 🎄 | Ornaments? Flashcards. Tree topper? A gold star. 🌟 Folio and its AI study buddy decked the halls. #christmastree #studytok #cozy |
| K11 | `xmas-winter-break` | Winter Break | 壁炉、热可可、窗外下雪；日历从假期第 1 天走到第 14 天，Folio 每天只翻几张闪卡；假期结束金星还在 | 12 月 20 日左右（多数学校放假那周） | How to not forget everything over break ❄️ | Two weeks off. Five minutes a day. ☕ Askfolio brings back the right cards at the right time, so it's all still there in January. #winterbreak #studytips #spacedrepetition |
| K12 | `xmas-secret-santa` | Secret Santa | Folio 和机器人交换礼物：机器人拆到一块电池（眼睛变爱心），Folio 拆到一张发光的「You've got this ✨」卡片 | 12 月 24 日 | Secret Santa, Folio edition 🎁 | Folio got its robot buddy a battery. 🔋 The robot got Folio… a little encouragement. ✨ Merry Christmas from Folio! #secretsanta #christmas #cute |

**圣诞系列 K9–K12 怎么发**（2026 年 12 月；以后每年都能再发）：
- 不写价格，所以上架前后都能发。**上架前**发的话，每条文案末尾加一句 *Askfolio is coming soon to the App Store.*；**上架后**加 *Link in bio.*
- 时间：K9、K10、K11 照常 19:00 ET；**K12 改在 12 月 24 日 11:00 ET**（平安夜晚上大家在过节，不刷手机）
- 如果正好落在上架首月的逐日日历里，按「季节节点」的规矩插队，那天的日常帖顺延
- 圣诞期间的小短片顺带挑冬天的：C17 Snowball、C3 2 a.m.、C47 Fireflies；元旦接 K8 New Year

**还可以考虑、但要先定价格策略的节点**（需要临时改价，见 `docs/release/pricing.md` 第二节「价格表」；画面做法可以沿用 K4 / K5 的倒计时）：
- **黑色星期五 / 网络星期一**（11 月底）：限时回到 0.99
- **期末季限时价**（12 月、5 月）：和 K7 配一条「这周 0.99」
- **大版本更新**（比如新的练习方式上线）：一条「What's new」，用新功能的录屏剪
- **真实的里程碑**（比如「1,000 位同学在用」）：只用 App Store Connect 里真实的数字

### Folio 小短片清单（C1–C49：不讲产品的小动画，11–14 秒，有配乐和音效，没有旁白）

文件都在 `apps/mobile/store/video/films/`，封面在 `apps/mobile/store/video/covers/`，**文件名和封面名一一对应**：`folio-<名字>-1080x1920.mp4` ↔ `folio-<名字>-cover.png`（下表「名字」一列）。

「建议顺序」和第三节的逐日日历一致。文案原则：像角色在说话，轻松可爱；第一句就让人想看下去。**有机器人的几部（C4、C13、C16、C23、C27、C28、C32、C36、C39、C45、C48、C49）文案里点明它是 Folio 的 AI 学习搭子（an AI agent）**，并顺带说它在 App 里真正做的事，只看画面的人才知道它是 agent。标题用在 YouTube Shorts，文案用在 TikTok / Reels / X（X 去掉话题标签）。

| # | 名字 | 片名 | 讲了什么 | 标题 | 文案 | 建议顺序 |
|---|---|---|---|---|---|---|
| C1 | `paper-plane` | Paper Plane | 把自己折成纸飞机，翻跟头撞进书堆，书落在头上 | Folio tried to fly ✈️ | Folio saw a paper plane and had an idea. A bad one. 💥 Try. Crash. Learn. #studytok #studymotivation #cute | D+1 |
| C2 | `highlighter` | Highlighter | 荧光笔画重点画上瘾，整页涂黄还画到 Folio 身上，Folio 变彩虹 | When the highlighter gets carried away | Highlight what matters. (Not everything.) 🖍️ Folio learned this the colorful way 🌈 #studytips #highlighter #studytok | D+3 |
| C3 | `2am` | 2 a.m. | 深夜复习睡着，闪卡当被子，z 变成字母，月亮眨眼 | 2 a.m. study session 🌙 | It's 2 a.m. The flashcards are winning. 😴 Sleep is studying too. #studywithme #latenightstudy #studytok | D+5 |
| C4 | `copycat` | Copycat 🤖 | 机器人学 Folio 的动作，转圈转晕栽倒，被扶起来，击掌 | Meet Folio's AI buddy 🤖 | Meet Folio's study buddy: a little AI agent that writes your quizzes and checks your answers. It copies everything Folio does. Almost everything. 🌀 Better together. #AI #studytok #cute | D+9 |
| C5 | `snooze` | Snooze | 闹钟一次比一次大，第三次把 Folio 吓出被窝 | Five more minutes? ⏰ | The alarm said get up. Folio said five more minutes. The alarm got bigger. 😱 #morningroutine #studytok #relatable | D+11（开学季再发） |
| C6 | `letter-rain` | Letter Rain | 字母雨从伞上弹开，收伞后字母落在身上被吸进去，发光 | It's raining letters 🔤 | Folio hid under an umbrella. Then it had a better idea. ☔✨ Let it sink in. #studytok #reading #cute | D+13 |
| C7 | `coffee` | Coffee | 一杯咖啡下肚，带残影满屏乱窜，然后趴倒睡着 | Folio had one coffee ☕ | One coffee. Zero chill. 🌀 Pace yourself, coffee is not a study plan. #studytok #coffee #relatable | 期末前（季节） |
| C8 | `gold-star` | Gold Star | 够不着金星，书搭成台阶一级级跳上去抱住它 | Just out of reach ⭐ | Too high to jump? Build your way up, one book at a time. 📚⭐ #studymotivation #studytok #goals | D+16 |
| C9 | `fishing` | Fishing | 钓上一条问号鱼，问号变成亮起来的灯泡 | Gone fishing for answers 🎣 | Folio went fishing and caught a question. Then the question turned into an idea. 💡 Curiosity bites. #curiosity #studytok #cute | D+18 |
| C10 | `bookworm` | Bookworm | 书虫在书里钻出一串小洞，Folio 从大洞里探出头 | A bookworm, literally 🐛 | Someone's been reading very closely. 🐛📖 Read between the lines. #bookworm #booktok #cute | D+20 |
| C11 | `paper-boat` | Paper Boat | 雨天把自己折成纸船，遇见小黄鸭，雨停出彩虹 | Rainy day? Become a boat ⛵ | Rainy day, no problem. Folio folded into a boat and made a friend. 🦆🌈 Go with the flow. #rainyday #cute #studytok | D+22 |
| C12 | `pomodoro` | Pomodoro | 番茄钟 25 分钟专心看书，铃一响秒变海滩度假 5 分钟 | The Pomodoro glow-up 🍅 | 25 minutes of focus. 5 minutes of beach. 🍅🏖️ Folio takes its breaks very seriously. #pomodoro #studytips #productivity | 期末前（季节） |
| C13 | `chef-bot` | Chef Bot 🤖 | 机器人厨师把一长卷笔记切成一小节一小节，Folio 尝了一口 | Chef Bot is cooking 🔪 | Folio's AI agent turns a long, scary document into bite-sized sections, so every question comes from exactly one part of your notes. Chef's kiss. 🤌 #AI #studytok #studytips | D+17 |
| C14 | `domino` | Domino | 一推，一排闪卡像多米诺骨牌倒下，最后一张翻出 ✓ | One push is all it takes 🃏 | Start with one card. Watch what happens. ✅ One idea leads to another. #satisfying #flashcards #studytok | D+24 |
| C15 | `balloon` | Balloon | 想法一个接一个，Folio 鼓成气球飘上天，炸成彩纸，撑纸降落伞落地 | Too many ideas 🎈 | One idea, two ideas, three ideas… pop! 🎈🎉 Let your ideas fly. #creativity #cute #studytok | D+26 |
| C16 | `hide-and-seek` | Hide & Seek 🤖 | Folio 躲进一堆文件，机器人用扫描光一张张找，找到了 | You can't hide from this robot 🔍 | Folio hid in a pile of papers. Its AI agent found it anyway. 🔍 That's what it does in the app: it digs through your notes and finds the exact passage you need. #AI #studytok #cute | D+19 |
| C17 | `snowball` | Snowball | 推着小雪球越滚越大，粘满字母，爬上雪球顶 | Learning snowballs ☃️ | Start small. Keep rolling. Look what happened. ❄️🔤 #winter #studymotivation #studytok | 12 月（季节） |
| C18 | `juggle` | Juggle | 抛接的书越来越多，全砸下来，最后只顶一本 | Juggling five books at once 📚 | Folio tried to study five things at once. It did not go well. 📚💥 Focus wins. #studytips #multitasking #relatable | D+30 |
| C19 | `sticky-notes` | Sticky Notes | 一阵风把便签贴满 Folio，抖一抖，便签拼成爱心 | Covered in sticky notes 💛 | Too many sticky notes? Shake it off. 💛 Note to self: you've got this. #studymotivation #stickynotes #cute | D+32 |
| C20 | `rocket` | Rocket | 骑铅笔火箭上月球，插上书签旗 | Destination: the Moon 🚀 | Folio's pencil has one setting: moon. 🚀🌙 Aim high. #studymotivation #space #cute | D+28 |
| C21 | `library-night` | Library Night | 图书馆熄灯，书变成鸟飞出来，Folio 指挥它们排成 A | What books do at night 🌙 | When the library lights go out, the books spread their wings. 📚🕊️ #booktok #library #magic | D+34 |
| C22 | `puzzle` | Puzzle | 拼图缺最后一块，原来缺的就是 Folio 自己 | The missing piece 🧩 | The puzzle was missing one piece. Folio found it. It was Folio. 🧩💜 You're the missing piece. #wholesome #cute #studytok | D+36 |
| C23 | `seesaw` | Seesaw 🤖 | 厚书把 Folio 翘上天，机器人一张张放闪卡，直到平衡 | Finding the balance ⚖️ | A 1,000-page book vs. one tiny Folio. 😅 Its AI agent adds practice one card at a time until it's just right, like in the app, where it adjusts to how you're doing. ⚖️ #AI #studytips #studytok | D+38 |
| C24 | `typewriter` | Typewriter | 打字机打出「hello, folio!」，字母飞上天，Folio 认出自己的名字 | hello, folio! ⌨️ | Clack, clack, clack… ding! 🛎️ Every word counts. #typewriter #aesthetic #cute | D+40 |
| C25 | `garden` | Garden | 给花盆浇水，长出书页叶子，开出灯泡花 | Growing an idea 🌱 | Water it, wait for it, and watch your idea bloom. 🌱💡 Ideas grow. #growth #studymotivation #cute | D+42 |
| C26 | `treasure-map` | Treasure Map | 跟着地图虚线挖出宝箱，里面是金星 | X marks the spot 🗺️ | Folio followed the map all the way to the X. ⭐ Every note leads somewhere. #adventure #studymotivation #cute | D+44 |
| C27 | `recharge` | Recharge 🤖 | 机器人没电歪倒，Folio 给它插上电，充满后蹦起来 | Even robots need a break 🔋 | Folio's AI agent works hard: writing questions, checking answers, planning what's next. Even it needs to recharge sometimes. 🔋 So do you. #selfcare #AI #studytok | D+46 |
| C28 | `constellation` | Constellation 🤖 | 机器人把夜空里的星星一根根连起来，连成 Folio 形状的星座 | Connecting the dots ✨ | Scattered stars, one little robot, and a lot of lines. ✨ Folio's AI agent connects ideas from your notes into one big map. Connect the dots. #AI #space #studytok | D+48 |
| C29 | `kite` | Kite | 放闪卡风筝，大风把 Folio 也带上了天 | Up, up and away 🪁 | Folio just wanted to fly a kite. The kite had bigger plans. 🪁 Let curiosity lift you. #curiosity #cute #studytok | D+50 |
| C30 | `skateboard` | Skateboard | 尺子滑板冲坡，第一次摔个跟头晕乎乎，第二次稳稳落地 | First try: crash. Second try: ✨ | Folio fell off the first time. Then it tried again. 🛹 Practice the tricks. #skateboarding #studymotivation #cute | D+52 |
| C31 | `ice-cream` | Ice Cream | 冰淇淋球 A B C D E 越叠越高摇摇晃晃，最上面那球落在 Folio 头上 | Five scoops of knowledge 🍦 | A, B, C, D… E? 🍦 That last scoop had other plans. Knowledge stacks up. #icecream #cute #studytok | D+54 |
| C32 | `magic-hat` | Magic Hat 🤖 | Folio 变魔术，帽子里飞出铅笔、书、闪卡，最后蹦出来的是机器人 | Folio's best magic trick 🎩 | Pencil, book, flashcard… and for the grand finale: an AI agent that turns your notes into practice. 🎩✨ #magic #AI #studytok | D+56 |
| C33 | `popcorn` | Popcorn | 锅里的玉米粒爆成带字母的爆米花，最后炸出「POP QUIZ!」 | Pop quiz! 🍿 | Something's popping in the kitchen… 🍿 Surprise! It's a pop quiz. #popquiz #studytok #funny | 期中（季节） |
| C34 | `bubble-wrap` | Bubble Wrap | Folio 在气泡膜上一路踩过去，每踩破一个泡冒一颗小星星 | The most satisfying study break 🫧 | Pop. Pop. Pop pop pop. 🫧 Small wins add up. #satisfying #asmr #studytok | D+58 |
| C35 | `laundry` | Laundry | 皱巴巴的纸团丢进洗衣机转一圈，出来变成一叠整齐的闪卡 | Messy notes? Wash them 🧺 | Crumpled notes in, neat flashcards out. 🧺✨ From messy to neat. #studytips #organization #cute | D+60 |
| C36 | `dance-party` | Dance Party 🤖 | 迪斯科球亮起，Folio 和机器人一起跳舞，机器人的面罩变成音乐跳动条 | Study break dance party 🪩 | When the round is done, Folio and its AI study buddy hit the dance floor. 🪩 Study hard. Dance harder. #dance #AI #studytok | D+62 |
| C37 | `surf` | Surf | Folio 在一页卷起来的书页浪上冲浪，冲上浪尖翻一圈 | Surfing a wave of pages 🏄 | Some waves are made of water. This one's made of pages. 🏄 Ride the wave. #surfing #booktok #cute | 6–7 月（季节） |
| C38 | `snap` | Snap | 拿相机拍下课本一页，照片飞进手机，变成整齐的文字（拍照上传） | Snap a page, get notes 📸 | Click! 📸 Folio snapped a textbook page, and it landed in the app as clean, searchable notes. Snap it. Learn it. #studyhacks #studytips #studytok | D+25 |
| C39 | `detective` | Detective 🤖 | 机器人侦探拿放大镜检查 Folio 的答案，找到缺的那块，补进去 | Detective Bot is on the case 🔍 | Something's missing from Folio's answer… 🕵️ Its AI agent checks what you wrote against your notes and finds exactly what you left out. #AI #studytok #detective | D+23 |
| C40 | `paper-toss` | Paper Toss | 把纸团扔进废纸篓，没进、没进，第三次 SWISH! | Third time's the charm 🗑️ | Miss. Miss. SWISH! 🏀 Third time's the charm. #trickshot #studytok #relatable | D+64 |
| C41 | `sandcastle` | Sandcastle | 用书形的沙块堆城堡，浪冲掉了，再堆一座更高的插上旗 | Build it again. Better 🏰 | The wave took Folio's castle. So Folio built a bigger one. 🏰🌊 #resilience #studymotivation #cute | 6–7 月（季节） |
| C42 | `cat-nap` | Cat Nap | 猫趴在 Folio 的笔记上不走，Folio 扔出毛线球把它引开 | When the cat sits on your notes 🐈 | Every student knows this problem. 🐈 Folio has a solution: yarn. Distractions? Roll with it. #catsoftiktok #studytok #relatable | D+66 |
| C43 | `piano` | Piano | Folio 在一级级升高的琴键上跳，弹出一串音阶，音符变成星星 | Playing the scale, one step at a time 🎹 | Do, re, mi… ⭐ Step by step, note by note. #piano #music #cute | D+68 |
| C44 | `hourglass` | Hourglass | 沙漏流完 Folio 就翻过来，一次比一次快 | Flip, flip, flip ⏳ | The first flip is slow. By the fifth, Folio's a pro. ⏳ Practice makes it easy. #practice #studymotivation #cute | D+70 |
| C45 | `chalkboard` | Chalkboard 🤖 | 机器人在黑板上写「?」，Folio 跳上去写「!」，机器人眼睛变爱心 | Question, meet answer ❓❗ | Folio's AI agent writes the question. Folio writes the answer. 💜 Every question has an answer. #AI #studytok #teacher | D+72 |
| C46 | `roller-coaster` | Roller Coaster | Folio 坐在「学习曲线」过山车上上上下下，最后冲到最高点 | Riding the learning curve 🎢 | Up, down, up, down… and then the top. 🎢 Ups and downs are part of it. #learningcurve #studymotivation #studytok | D+74 |
| C47 | `fireflies` | Fireflies | 夜里用罐子收集发光的萤火虫字母，罐子变成台灯照着书 | A jar full of little lights ✨ | Folio collected little lights all night… and built a reading lamp. 🌙✨ #cozy #night #booktok | D+76 |
| C48 | `pen-pals` | Pen Pals 🤖 | Folio 把纸飞机飞给机器人，机器人读完回一架，里面是一颗金星 | Pen pals ✉️ | Folio sends an answer. Its AI agent reads it, checks it, and sends back… a gold star. ⭐ Write back. It's worth it. #AI #studytok #cute | D+78 |
| C49 | `campfire` | Campfire 🤖 | 机器人用眼睛的光点着篝火，两个一起烤星星形状的棉花糖 | Campfire with my AI buddy 🔥 | Folio and its AI study buddy, toasting star-shaped marshmallows. 🔥⭐ Best study buddies. #camping #AI #cozy | D+80 |

### 模块视频（YouTube 播放列表「Askfolio features」）

播放列表简介：*A closer look at each part of Askfolio: your library, practice, and the study report.*

| # | 标题 | 简介 |
|---|---|---|
| M1 | Askfolio: Build a Library and Ask With Sources | Create a library, add your notes, and ask anything. Every answer comes only from your documents, and you can tap a citation to see the exact passage. <App Store 链接> |
| M2 | Askfolio: Learn Your Notes, One Section at a Time | Folio writes fresh questions from each section: quick checks, explain-it-in-your-own-words, and flashcards. Get them all right and Folio throws a little party. <App Store 链接> |
| M3 | Askfolio: Your Study Report and an AI Tutor That Adapts | See what you know at a glance, then practice from your report. An AI tutor sets goals from your weak spots and decides what to explain or ask next. <App Store 链接> |
| M4 | Askfolio: Study by Day or by Night, on iPhone and iPad | Light and dark mode, and one library across your iPhone and iPad. <App Store 链接> |

### 教程 H1–H3（YouTube 播放列表「How to use Askfolio」、网站 Support 页）

播放列表简介：*Short how-tos for the things people look for most. Under 40 seconds each.*

教程是给已经在用的人看的：标题直接写「怎么做」，简介按步骤写，方便搜索（「askfolio api key」「askfolio settings」这类）。

| # | 标题 | 简介 |
|---|---|---|
| H1 | How to Use Your Own AI Model in Askfolio | When your free answers run out, Askfolio can use your own API key. 1) Open Me → Model & usage. 2) Pick a provider and a model: OpenAI, Anthropic Claude, Google Gemini, DeepSeek, Qwen or OpenRouter. 3) Paste your API key and tap Save & verify. Your key is stored encrypted, and only its last 4 characters are ever shown. |
| H2 | How to Set Your Preferences in Askfolio | Tap the slider on the Learn tab (or Me → Preferences). Choose answer length, question types (auto, quick check, explain it, flashcards), questions per round, and whether Folio asks a follow-up when you miss a point. You can also see, edit or delete what Folio remembers about you. Applies to every library. |
| H3 | 3 Ways to Add Notes to Askfolio | 1) Upload a file: PDF, Word, Markdown or plain text. 2) Scan pages: snap a textbook page or handout, then check the text against the photo. 3) From a web page: paste a link to an article or docs page. Folio reads them all, ready for questions and practice. |

网站 Support 页：三条按 H3 → H2 → H1 的顺序嵌入（新用户最先需要的是怎么加笔记），每条上面一句标题，下面放简介里的步骤文字（不看视频也能照着做）。

### X 上架当天（置顶）

> Askfolio is live on the App Store 🎉
> Turn your notes into a tutor:
> 📄 PDFs, Word docs, photos of your textbook
> 💬 Answers that cite the exact passage
> 🤖 An AI agent that quizzes you and follows up on what you missed
> <App Store 链接>

### LinkedIn 上架当天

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
