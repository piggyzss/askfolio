# 视频清单：每条视频是什么、什么时候发、发在哪、配什么文案

> 2026-11-29 整理。**每条视频的信息以这里为准**；发布策略（为什么这样排、几点发、D 日逐小时）见 [`../ideas/platform/launch-media.md`](../ideas/platform/launch-media.md)，账号怎么分工、怎么避免限流见 [`social/social-accounts.md`](social/social-accounts.md)。
> 上架日 **D = 2026-12-08（周二）**，首发价到 **2027-01-12** 涨到 2.99（[`pricing.md`](pricing.md)）。时间都是**美国东部时间（ET）**：工作日 19:00、周末 11:00；北京时间加 13 小时（ET 19:00 = 北京第二天 8:00）。

文件都在 `apps/mobile/store/video/`，封面都在同目录的 `covers/`（竖屏 1080×1920，横屏完整版 1920×1080），**视频和封面名字一一对应**。

## 一、哪类视频发在哪（总表）

| 类型 | 有几条 | 性质 | 哪个账号 | 平台和形式 | 节奏 |
|---|---|---|---|---|---|
| **F 完整版** | 横、竖各 1 | 介绍（95 秒，有旁白） | 品牌号 + 个人号 | 横版：YouTube 长视频（首映）、个人号 X 置顶帖、LinkedIn 帖、Product Hunt、网站；竖版：TikTok / Reels / Shorts 短视频（主页置顶）、Reddit | 上架日一次，之后置顶 |
| **M 模块视频** | 4 | 详细讲解（有旁白） | 品牌号 | YouTube 播放列表「Askfolio features」（竖屏 3 分钟以内，YouTube 会当成 Shorts，也能放进播放列表） | 上架日一次传齐 |
| **H 教程** | 3 | 教用户怎么用 | 品牌号 | YouTube 播放列表「How to use Askfolio」；网站 Support 页嵌入 | 上架日一次传齐；不进信息流 |
| **S 功能短视频** | 9 | 一条讲一个功能（有旁白） | 品牌号；个人号 X | TikTok / Reels / Shorts 短视频；Reels 发完转 Stories；X 上回复在个人号的置顶上架帖下面，串成 thread | 首月隔天一条 |
| **K 营销视频** | 12 | 有时效：价格、节日（只有配乐） | 品牌号；个人号 X | TikTok / Reels / Shorts；X 单独发（不进 thread，价格要一眼看到）；K1、K4、K5 另发 Instagram Stories | 按日期 |
| **C Folio 小短片** | 49 | 好玩、不讲产品（只有配乐） | 品牌号 | TikTok / Reels / Shorts；X 可选（品牌号） | 首月和 S 交替，之后每 2 天 |
| P 主宣传片（旁白版） | 1 | 30 秒的短版介绍 | — | 备用：30 秒左右的广告位 | 不定期 |

**不要发的地方**：LinkedIn、Reddit、Product Hunt、Hacker News 不发 C 和 K；YouTube 长视频区不放 C。**介绍类（F、S）和好玩的（C）在同一个品牌号里大约一半一半**：C 负责吸引关注，S 负责让人下载，账号不会像广告号。

### 上传时封面怎么用

- **YouTube（含 Shorts）**：「自定义缩略图」上传对应的封面（2 MB 以内：先转 JPG，`ffmpeg -i x.png -q:v 3 x.jpg`）。竖屏视频的缩略图会被裁成横的：竖屏视频直接在视频里选帧，或者上传同一张让它自己裁
- **TikTok**：发布页「Select cover」→ 拖到下表「封面是哪一帧」那一秒，或者上传封面图
- **Instagram Reels**：「Edit cover」→「Add from camera roll」上传封面图；勾上「Show in profile grid」
- **X / LinkedIn**：没有封面设置，用第一帧（片头的 Folio）
- **App Store 预览视频**：在 App Store Connect 里拖到「海报帧」那一秒（第七节）

### 文案按平台怎么改

同一条视频在各平台**同一天、同一时间**发（同一个文件）。TikTok / Reels 用「文案」原文；YouTube Shorts 用「标题」做标题、文案做简介；X 用文案去掉话题标签，链接放第一条回复。

## 二、`youtube/`：完整版、模块视频、旁白版宣传片

### F1 完整版（横屏）· `youtube/askfolio-full-landscape-1920x1080.mp4`（95 秒）

- **内容**：品牌片头 → 痛点（Read it three times. Still forget it?）→ Meet Askfolio → 建库（上传 PDF / Word、拍照、网页导入）→ 提问看出处 → AI agent 出题、批改、追问 → 各节升级 → Folio 记住你 → 语音提问 → iPhone、iPad、网页 → 结尾
- **用途**：主介绍视频；网站落地页的宣传片也是它（缩到 1280 宽的 `tour.mp4`）
- **封面**：`askfolio-full-landscape-cover.png`（第 9 秒，Meet Askfolio，Folio 站在一摞纸上）
- **发布**：12/8 周二 09:00 ET（D 日）
  - **YouTube（品牌号）**：长视频，「首映（Premiere）」；见下面标题和简介
  - **X（个人号）**：原生上传视频，帖子置顶（文案见 `launch-media.md`「X 上架当天」）
  - **LinkedIn（个人号）**：原生上传视频 + 长帖（`launch-media.md`「LinkedIn 上架当天」）
  - **Product Hunt**：产品页的视频填 YouTube 链接（03:01 ET 上线时已经要有：提前一天把 YouTube 视频设成「不公开」拿到链接，09:00 再公开）
- **YouTube 标题**：Askfolio: Turn Your Notes Into a Tutor (AI Study App for iPhone & iPad)
- **YouTube 简介**：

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

  YouTube 要求每章至少 10 秒，所以「登场」并进开头，「记住你」并进进度，「语音」和「多端」合成一章。

### F2 完整版（竖屏）· `youtube/askfolio-full-portrait-1080x1920.mp4`（95 秒）

- **内容**：同 F1，竖屏版式
- **用途**：短视频平台的「介绍」；落地页首屏的循环短片 `hero-loop.mp4` 是从它里面裁的
- **封面**：`askfolio-full-portrait-cover.png`（第 9 秒，Meet Askfolio）
- **发布**：12/8 周二 12:00 ET，TikTok、Reels、Shorts（品牌号）；**1/12 涨价那天起在 TikTok、Instagram 主页置顶**（之前置顶的是 K1）；Reddit（个人号，D 日或之后一两天，见 `launch-media.md`「Reddit」）
- **文案（TikTok / Reels）**：Read it three times and still forget it? 😵‍💫 Let your notes quiz you instead. Askfolio turns PDFs, docs and photos of your textbook into a tutor 📚✨ #studytok #studytips #AIstudy
- **标题（Shorts）**：Read it three times and still forget it? Meet Askfolio
- 声明：有 AI 旁白，TikTok 打开「AI-generated content」，推广自己的产品打开「Content disclosure → Your brand」（见 `social/social-accounts.md`）

### M1–M4 模块视频（YouTube 播放列表「Askfolio features」，品牌号）

播放列表简介：*A closer look at each part of Askfolio: your library, practice, and the study report.*
**发布**：12/8 09:00 ET 和完整版一起传齐，之后不定期再发。**形式**：竖屏，YouTube 会自动当成 Shorts；加进播放列表，在完整版简介末尾也挂上播放列表链接。

| # | 文件 | 时长 | 内容 | 封面（哪一帧） | 标题 | 简介 |
|---|---|---|---|---|---|---|
| M1 | `youtube/askfolio-1-library-and-ask-voice-1080x1920.mp4` | 38.5 秒 | 新建资料库 → 上传 → 提问 → 带角标的回答 → 点出处看原文 | `askfolio-1-library-and-ask-cover.png`（带出处的回答） | Askfolio: Build a Library and Ask With Sources | Create a library, add your notes, and ask anything. Every answer comes only from your documents, and you can tap a citation to see the exact passage. <App Store 链接> |
| M2 | `youtube/askfolio-2-learn-voice-1080x1920.mp4` | 45.3 秒 | 一节一节学：快速检查、用自己的话讲（批改 + 追问）、闪卡 + 全对彩蛋 | `askfolio-2-learn-cover.png`（讲解题批改） | Askfolio: Learn Your Notes, One Section at a Time | Folio writes fresh questions from each section: quick checks, explain-it-in-your-own-words, and flashcards. Get them all right and Folio throws a little party. <App Store 链接> |
| M3 | `youtube/askfolio-3-report-and-tutor-voice-1080x1920.mp4` | 38.5 秒 | 学习报告 → 按报告练习：AI 定目标、决定先讲还是先问 | `askfolio-3-report-and-tutor-cover.png`（学习报告） | Askfolio: Your Study Report and an AI Tutor That Adapts | See what you know at a glance, then practice from your report. An AI tutor sets goals from your weak spots and decides what to explain or ask next. <App Store 链接> |
| M4 | `youtube/askfolio-4-anywhere-voice-1080x1920.mp4` | 17.6 秒 | 浅色 / 深色，iPhone 和 iPad 同一个资料库 | `askfolio-4-anywhere-cover.png`（iPhone 浅色 + iPad 深色） | Askfolio: Study by Day or by Night, on iPhone and iPad | Light and dark mode, and one library across your iPhone and iPad. <App Store 链接> |

### P 主宣传片（旁白版）· `youtube/askfolio-promo-voice-1080x1920.mp4`（32 秒）

- **内容**：完整版之前的短版介绍：建库 → 提问 → 讲解题 +「That's the missing piece.」卡片
- **用途**：备用，30 秒左右的广告位（比如以后投 TikTok / Instagram 广告）；App Store 预览的第 1 条是它的无旁白版
- **封面**：`askfolio-promo-cover.png`（讲解题 +「That's the missing piece.」卡片）
- **发布**：暂不发

## 三、`shorts/`：功能短视频 S1–S9（品牌号；X 用个人号）

**形式**：TikTok、Reels、Shorts 短视频，Reels 发完 10 分钟内转到 Stories；X（个人号）回复在置顶上架帖下面，串成 thread。有 AI 旁白：TikTok、Instagram 打开 AI 标签。

| # | 文件 | 时长 | 内容 | 发布（ET） | 封面（哪一帧） | 标题（Shorts） | 文案（TikTok / Reels / X 通用，X 去掉标签） |
|---|---|---|---|---|---|---|---|
| S1 Answers with sources | `shorts/askfolio-short-1-sources-1080x1920.mp4` | 18.5 秒 | 先停在带角标的回答（结论）→ 提问 → 点出处看原文 | 12/5 周六 11:00 | `askfolio-short-1-sources-cover.png`（带出处角标的回答） | Every answer shows its source | No more "trust me bro" answers. Ask your notes anything and tap the number to see the exact passage 🔍 #studytips #AIstudy |
| S2 How Folio finds the answer | `shorts/askfolio-short-2-how-it-finds-1080x1920.mp4` | 22 秒 | 检索动画：三份文档拆成小节卡片 → 和问题最相关的两张亮起 → 只根据它们作答，带出处 | 12/16 周三 19:00 | `askfolio-short-2-how-it-finds-cover.png`（带角标的回答卡片 + 被选中的两节） | How AI finds answers in your notes | How does it know? It splits your notes into sections, picks the ones that match, and answers only from those, with citations 🧩 #AI #RAG #studytok |
| S3 How Folio writes your questions | `shorts/askfolio-short-3-questions-1080x1920.mp4` | 33.6 秒 | 机器人 + 录屏四幕：读一节 → 出题 → 批改 → 追问补上漏的点 | 12/2 周三 19:00 | `askfolio-short-3-questions-cover.png`（绿色「That's the missing piece.」+ 机器人笑眼） | An AI agent that writes your quiz | Your notes, now a quiz master 🤖 It writes the question, checks what you got, and follows up on the part you missed. #studytok #AIstudy #examprep |
| S4 Explain it in your own words | `shorts/askfolio-short-4-explain-1080x1920.mp4` | 17.6 秒 | 「用自己的话讲」：写答案 → 批改结果对照原文 → 指出漏了什么 | 12/11 周五 19:00 | `askfolio-short-4-explain-cover.png`（讲解题的批改结果 + 原文） | Explain it, and get real feedback | Multiple choice is easy. Explaining is learning. Write it your way and Folio tells you exactly what's missing ✍️ #studytips #feynmantechnique |
| S5 Flashcards | `shorts/askfolio-short-5-flashcards-1080x1920.mp4` | 17.9 秒 | 闪卡翻面、自评，全对弹出「Perfect round!」彩蛋 | 12/13 周日 11:00 | `askfolio-short-5-flashcards-cover.png`（「Perfect round!」彩蛋） | Flashcards that throw you a party | Flip, rate, repeat 🃏 Get them all right and Folio throws a little party 🪩 #flashcards #studytok |
| S6 Level up to a gold star | `shorts/askfolio-short-6-level-up-1080x1920.mp4` | 13.1 秒 | 学习进度圆环 → 文档各节从 New 升到 Familiar、Gold star | 12/23 周三 19:00 | `askfolio-short-6-level-up-cover.png`（各节的等级（熟悉 / 金星）） | Watch your notes level up | New → familiar → gold star ⭐ See every section of your notes level up as you practice. #studymotivation #studytok |
| S7 Your study report | `shorts/askfolio-short-7-report-1080x1920.mp4` | 17 秒 | 学习报告：数字 → 进度条 → Folio 的点评和下一步 | 12/21 周一 19:00 | `askfolio-short-7-report-cover.png`（Folio 的点评 + 下一步） | Know what you actually know | Stop guessing what to review. Your study report shows what you've mastered and what to focus on next 📊 #examprep #studytips |
| S8 A tutor that adapts | `shorts/askfolio-short-8-tutor-1080x1920.mp4` | 26.2 秒 | 机器人读报告定三个目标 → 看你答对 → 决定下一步「Ask: a flashcard」→ 3 of 3 goals | 12/18 周五 19:00 | `askfolio-short-8-tutor-cover.png`（机器人在分叉处选路） | A tutor that adapts to you | It reads your report, sets goals from your weak spots, then decides: explain first, or ask? 🎯 Every goal, checked off. #AIstudy #studytok |
| S9 Day and night, iPhone and iPad | `shorts/askfolio-short-9-anywhere-1080x1920.mp4` | 16.2 秒 | 同一个资料库在 iPhone（浅色）和 iPad（深色）上 | 12/28 周一 19:00 | `askfolio-short-9-anywhere-cover.png`（iPhone 浅色 + iPad 深色） | Study by day… or by night | Bright for the library, dark for 2 a.m. cram sessions 🌙 One library on your iPhone and iPad. #studywithme #darkmode |

**预热版文案**（上架前还没有 App Store 链接，S3、S1 用这两条代替上表的文案）：

| 发布（ET） | 视频 | 文案（TikTok / Reels / X） | 标题（Shorts） |
|---|---|---|---|
| 12/2 周三 19:00 | S3 | Your notes are about to become a quiz master 🤖 An AI agent that writes the question, checks your answer, and follows up on what you missed. Coming soon to the App Store. #studytok #AIstudy #comingsoon | Coming soon: an AI that quizzes you on your own notes |
| 12/5 周六 11:00 | S1 | 3 days. 📚 Ask your notes anything, and every answer shows the exact passage it came from. Askfolio is coming to iPhone and iPad. #studytips #AIstudy #comingsoon | Coming soon: answers with sources |

（S1、S3 上架后正式那一次放在「回放」里发，用上表的正式文案。）

## 四、`howto/`：教程 H1–H3（YouTube 播放列表「How to use Askfolio」，品牌号）

播放列表简介：*Short how-tos for the things people look for most. Under 40 seconds each.*
**用途**：给已经在用的人看；标题直接写「怎么做」，方便搜索（「askfolio api key」这类）。**发布**：12/8 09:00 ET 和完整版一起传；网站 Support 页按 H3 → H2 → H1 的顺序嵌入（每条上面一句标题，下面放简介里的步骤文字）。不发信息流。

| # | 文件 | 时长 | 内容 | 封面（哪一帧） | 标题 | 简介 |
|---|---|---|---|---|---|---|
| H1 | `howto/askfolio-howto-1-own-model-1080x1920.mp4` | 27.6 秒 | Me → Model & usage → 选服务商和模型 → 粘贴 API key → Save & verify | `askfolio-howto-1-own-model-cover.png`（「3 · Paste your API key」） | How to Use Your Own AI Model in Askfolio | When your free answers run out, Askfolio can use your own API key. 1) Open Me → Model & usage. 2) Pick a provider and a model: OpenAI, Anthropic Claude, Google Gemini, DeepSeek, Qwen or OpenRouter. 3) Paste your API key and tap Save & verify. Your key is stored encrypted, and only its last 4 characters are ever shown. |
| H2 | `howto/askfolio-howto-2-preferences-1080x1920.mp4` | 38.4 秒 | Preferences：回答长度、题型、每轮题数、追问开关、记忆 | `askfolio-howto-2-preferences-cover.png`（「Question types」） | How to Set Your Preferences in Askfolio | Tap the slider on the Learn tab (or Me → Preferences). Choose answer length, question types (auto, quick check, explain it, flashcards), questions per round, and whether Folio asks a follow-up when you miss a point. You can also see, edit or delete what Folio remembers about you. Applies to every library. |
| H3 | `howto/askfolio-howto-3-add-notes-1080x1920.mp4` | 38.4 秒 | 上传文件 → 拍照上传 → 网页导入 → 三份都 Ready | `askfolio-howto-3-add-notes-cover.png`（「2 · Scan pages」，课本照片和认出的文字） | 3 Ways to Add Notes to Askfolio | 1) Upload a file: PDF, Word, Markdown or plain text. 2) Scan pages: snap a textbook page or handout, then check the text against the photo. 3) From a web page: paste a link to an article or docs page. Folio reads them all, ready for questions and practice. |

⚠️ **H2 发之前先确认**：视频里录到了「追问」开关，这个开关在 v1 里是隐藏的（提交 `e7b5e24`）。要么重录 H2 去掉这一步，要么等开关重新上线再发；简介里「whether Folio asks a follow-up when you miss a point」也要跟着删。

## 五、`marketing/`：营销视频 K1–K12（品牌号；X 用个人号单独发）

**形式**：TikTok、Reels、Shorts 短视频；X 单独发、不进 thread；12–13 秒，有配乐和音效，没有旁白，开头就有大标题（静音也看得懂）。封面 `covers/askfolio-<名字>-cover.png`。

价格按 [`pricing.md`](pricing.md)：**首发 0.99 美元，2027-01-12 涨到 2.99，买断、没有订阅**。
- 画面里是美元价格，其他地区苹果按汇率换算，所以文案末尾带「US price」
- **K4、K5 一定要在涨价之前发**；如果推迟涨价，这两条也跟着推迟（不然就成了虚假的「最后一天」）
- 只有 K1–K5 写价格；K6–K12 不写价格，每年都能再发
- 圣诞系列 K9–K12：上架前发的文案末尾加 *Askfolio is coming soon to the App Store.*；上架后加 *Link in bio.*

| # | 文件 | 片名 | 内容 | 发布（ET） | 标题（Shorts） | 文案（TikTok / Reels / X 通用，X 去掉标签） |
|---|---|---|---|---|---|---|
| K1 | `marketing/askfolio-launch-price-1080x1920.mp4` | Launch Price | 礼物盒蹦三下，盖子一弹 Folio 跳出来，价签荡进来：~~$2.99~~ $0.99 | 12/8 周二 19:00；TikTok、Instagram 主页置顶到 1/12；转 Stories | Askfolio is here! $0.99 launch price 🎁 | Surprise! 🎁 Askfolio just launched, and until January 12 it's only $0.99. Pay once, no subscription. Then it goes to $2.99. (US price) #studytok #AIstudy #newapp |
| K2 | `marketing/askfolio-less-than-a-latte-1080x1920.mp4` | Less Than a Latte | 左边一杯拿铁两口喝光（9:00 am · gone），右边 Folio 的闪卡一天天攒到第 30 天 | 12/17 周四 19:00 | Less than a latte ☕ | One latte lasts an hour. ☕ Askfolio lasts all semester. Launch price $0.99, pay once. (US price) #studytips #studentlife #studytok |
| K3 | `marketing/askfolio-pay-once-1080x1920.mp4` | Pay Once | 「Renew?」「Monthly fee?」的弹窗围上来，Folio 跳起来盖一个「PAY ONCE」章，弹窗全变成星星 | 12/26 周六 11:00 | No subscription. Ever. ✅ | Tired of "renew?" and "upgrade now!"? 😵‍💫 Askfolio is pay once, yours to keep. Launch price $0.99. (US price) #nosubscription #studytok #AIstudy |
| K4 | `marketing/askfolio-7-days-left-1080x1920.mp4` | 7 Days Left | 日历从 28 哗哗翻到 7；Folio 牵着 $0.99 的小气球，旁边 $2.99 的大气球越吹越大 | 1/5 周二 19:00；Stories 加倒计时贴纸（名字 *$0.99 ends*，时间 1/11 23:59 ET）+ 链接贴纸 | 7 days left at $0.99 ⏳ | The $0.99 launch price ends in 7 days. 🎈 After that it's $2.99. Grab it while it's small. (US price) #lastchance #studytok #studentdeals |
| K5 | `marketing/askfolio-last-day-1080x1920.mp4` | Last Day | 写着 $0.99 的小店卷帘门在往下落，Folio 狂奔，最后一刻滑铲钻进去 | 1/11 周一 19:00；当天 9:00 先发一条 Stories（K5 封面 + *Last day at $0.99 ⏳ Tomorrow it's $2.99* + 链接贴纸），19:00 Reel 发完再转一次 | Last day at $0.99! 🏃 | Today's the last day at $0.99. 🏃💨 Tomorrow Askfolio is $2.99. Folio made it in. Will you? (US price) #lastday #studytok #studentdeals |
| K6 | `marketing/askfolio-back-to-school-1080x1920.mp4` | Back to School | 开学清单一条条打勾：铅笔、笔记本、零食……最后一项「Study buddy」，书包里探出机器人挥手 | 每年 8 月底–9 月初（2027 年第一次） | Back to school packing list 🎒 | Pencils ✓ Notebook ✓ Snacks ✓ Study buddy ✓ 🎒 Askfolio turns your notes into a tutor that quizzes you. #backtoschool #studytok #studytips |
| K7 | `marketing/askfolio-finals-week-1080x1920.mp4` | Finals Week | 考卷越堆越高，Folio 转晕；机器人递来闪卡，一轮轮练完卷子越来越矮，Folio 安心睡着 | 12/15 周二 19:00；以后每年期末前一两周（12 月初、5 月初） | Finals week survival 😵‍💫 | Finals week: 📚📚📚📚📚 With Askfolio's AI tutor quizzing you on your own notes, the pile gets smaller. Finals? Handled. #finalsweek #studytok #examprep |
| K8 | `marketing/askfolio-new-year-1080x1920.mp4` | New Year | 夜空放烟花，Folio 和机器人一起蹦；新年愿望清单打勾：Read more / Ask more questions / Actually remember it | 12/31 周四 19:00；每年 12/31 | New year, new notes 🎆 | New year's resolution: actually remember what you read. 🎆 Askfolio can help with that. #newyear #resolutions #studytok |
| K9 | `marketing/askfolio-xmas-advent-1080x1920.mp4` | Study Advent | 降临节日历的门一扇扇打开：闪卡、星星、灯泡、书、靶心……第 24 扇门蹦出戴圣诞帽的机器人 | 12/1 周二 19:00；每年 12/1 | Study advent calendar 🎄 | Behind every door: one little thing to learn. 🎄 Door 24 is our favorite. #adventcalendar #christmas #studytok |
| K10 | `marketing/askfolio-xmas-tree-1080x1920.mp4` | Deck the Tree | Folio 和机器人用闪卡、星星装饰圣诞树；顶上的金星够不着，Folio 踩着机器人放上去，满树灯亮 | 12/10 周四 19:00；每年 12/10 左右 | Deck the halls with flashcards 🎄 | Ornaments? Flashcards. Tree topper? A gold star. 🌟 Folio and its AI study buddy decked the halls. #christmastree #studytok #cozy |
| K11 | `marketing/askfolio-xmas-winter-break-1080x1920.mp4` | Winter Break | 壁炉、热可可、窗外下雪；日历从假期第 1 天走到第 14 天，Folio 每天只翻几张闪卡；假期结束金星还在 | 12/20 周日 11:00；每年 12/20 左右 | How to not forget everything over break ❄️ | Two weeks off. Five minutes a day. ☕ Askfolio brings back the right cards at the right time, so it's all still there in January. #winterbreak #studytips #spacedrepetition |
| K12 | `marketing/askfolio-xmas-secret-santa-1080x1920.mp4` | Secret Santa | Folio 和机器人交换礼物：机器人拆到一块电池（眼睛变爱心），Folio 拆到一张发光的「You've got this ✨」卡片 | 12/24 周四 11:00；每年 12/24 | Secret Santa, Folio edition 🎁 | Folio got its robot buddy a battery. 🔋 The robot got Folio… a little encouragement. ✨ Merry Christmas from Folio! #secretsanta #christmas #cute |

**以后可以加的节点**（要先定临时改价，见 `pricing.md`）：黑色星期五 / 网络星期一限时 0.99；期末季「这周 0.99」；大版本更新的「What's new」；真实的里程碑（只用 App Store Connect 里的真实数字）。

## 六、`films/`：Folio 小短片 C1–C49（品牌号）

**形式**：TikTok、Reels、Shorts 短视频；X 可选（品牌号）。11–14 秒，配乐和音效，没有旁白，不讲产品：让人记住 Folio 这个角色。文件 `films/folio-<名字>-1080x1920.mp4`，封面 `covers/folio-<名字>-cover.png`（封面就是视频里最有代表性的一帧，上传图即可）。

**带 🤖 的几部**（有机器人）文案里点明它是 Folio 的 AI 学习搭子（an AI agent），顺带说它在 App 里真正做的事。

| # | 名字 | 片名 | 内容 | 发布（ET） | 标题（Shorts） | 文案（TikTok / Reels / X 通用，X 去掉标签） |
|---|---|---|---|---|---|---|
| C1 | `paper-plane` | Paper Plane | 把自己折成纸飞机，翻跟头撞进书堆，书落在头上 | 12/9 周三 19:00 | Folio tried to fly ✈️ | Folio saw a paper plane and had an idea. A bad one. 💥 Try. Crash. Learn. #studytok #studymotivation #cute |
| C2 | `highlighter` | Highlighter | 荧光笔画重点画上瘾，整页涂黄还画到 Folio 身上，Folio 变彩虹 | 12/12 周六 11:00 | When the highlighter gets carried away | Highlight what matters. (Not everything.) 🖍️ Folio learned this the colorful way 🌈 #studytips #highlighter #studytok |
| C3 | `2am` | 2 a.m. | 深夜复习睡着，闪卡当被子，z 变成字母，月亮眨眼 | 12/14 周一 19:00 | 2 a.m. study session 🌙 | It's 2 a.m. The flashcards are winning. 😴 Sleep is studying too. #studywithme #latenightstudy #studytok |
| C4 | `copycat` | Copycat 🤖 | 机器人学 Folio 的动作，转圈转晕栽倒，被扶起来，击掌 | 12/19 周六 11:00 | Meet Folio's AI buddy 🤖 | Meet Folio's study buddy: a little AI agent that writes your quizzes and checks your answers. It copies everything Folio does. Almost everything. 🌀 Better together. #AI #studytok #cute |
| C5 | `snooze` | Snooze | 闹钟一次比一次大，第三次把 Folio 吓出被窝 | 12/22 周二 19:00 | Five more minutes? ⏰ | The alarm said get up. Folio said five more minutes. The alarm got bigger. 😱 #morningroutine #studytok #relatable |
| C6 | `letter-rain` | Letter Rain | 字母雨从伞上弹开，收伞后字母落在身上被吸进去，发光 | 12/25 周五 19:00 | It's raining letters 🔤 | Folio hid under an umbrella. Then it had a better idea. ☔✨ Let it sink in. #studytok #reading #cute |
| C7 | `coffee` | Coffee | 一杯咖啡下肚，带残影满屏乱窜，然后趴倒睡着 | 期末前（季节） | Folio had one coffee ☕ | One coffee. Zero chill. 🌀 Pace yourself, coffee is not a study plan. #studytok #coffee #relatable |
| C8 | `gold-star` | Gold Star | 够不着金星，书搭成台阶一级级跳上去抱住它 | 12/29 周二 19:00 | Just out of reach ⭐ | Too high to jump? Build your way up, one book at a time. 📚⭐ #studymotivation #studytok #goals |
| C9 | `fishing` | Fishing | 钓上一条问号鱼，问号变成亮起来的灯泡 | 1/1 周五 19:00 | Gone fishing for answers 🎣 | Folio went fishing and caught a question. Then the question turned into an idea. 💡 Curiosity bites. #curiosity #studytok #cute |
| C10 | `bookworm` | Bookworm | 书虫在书里钻出一串小洞，Folio 从大洞里探出头 | 1/3 周日 11:00 | A bookworm, literally 🐛 | Someone's been reading very closely. 🐛📖 Read between the lines. #bookworm #booktok #cute |
| C11 | `paper-boat` | Paper Boat | 雨天把自己折成纸船，遇见小黄鸭，雨停出彩虹 | 1/4 周一 19:00 | Rainy day? Become a boat ⛵ | Rainy day, no problem. Folio folded into a boat and made a friend. 🦆🌈 Go with the flow. #rainyday #cute #studytok |
| C12 | `pomodoro` | Pomodoro | 番茄钟 25 分钟专心看书，铃一响秒变海滩度假 5 分钟 | 期末前（季节） | The Pomodoro glow-up 🍅 | 25 minutes of focus. 5 minutes of beach. 🍅🏖️ Folio takes its breaks very seriously. #pomodoro #studytips #productivity |
| C13 | `chef-bot` | Chef Bot 🤖 | 机器人厨师把一长卷笔记切成一小节一小节，Folio 尝了一口 | 12/30 周三 19:00 | Chef Bot is cooking 🔪 | Folio's AI agent turns a long, scary document into bite-sized sections, so every question comes from exactly one part of your notes. Chef's kiss. 🤌 #AI #studytok #studytips |
| C14 | `domino` | Domino | 一推，一排闪卡像多米诺骨牌倒下，最后一张翻出 ✓ | 1/7 周四 19:00 | One push is all it takes 🃏 | Start with one card. Watch what happens. ✅ One idea leads to another. #satisfying #flashcards #studytok |
| C15 | `balloon` | Balloon | 想法一个接一个，Folio 鼓成气球飘上天，炸成彩纸，撑纸降落伞落地 | 1/9 周六 11:00 | Too many ideas 🎈 | One idea, two ideas, three ideas… pop! 🎈🎉 Let your ideas fly. #creativity #cute #studytok |
| C16 | `hide-and-seek` | Hide & Seek 🤖 | Folio 躲进一堆文件，机器人用扫描光一张张找，找到了 | 1/2 周六 11:00 | You can't hide from this robot 🔍 | Folio hid in a pile of papers. Its AI agent found it anyway. 🔍 That's what it does in the app: it digs through your notes and finds the exact passage you need. #AI #studytok #cute |
| C17 | `snowball` | Snowball | 推着小雪球越滚越大，粘满字母，爬上雪球顶 | 12/27 周日 11:00（12 月（季节）） | Learning snowballs ☃️ | Start small. Keep rolling. Look what happened. ❄️🔤 #winter #studymotivation #studytok |
| C18 | `juggle` | Juggle | 抛接的书越来越多，全砸下来，最后只顶一本 | 1/14 周四 19:00 | Juggling five books at once 📚 | Folio tried to study five things at once. It did not go well. 📚💥 Focus wins. #studytips #multitasking #relatable |
| C19 | `sticky-notes` | Sticky Notes | 一阵风把便签贴满 Folio，抖一抖，便签拼成爱心 | 1/16 周六 11:00 | Covered in sticky notes 💛 | Too many sticky notes? Shake it off. 💛 Note to self: you've got this. #studymotivation #stickynotes #cute |
| C20 | `rocket` | Rocket | 骑铅笔火箭上月球，插上书签旗 | 1/12 周二 19:00 | Destination: the Moon 🚀 | Folio's pencil has one setting: moon. 🚀🌙 Aim high. #studymotivation #space #cute |
| C21 | `library-night` | Library Night | 图书馆熄灯，书变成鸟飞出来，Folio 指挥它们排成 A | 1/18 周一 19:00 | What books do at night 🌙 | When the library lights go out, the books spread their wings. 📚🕊️ #booktok #library #magic |
| C22 | `puzzle` | Puzzle | 拼图缺最后一块，原来缺的就是 Folio 自己 | 1/20 周三 19:00 | The missing piece 🧩 | The puzzle was missing one piece. Folio found it. It was Folio. 🧩💜 You're the missing piece. #wholesome #cute #studytok |
| C23 | `seesaw` | Seesaw 🤖 | 厚书把 Folio 翘上天，机器人一张张放闪卡，直到平衡 | 1/22 周五 19:00 | Finding the balance ⚖️ | A 1,000-page book vs. one tiny Folio. 😅 Its AI agent adds practice one card at a time until it's just right, like in the app, where it adjusts to how you're doing. ⚖️ #AI #studytips #studytok |
| C24 | `typewriter` | Typewriter | 打字机打出「hello, folio!」，字母飞上天，Folio 认出自己的名字 | 1/24 周日 11:00 | hello, folio! ⌨️ | Clack, clack, clack… ding! 🛎️ Every word counts. #typewriter #aesthetic #cute |
| C25 | `garden` | Garden | 给花盆浇水，长出书页叶子，开出灯泡花 | 1/26 周二 19:00 | Growing an idea 🌱 | Water it, wait for it, and watch your idea bloom. 🌱💡 Ideas grow. #growth #studymotivation #cute |
| C26 | `treasure-map` | Treasure Map | 跟着地图虚线挖出宝箱，里面是金星 | 1/28 周四 19:00 | X marks the spot 🗺️ | Folio followed the map all the way to the X. ⭐ Every note leads somewhere. #adventure #studymotivation #cute |
| C27 | `recharge` | Recharge 🤖 | 机器人没电歪倒，Folio 给它插上电，充满后蹦起来 | 1/30 周六 11:00 | Even robots need a break 🔋 | Folio's AI agent works hard: writing questions, checking answers, planning what's next. Even it needs to recharge sometimes. 🔋 So do you. #selfcare #AI #studytok |
| C28 | `constellation` | Constellation 🤖 | 机器人把夜空里的星星一根根连起来，连成 Folio 形状的星座 | 2/1 周一 19:00 | Connecting the dots ✨ | Scattered stars, one little robot, and a lot of lines. ✨ Folio's AI agent connects ideas from your notes into one big map. Connect the dots. #AI #space #studytok |
| C29 | `kite` | Kite | 放闪卡风筝，大风把 Folio 也带上了天 | 2/3 周三 19:00 | Up, up and away 🪁 | Folio just wanted to fly a kite. The kite had bigger plans. 🪁 Let curiosity lift you. #curiosity #cute #studytok |
| C30 | `skateboard` | Skateboard | 尺子滑板冲坡，第一次摔个跟头晕乎乎，第二次稳稳落地 | 2/5 周五 19:00 | First try: crash. Second try: ✨ | Folio fell off the first time. Then it tried again. 🛹 Practice the tricks. #skateboarding #studymotivation #cute |
| C31 | `ice-cream` | Ice Cream | 冰淇淋球 A B C D E 越叠越高摇摇晃晃，最上面那球落在 Folio 头上 | 2/7 周日 11:00 | Five scoops of knowledge 🍦 | A, B, C, D… E? 🍦 That last scoop had other plans. Knowledge stacks up. #icecream #cute #studytok |
| C32 | `magic-hat` | Magic Hat 🤖 | Folio 变魔术，帽子里飞出铅笔、书、闪卡，最后蹦出来的是机器人 | 2/9 周二 19:00 | Folio's best magic trick 🎩 | Pencil, book, flashcard… and for the grand finale: an AI agent that turns your notes into practice. 🎩✨ #magic #AI #studytok |
| C33 | `popcorn` | Popcorn | 锅里的玉米粒爆成带字母的爆米花，最后炸出「POP QUIZ!」 | 期中（季节） | Pop quiz! 🍿 | Something's popping in the kitchen… 🍿 Surprise! It's a pop quiz. #popquiz #studytok #funny |
| C34 | `bubble-wrap` | Bubble Wrap | Folio 在气泡膜上一路踩过去，每踩破一个泡冒一颗小星星 | 2/11 周四 19:00 | The most satisfying study break 🫧 | Pop. Pop. Pop pop pop. 🫧 Small wins add up. #satisfying #asmr #studytok |
| C35 | `laundry` | Laundry | 皱巴巴的纸团丢进洗衣机转一圈，出来变成一叠整齐的闪卡 | 2/13 周六 11:00 | Messy notes? Wash them 🧺 | Crumpled notes in, neat flashcards out. 🧺✨ From messy to neat. #studytips #organization #cute |
| C36 | `dance-party` | Dance Party 🤖 | 迪斯科球亮起，Folio 和机器人一起跳舞，机器人的面罩变成音乐跳动条 | 2/15 周一 19:00 | Study break dance party 🪩 | When the round is done, Folio and its AI study buddy hit the dance floor. 🪩 Study hard. Dance harder. #dance #AI #studytok |
| C37 | `surf` | Surf | Folio 在一页卷起来的书页浪上冲浪，冲上浪尖翻一圈 | 6–7 月（季节） | Surfing a wave of pages 🏄 | Some waves are made of water. This one's made of pages. 🏄 Ride the wave. #surfing #booktok #cute |
| C38 | `snap` | Snap | 拿相机拍下课本一页，照片飞进手机，变成整齐的文字（拍照上传） | 1/8 周五 19:00 | Snap a page, get notes 📸 | Click! 📸 Folio snapped a textbook page, and it landed in the app as clean, searchable notes. Snap it. Learn it. #studyhacks #studytips #studytok |
| C39 | `detective` | Detective 🤖 | 机器人侦探拿放大镜检查 Folio 的答案，找到缺的那块，补进去 | 1/6 周三 19:00 | Detective Bot is on the case 🔍 | Something's missing from Folio's answer… 🕵️ Its AI agent checks what you wrote against your notes and finds exactly what you left out. #AI #studytok #detective |
| C40 | `paper-toss` | Paper Toss | 把纸团扔进废纸篓，没进、没进，第三次 SWISH! | 2/17 周三 19:00 | Third time's the charm 🗑️ | Miss. Miss. SWISH! 🏀 Third time's the charm. #trickshot #studytok #relatable |
| C41 | `sandcastle` | Sandcastle | 用书形的沙块堆城堡，浪冲掉了，再堆一座更高的插上旗 | 6–7 月（季节） | Build it again. Better 🏰 | The wave took Folio's castle. So Folio built a bigger one. 🏰🌊 #resilience #studymotivation #cute |
| C42 | `cat-nap` | Cat Nap | 猫趴在 Folio 的笔记上不走，Folio 扔出毛线球把它引开 | 2/19 周五 19:00 | When the cat sits on your notes 🐈 | Every student knows this problem. 🐈 Folio has a solution: yarn. Distractions? Roll with it. #catsoftiktok #studytok #relatable |
| C43 | `piano` | Piano | Folio 在一级级升高的琴键上跳，弹出一串音阶，音符变成星星 | 2/21 周日 11:00 | Playing the scale, one step at a time 🎹 | Do, re, mi… ⭐ Step by step, note by note. #piano #music #cute |
| C44 | `hourglass` | Hourglass | 沙漏流完 Folio 就翻过来，一次比一次快 | 2/23 周二 19:00 | Flip, flip, flip ⏳ | The first flip is slow. By the fifth, Folio's a pro. ⏳ Practice makes it easy. #practice #studymotivation #cute |
| C45 | `chalkboard` | Chalkboard 🤖 | 机器人在黑板上写「?」，Folio 跳上去写「!」，机器人眼睛变爱心 | 2/25 周四 19:00 | Question, meet answer ❓❗ | Folio's AI agent writes the question. Folio writes the answer. 💜 Every question has an answer. #AI #studytok #teacher |
| C46 | `roller-coaster` | Roller Coaster | Folio 坐在「学习曲线」过山车上上上下下，最后冲到最高点 | 2/27 周六 11:00 | Riding the learning curve 🎢 | Up, down, up, down… and then the top. 🎢 Ups and downs are part of it. #learningcurve #studymotivation #studytok |
| C47 | `fireflies` | Fireflies | 夜里用罐子收集发光的萤火虫字母，罐子变成台灯照着书 | 3/1 周一 19:00 | A jar full of little lights ✨ | Folio collected little lights all night… and built a reading lamp. 🌙✨ #cozy #night #booktok |
| C48 | `pen-pals` | Pen Pals 🤖 | Folio 把纸飞机飞给机器人，机器人读完回一架，里面是一颗金星 | 3/3 周三 19:00 | Pen pals ✉️ | Folio sends an answer. Its AI agent reads it, checks it, and sends back… a gold star. ⭐ Write back. It's worth it. #AI #studytok #cute |
| C49 | `campfire` | Campfire 🤖 | 机器人用眼睛的光点着篝火，两个一起烤星星形状的棉花糖 | 3/5 周五 19:00 | Campfire with my AI buddy 🔥 | Folio and its AI study buddy, toasting star-shaped marshmallows. 🔥⭐ Best study buddies. #camping #AI #cozy |

季节性的几部（每年再发）：C5 Snooze 开学季、C7 Coffee 和 C12 Pomodoro 期末前、C17 Snowball 12 月、C33 Popcorn 期中（10 月中、3 月中）、C37 Surf 和 C41 Sandcastle 6–7 月。

## 七、根目录：无旁白版和 App Store 预览

**无旁白版**（`askfolio-{1-library-and-ask,2-learn,3-report-and-tutor,4-anywhere}-1080x1920.mp4`、`askfolio-promo-1080x1920.mp4`）：和旁白版同样的画面，只有片头音效、没有旁白和配乐，**和旁白版共用封面**。用途：备用（比如以后想配别的语言的字幕或旁白）；现在不发。

**App Store 预览视频**（App Store Connect → 版本页 → App 预览，iPhone 6.9 英寸，886×1920，不接片头，15–30 秒，最多 3 条）：

| 顺序 | 文件 | 海报帧（在 App Store Connect 里拖到） |
|---|---|---|
| 1 | `askfolio-app-preview-886x1920.mp4`（主宣传片，27 秒） | 讲解题 +「That's the missing piece.」卡片（约 17.5 秒） |
| 2 | `askfolio-2-learn-app-preview-886x1920.mp4`（29.8 秒） | 讲解题批改（约 11 秒） |
| 3 | `askfolio-1-library-and-ask-app-preview-886x1920.mp4`（29.5 秒） | 带出处的回答（约 19 秒） |

模块 3、4 的 App Store 版（`askfolio-3-report-and-tutor-app-preview-886x1920.mp4`、`askfolio-4-anywhere-app-preview-886x1920.mp4`）也做好了，名额只有 3 条，上架后可以按转化率换。

## 八、`brand/`：品牌片头（素材，不单独发）

`askfolio-intro-{portrait,landscape}[-tagline|-fast].mp4`：所有视频开头的片头（带 `-tagline` 的给完整版，`-fast` 的给短视频）。拼接脚本 `add-intro.sh`，画面源文件 `intro.source.html`。

## 九、发布日历（2026-12 到 2027-03）

按上面各条的发布时间排成一张表，每天照着发。规矩：
- 日期绑定的（节日、价格）插队，那天的日常帖往后顺延；**宁可跳过，不要一天补发两条**
- 1/12 之后每 2 天一条小短片；**每周日加一条「回放」**：数据最好的一条 S 或 C 再发一次，换个标题（不要原样重复）
- 上线两周后，按各平台后台的「粉丝活跃时间」调整几点发
- **每周先生成「发布包」**：`python3 scripts/publish-kit/build.py 2026-12-09 2026-12-15`，在 `apps/mobile/store/publish/` 里每天一个文件夹（视频、封面 PNG 和 JPG、`post.md`：发在哪、几点、标题、文案、声明标签）；上架日另有 `launch-day.md` 逐小时清单。然后在各平台的定时发布里一次排好一周（TikTok 网页版 TikTok Studio、Instagram 用 Meta Business Suite、YouTube Studio、X 网页版）。文案改这份文件，再重新生成

| 日期 | ET | 发什么 | 说明 |
|---|---|---|---|
| 12/1 周二 | 19:00 | K9 Study Advent | 圣诞系列，上架前：文案末尾加 *Askfolio is coming soon to the App Store.* |
| 12/2 周三 | 19:00 | S3 How Folio writes your questions | 预热（原定 D-7=12/1，让给 K9） |
| 12/5 周六 | 11:00 | S1 Answers with sources | 预热 D-3 |
| 12/8 周二 | 12:00 / 19:00 | F2 完整版竖屏 + K1 Launch Price | 上架日：F2 12:00，K1 19:00 |
| 12/9 周三 | 19:00 | C1 Paper Plane | 首月日更 |
| 12/10 周四 | 19:00 | K10 Deck the Tree | 圣诞系列插队 |
| 12/11 周五 | 19:00 | S4 Explain it in your own words | 首月日更 |
| 12/12 周六 | 11:00 | C2 Highlighter | 首月日更 |
| 12/13 周日 | 11:00 | S5 Flashcards | 首月日更 |
| 12/14 周一 | 19:00 | C3 2 a.m. | 首月日更 |
| 12/15 周二 | 19:00 | K7 Finals Week | 期末周插队（今年上架正好在期末季） |
| 12/16 周三 | 19:00 | S2 How Folio finds the answer | 首月日更 |
| 12/17 周四 | 19:00 | K2 Less Than a Latte | 首月日更 |
| 12/18 周五 | 19:00 | S8 A tutor that adapts | 首月日更 |
| 12/19 周六 | 11:00 | C4 Copycat 🤖 | 首月日更 |
| 12/20 周日 | 11:00 | K11 Winter Break | 圣诞系列插队 |
| 12/21 周一 | 19:00 | S7 Your study report | 首月日更 |
| 12/22 周二 | 19:00 | C5 Snooze | 首月日更 |
| 12/23 周三 | 19:00 | S6 Level up to a gold star | 首月日更 |
| 12/24 周四 | 11:00 | K12 Secret Santa | 圣诞系列插队，11:00 ET |
| 12/25 周五 | 19:00 | C6 Letter Rain | 首月日更 |
| 12/26 周六 | 11:00 | K3 Pay Once | 首月日更 |
| 12/27 周日 | 11:00 | C17 Snowball | 冬天插队 |
| 12/28 周一 | 19:00 | S9 Day and night, iPhone and iPad | 首月日更 |
| 12/29 周二 | 19:00 | C8 Gold Star | 首月日更 |
| 12/30 周三 | 19:00 | C13 Chef Bot 🤖 | 首月日更 |
| 12/31 周四 | 19:00 | K8 New Year | 元旦插队 |
| 1/1 周五 | 19:00 | C9 Fishing | 首月日更 |
| 1/2 周六 | 11:00 | C16 Hide & Seek 🤖 | 首月日更 |
| 1/3 周日 | 11:00 | C10 Bookworm | 首月日更 |
| 1/4 周一 | 19:00 | C11 Paper Boat | 首月日更 |
| 1/5 周二 | 19:00 | K4 7 Days Left | 涨价前 7 天（+ Stories 倒计时贴纸） |
| 1/6 周三 | 19:00 | C39 Detective 🤖 | 首月日更 |
| 1/7 周四 | 19:00 | C14 Domino | 首月日更 |
| 1/8 周五 | 19:00 | C38 Snap | 首月日更 |
| 1/9 周六 | 11:00 | C15 Balloon | 首月日更 |
| 1/10 周日 | 11:00 | 回放（或休息） | 休息或回放数据最好的一条（换标题） |
| 1/11 周一 | 19:00 | K5 Last Day | 涨价前最后一天（当天 9:00 先发 Stories 提醒） |
| 1/12 周二 | 19:00 | C20 Rocket | 涨到 2.99（苹果自动改）；TikTok / Instagram 置顶换成 F2 |
| 1/14 周四 | 19:00 | C18 Juggle | 每 2 天 |
| 1/16 周六 | 11:00 | C19 Sticky Notes | 每 2 天 |
| 1/18 周一 | 19:00 | C21 Library Night | 每 2 天 |
| 1/20 周三 | 19:00 | C22 Puzzle | 每 2 天 |
| 1/22 周五 | 19:00 | C23 Seesaw 🤖 | 每 2 天 |
| 1/24 周日 | 11:00 | C24 Typewriter | 每 2 天 |
| 1/26 周二 | 19:00 | C25 Garden | 每 2 天 |
| 1/28 周四 | 19:00 | C26 Treasure Map | 每 2 天 |
| 1/30 周六 | 11:00 | C27 Recharge 🤖 | 每 2 天 |
| 2/1 周一 | 19:00 | C28 Constellation 🤖 | 每 2 天 |
| 2/3 周三 | 19:00 | C29 Kite | 每 2 天 |
| 2/5 周五 | 19:00 | C30 Skateboard | 每 2 天 |
| 2/7 周日 | 11:00 | C31 Ice Cream | 每 2 天 |
| 2/9 周二 | 19:00 | C32 Magic Hat 🤖 | 每 2 天 |
| 2/11 周四 | 19:00 | C34 Bubble Wrap | 每 2 天 |
| 2/13 周六 | 11:00 | C35 Laundry | 每 2 天 |
| 2/15 周一 | 19:00 | C36 Dance Party 🤖 | 每 2 天 |
| 2/17 周三 | 19:00 | C40 Paper Toss | 每 2 天 |
| 2/19 周五 | 19:00 | C42 Cat Nap | 每 2 天 |
| 2/21 周日 | 11:00 | C43 Piano | 每 2 天 |
| 2/23 周二 | 19:00 | C44 Hourglass | 每 2 天 |
| 2/25 周四 | 19:00 | C45 Chalkboard 🤖 | 每 2 天 |
| 2/27 周六 | 11:00 | C46 Roller Coaster | 每 2 天 |
| 3/1 周一 | 19:00 | C47 Fireflies | 每 2 天 |
| 3/3 周三 | 19:00 | C48 Pen Pals 🤖 | 每 2 天 |
| 3/5 周五 | 19:00 | C49 Campfire 🤖 | 每 2 天 |

D 日其他平台的安排（Product Hunt 03:01、YouTube 首映和 X / LinkedIn 09:00、Reddit 10:00、Instagram 截图轮播 12:00）见 `launch-media.md`「D 日逐小时」。

