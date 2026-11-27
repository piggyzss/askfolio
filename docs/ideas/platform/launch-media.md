# 媒体发布计划：上架前后发什么、发在哪、配什么文案

> 状态：计划（2026-11-27）。先上海外区，所以发布平台和文案都面向海外（英文）。时间线以 **D 日 = App Store 上架当天** 倒推和顺推，上架日期定了再换成具体日期。
> 视频清单和做法见 [宣传视频策划](promo-videos.md)；文件都在 `apps/mobile/store/video/`，封面在同目录的 `covers/`。

## 一、发之前要准备好的

- [ ] **新旁白配完**：短视频 S1–S8 和完整版现在是无声版，旁白生成后原地替换，**替换完再发**（S9、主宣传片、模块视频已经有旁白）
- [ ] App Store 链接（上架后才有）；上架前的帖子写「Coming soon to the App Store」
- [ ] 各平台的账号统一叫 **Askfolio**（handle 尽量都是 `@askfolio` 或 `@askfolio.app`），头像用 App 图标，简介用同一句：*Turn your notes into a tutor. Ask with sources, practice with an AI agent.*
- [ ] 一个落地页链接（网站首页，或者先用 App Store 链接），所有简介里放同一个
- [ ] 各平台都打开自动字幕（很多人静音刷视频；我们的画面本身有大标题，静音也看得懂）

## 二、平台和发什么

| 平台 | 发什么 | 用哪个视频文件 | 说明 |
|---|---|---|---|
| **YouTube**（主频道） | 完整版；模块视频建一个播放列表「How to use Askfolio」 | `youtube/askfolio-full-landscape-1920x1080.mp4`；`youtube/askfolio-{1-library-and-ask,2-learn,3-report-and-tutor,4-anywhere}-voice-1080x1920.mp4` | 完整版用横屏（电脑端没有黑边）；封面 `covers/askfolio-full-landscape-cover.png` |
| **YouTube Shorts** | 9 条短视频 + 完整版竖屏 | `shorts/askfolio-short-*-1080x1920.mp4`；`youtube/askfolio-full-portrait-1080x1920.mp4` | 竖屏 60 秒以内的会自动进 Shorts |
| **TikTok** | 9 条短视频 + 完整版竖屏 | 同上 | 年轻学生最多的地方；文案最短，多用话题标签 |
| **Instagram Reels**（同步到 Threads） | 9 条短视频 + 完整版竖屏；再发一组商店截图做轮播帖 | 同上；截图 `apps/mobile/store/screenshots/en-v2/` | Reels 封面要单独选：用 `covers/` 里对应的那张 |
| **X (Twitter)** | 上架当天发完整版并置顶；之后每条短视频一条帖子，回复里串成一个 thread | 完整版横屏；短视频 | 置顶帖放 App Store 链接 |
| **LinkedIn** | 上架当天发完整版 + 一段「我怎么做出来的」（RAG、LangGraph agent） | 完整版横屏 | 这里看的人在意技术和产品思路，不只是功能 |
| **Product Hunt** | 上架当天发布（太平洋时间 00:01） | 视频填完整版的 YouTube 链接；图库用商店截图 en-v2（6 张） | 周二到周四发最好；当天在评论里回答每一个问题 |
| **Reddit** | 学习类和做产品的社区各发一次 | 完整版竖屏或 S3 | 先看各个版的规则，很多版禁止自我推广；用「我做了这个，想听听意见」的口气，不要像广告 |

不做的：国内平台（小红书、B 站、抖音）等国内区上架以后再说；Facebook 主页先不开，Instagram 够了。

## 三、时间线

| 时间 | 发什么 | 平台 |
|---|---|---|
| D-7 | **S3 How Folio writes your questions**（最能体现 agent 的一条，做预热）+「Coming soon」 | TikTok、Reels、Shorts、X |
| D-3 | **S1 Answers with sources** | TikTok、Reels、Shorts、X |
| **D 日** | **完整版**（YouTube 首映）；Product Hunt 发布；X 置顶；LinkedIn 长帖；Reddit；Instagram 截图轮播；模块视频播放列表一次传齐 | 全部 |
| D+2 | **S4 Explain it in your own words** | TikTok、Reels、Shorts、X |
| D+4 | **S5 Flashcards**（结尾有全对彩蛋，最有趣的一条） | 同上 |
| D+6 | **S2 How Folio finds the answer** | 同上 |
| D+8 | **S8 A tutor that adapts** | 同上 |
| D+10 | **S7 Your study report** | 同上 |
| D+12 | **S6 Level up to a gold star** | 同上 |
| D+14 | **S9 Day and night, iPhone and iPad** | 同上 |
| D+15 起 | 看哪条数据最好（完播率、收藏），用它的写法再剪新的；考试季（期中、期末前）把 S1、S3、S5 再推一次 | — |

**几点发**：TikTok 和 Reels 在美国东部时间晚上 6–9 点（学生放学后）；YouTube 和 LinkedIn 在工作日上午；Product Hunt 固定太平洋时间 00:01。一条短视频在几个平台同一天发，文案按平台改长短。

## 四、文案

原则：第一句就说清这条视频讲什么功能；一句一个亮点；不写价格；不夸大（只有一个 agent，不说「多智能体」；回答只来自你的文档，不说「永远不会错」）。

### 品牌通用

- **一句话**：Turn your notes into a tutor.
- **简介（各平台 bio）**：Upload your notes. Ask with sources. Practice with an AI agent that writes the questions. 📚
- **常用标签**：`#studytok` `#studytips` `#studywithme` `#AIstudy` `#studyapp` `#examprep` `#notes`（技术向加 `#RAG` `#LangGraph` `#buildinpublic`）

### 完整版（YouTube 主视频）

- **标题**：Askfolio: Turn Your Notes Into a Tutor (AI Study App for iPhone & iPad)
- **简介**：
  > Read it three times and still forget it? Askfolio turns your notes into a tutor.
  > 📄 Add PDFs, Word docs, or snap a photo of a page
  > 💬 Ask anything: every answer cites the exact passage
  > 🤖 Practice with an AI agent that writes questions from your notes, checks your answers, and follows up on what you missed
  > 📈 Watch every section level up to a gold star
  > Available on the App Store: <App Store 链接>
  >
  > 00:00 Intro · 00:05 Add your notes · 00:15 Ask with sources · 00:25 Practice with an AI agent · 00:45 Track your progress
  （章节时间等旁白配完、最后定长后再核对）

### 完整版（竖屏，TikTok / Reels / Shorts）

> Read it three times and still forget it? 😵‍💫 Let your notes quiz you instead. Askfolio turns PDFs, docs and photos of your textbook into a tutor 📚✨ #studytok #studytips #AIstudy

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
