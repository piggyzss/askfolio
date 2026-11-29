# 营销：上架前后要做的事（操作步骤）

> 照着做的步骤。发什么视频、什么时候发、配什么文案见 [`../ideas/platform/launch-media.md`](../ideas/platform/launch-media.md)；定价见 [`pricing.md`](pricing.md)；上架流程见 [`checklist.md`](checklist.md)。
> 状态：2026-11-28 写好；2026-11-29 定了上架日期（见下面「定下来的时间安排」），已提交审核。苹果的后台常改，下面的菜单路径以当时 App Store Connect 里看到的为准。

## 定下来的时间安排（2026-11-29）

**12 月 8 日（周二）上架；1 月再用一个更新提第二次推荐。**

| 日期 | 做什么 |
|---|---|
| 11/29 | 已提交审核（构建版本 7，发布方式选「手动发布」）；提交推荐提名（App Launch），上架日期填 12/8 |
| 12/1 左右 | 审核通过后**先不点 Release**，停在「Pending Developer Release」（可以停几周，不会过期） |
| 12/1–12/7 | TestFlight 外部测试群（先过一两天的 Beta 审核，再试用几天）；生成各平台的追踪链接（第一节）；在「价格表」排好 1/12 涨价 |
| **12/8（周二）** | **北京时间晚上 9–10 点**点 Release（= 美国东部 12/8 早上 8–9 点：只上海外区，按美国的一天开始算；提名表单里填的也是北京时间 12/8）；Vercel 设 `NEXT_PUBLIC_APP_STORE_URL` 和 `NEXT_PUBLIC_LAUNCH_PRICE_UNTIL=2027-01-12`；朋友群评分；按 `launch-media.md` 发视频 |
| 12/8–12/20 | 每天回评论；做 1.0.1（App 里的评分弹窗 + 第一周的问题），**赶在 12/22 前送审**（苹果大约 12/23–27 圣诞停审） |
| 12 月上中旬 | 用 1.0.1 提第二次推荐，类型 **App Enhancements**，时间点填 1/5，主题「新年计划 / 新学期」 |
| 2027-01-12 前后 | 价格自动涨到 2.99 美元 |

**为什么这么定**（讨论过的几个日期）：

- **12/15**：期末 + 赶在圣诞停审前，但离 1 月推荐只是一次机会。
- **1/5**：首发推荐的准备时间最充裕，正赶上圣诞新设备和「新年」专题；代价是多等三周、错过期末。
- **审核一通过就发布（约 12/1）**：最早，但来不及让 TestFlight 朋友群用上几天，上架头几天商店页没有评分。
- **选 12/8 + 1 月第二次推荐**：首发提名照样提（准备时间只有 9 天，选上的机会不大，但不花成本）；把主要希望放在 1 月：那时已经有一个月的真实评分和反馈，1.0.1 也做完了。期末正好开始（美英大学多在 12 月第二、三周）；离圣诞停审有两周，第一周的问题来得及修。
- **涨价不按「第 4 周」排在 1/5，挪到 1/12**：圣诞到新年是装 App 的高峰，也是 1 月推荐的目标时段，这段时间的新用户都拿首发价。
- 苹果编辑选不选、什么时候选，外人定不了；以上是按苹果公开的建议和每年的惯例做的判断。

**先后顺序**

| 什么时候 | 做什么 | 见第几节 |
|---|---|---|
| 上架前 3 周以上 | 提交「推荐提名」 | 二 |
| 上架前 1–2 周 | 拉一个 TestFlight 朋友群；准备博主名单和邮件；做好每个平台的追踪链接 | 四、三、一 |
| 上架当天 | 朋友群下载 + 评分；按发布计划发帖 | 四 |
| 上架后第 1–4 周 | 每天回评论和 App Store 评价；第 1 周给博主发邀请 | 四、三 |
| 上架后长期 | 每两周写一篇能被搜到的文章；看追踪数据决定在哪个平台加力 | 六、一 |

---

## 一、知道下载从哪来：追踪链接

**是什么**：在 App Store 链接后面加两个参数，App Store Connect 的数据分析里就能按来源分开统计下载。
- `pt`（provider token）：代表你的开发者账号，所有链接都一样
- `ct`（campaign token）：代表这一条链接的来源，自己起名

**怎么做**
1. App Store Connect → 「App 分析」（App Analytics）→ 选 Askfolio →「获客」（Acquisition）→「营销活动」（Campaigns）→「生成营销活动链接」
2. 第一次生成时会给出你的 `pt`，以后都用它
3. 每个平台一条，`ct` 按下表起名（只用小写字母、数字和横线，最长 40 个字符）：

| 用在哪 | ct |
|---|---|
| TikTok 主页简介 | `tiktok-bio` |
| Instagram 主页简介 | `instagram-bio` |
| YouTube 视频简介 | `youtube` |
| X 置顶帖 | `x-pinned` |
| LinkedIn | `linkedin` |
| Product Hunt | `producthunt` |
| Reddit | `reddit` |
| 官网首页（落地页）的下载按钮 | `website` |
| 博主（每人一个） | `creator-<名字>`，比如 `creator-studywithemma` |

链接长这样：`https://apps.apple.com/app/apple-store/id<App 的 ID>?pt=<你的 pt>&ct=tiktok-bio&mt=8`

**在哪看**：App 分析 →「获客」→ 按「营销活动」分组。**要上线满 24 小时、并且这个来源有至少 5 次首次下载才会显示**，量小的时候看不到很正常。

**注意**：TikTok、Instagram 主页只能放一个链接时，放官网落地页（`website` 之外，落地页本身可以再看浏览来源）。

---

## 二、申请苹果推荐（Featuring Nominations）

**是什么**：App Store 编辑团队会挑 App 放在「Today」和各种推荐位上。2024 年起开发者可以在 App Store Connect 里直接提名自己的 App。提交了不一定被选上，但不提交基本没机会。

**什么时候交**：越早越好，**至少在上架前 3 周**（苹果的说明里建议提前几周到几个月）。上架日期定下来就交。

**怎么做**
1. App Store Connect → 「App」→ 选 Askfolio → 左边栏「推荐」（Featuring）下面的「提名」（Nominations）
2. 点「提名」旁边的「+」→「创建提名」（Create Nomination；第一次要先点 Get Started）
3. 起个名字（自己看的，比如 *Launch 2026*），类型选 **「App 发布」（App Launch）**
4. 按表单填（下面有英文草稿），先存成草稿，检查完点右上角「提交提名」（Submit Nomination）
5. 需要的角色：账户持有人、管理员、App 管理或营销，个人账号就是账户持有人，没问题

以后有大更新（比如新的练习方式）可以再提一次，类型选「App 改进」（App Enhancements）。

**表单内容草稿**（英文，按实际情况改）

- **Description（介绍）**：
  > Askfolio turns your own notes into a tutor. Upload PDFs, Word docs or a photo of a textbook page, then ask anything: every answer cites the exact passage it came from, so students can check it. Then an AI tutor writes questions from each section, grades explanations written in your own words, asks a follow-up on what you missed, and schedules reviews with spaced repetition. A study report shows what you've mastered and what to review next.
- **Why it's special（为什么值得推荐）**：
  > Most AI study apps answer from the internet. Askfolio answers only from the student's own materials and shows the source, which matters for exams. Practice is built from the notes themselves, not a generic question bank. Pay once, no subscription. Designed for iPhone and iPad, with light and dark mode.
- **Relevant moments（适合的时间点）**：Back to school, finals season, New Year's resolutions
- **Links（链接）**：完整版宣传片的 YouTube 链接、官网落地页、媒体资料包（第五节）

---

## 三、促销码和博主合作

### 促销码：**先确认还能不能用**

以前付费 App 每个版本可以生成最多 100 个促销码，送给别人免费下载。**但 2026 年苹果改了规则**：3 月 26 日起内购的促销码停用，改成「优惠码」（offer codes）；苹果的说明里只写了「免费 App 的下载促销码不受影响」，**付费 App 的下载促销码还能不能用，说法不一致**。

**怎么确认**：App Store Connect → 选 Askfolio → 看左边栏或「分发」（Distribution）下面有没有「促销码」（Promo Codes）。
- **有**：每个版本最多 100 个，有效期 28 天，只能在美国等部分地区的 App Store 兑换，不能拿来卖。送博主、媒体、Product Hunt 上的测评人
- **没有**：备选办法：
  1. 送 App Store 礼品卡（几美元）让对方自己买
  2. 用 TestFlight 公开链接请对方先试用（试用版和正式版一样，但对方没法在 App Store 留评价）
  3. 下一版改成免费下载 + 订阅时（见 `docs/ideas/platform/pricing.md`），可以用「优惠码」送免费时长

### 找博主

**找谁**：TikTok / Instagram / YouTube 上做学习内容的小博主（粉丝 5 千到 5 万），关键词搜 `#studytok` `#studywithme` `#studytips` `#medschool` `#examprep`。粉丝少的回复率高、粉丝和学习更相关。

**名单**（建议用表格记）：名字 / 平台 / 粉丝数 / 内容方向 / 邮箱或私信 / 发出日期 / 回复 / 追踪链接 `ct`

**邀请邮件模板**

> Subject: A study app for your audience (free code inside)
>
> Hi <名字>,
>
> I love your <具体哪条视频> video, especially <具体一点>.
>
> I'm a solo developer and I just launched Askfolio on the App Store. You upload your own notes or a photo of a textbook page, ask questions (every answer shows the exact passage), and an AI tutor quizzes you on them.
>
> Here's a free code if you'd like to try it: <促销码>. No strings attached: if you find it useful and want to share it, here's a link that lets me see it came from you: <带 ct 的链接>.
>
> Thanks either way!
> <你的名字>

一周没回就不再追。发出 20 封有 2–3 个回复就算正常。

---

## 四、上架第一周的评分

新 App 没有评分时，商店页的转化率很低。第一周拿到 10–20 个真实评分，效果最明显。

1. **上架前 1–2 周**：在 TestFlight 里建一个「外部测试」群组，邀请朋友、同学、同事（20 人以内就够），请他们先用几天，有问题直接告诉你
2. **上架当天**：给这个群发消息：*Askfolio is live! If it helped you, a rating on the App Store would mean a lot: <链接>*。**只请真实用过的人评、不要求给 5 星、不送任何东西换评价**（违反苹果规定，会被下架）
3. **App 里的评分弹窗**：在「第一次全对通关」这种开心的时刻用苹果自带的评分弹窗问一次。这要改代码、要重新打包，设计见 [`../ideas/platform/review-prompt.md`](../ideas/platform/review-prompt.md)
4. **每天回复 App Store 的评价**（App Store Connect →「评分及评论」）：差评尤其要回，说明会怎么改；改好了再回复一次。回复是公开的，别人也看得到

---

## 五、媒体资料包（press kit）

博主、媒体、Product Hunt 要素材时一次给全。放在官网落地页上一个「Press kit」链接（压缩包）：

| 内容 | 来源 |
|---|---|
| App 图标（PNG 和 SVG） | `apps/mobile/assets/icon.png`、`icon.svg` |
| Agent 机器人形象（SVG，四种表情） | `apps/mobile/store/brand/agent-robot-*.svg` |
| 字标 askfolio.（透明背景） | 还没有单独的文件，要导出一份 |
| 商店截图 6 张 | `apps/mobile/store/screenshots/en-v2/` |
| 完整版宣传片链接 + 竖屏版文件 | `apps/mobile/store/video/youtube/` |
| 一句话、一段话、三段话的介绍 | `app-store-listing.md` 的文案 |
| 作者介绍（2–3 句，带照片可选） | 你来写：谁、为什么做 |
| 联系方式 | 一个专门的邮箱（不要用私人邮箱） |

---

## 六、长期能被搜到的内容（文章）

视频一周后就没人看了，**文章能被 Google 搜到好几年**。放在官网（比如 `/blog`），每篇结尾放下载按钮。上线后每两周写一篇，先写下面这些（标题英文，按搜索习惯起）：

| 标题 | 讲什么 | 可以改写的已有笔记 |
|---|---|---|
| How to Study with Spaced Repetition (Without Making Flashcards) | 间隔复习是什么、为什么有效、怎么排复习 | `docs/learning/learn/spaced-repetition.md` |
| How to Turn a PDF into Practice Questions | 从一份讲义到一套练习题的方法 | `docs/learning/rag/rag.md`（切分成小节的部分） |
| The Feynman Technique: Learn Anything by Explaining It | 用自己的话讲一遍为什么有用 | 「用自己的话讲」题型的设计 |
| Can You Trust AI for Studying? Why Sources Matter | AI 会编、怎么让回答有出处（讲给学生听的 RAG） | `docs/learning/rag/` |
| Active Recall vs. Rereading: What the Research Says | 「读三遍还是忘」的原因 | — |
| How to Study for Finals in One Week | 期末一周怎么排 | — |

**写法**：标题就是别人会搜的问题；第一段直接回答；中间讲方法（不是广告）；最后一段才提 Askfolio。每篇 1000–1500 词，配 2–3 张截图或视频截图。

---

## 七、你出镜（或出声）的视频

TikTok、Reels 上真人内容通常比动画好很多，「我一个人做了这个 App」的故事也最适合 LinkedIn、Reddit 和面试。**英语不好也能做**，三种做法按难度排：

| 做法 | 怎么拍 | 要说英语吗 |
|---|---|---|
| **A. 不说话 + 屏幕大字**（推荐先做） | 拍手拿手机、桌面、课本的真实画面，配屏幕上的大字幕（就是 TikTok 上常见的「POV」视频） | 不用 |
| **B. 说中文 + 英文字幕** | 你对着镜头说中文，配英文字幕。「一个中国开发者做的学习 App」本身就是看点 | 不用 |
| **C. 你的画面 + AI 旁白** | 你出镜或只出手，旁白用和宣传片同一个 Zephyr 声音念英文 | 不用 |

**脚本 1：POV（做法 A，15 秒）**

| 秒 | 画面 | 屏幕大字 |
|---|---|---|
| 0–2 | 桌上摊开一本厚课本，手翻得很烦躁 | *POV: finals in 3 days and you've read this 3 times* |
| 2–5 | 手机对着课本一页拍照 | *so I made my notes quiz me* |
| 5–9 | 录屏：问一个问题，回答里点角标看到原文 | *every answer shows where it came from* |
| 9–13 | 录屏：做一道「用自己的话讲」，看到批改和追问 | *and it tells me exactly what I missed* |
| 13–15 | 手把手机放下，比个 OK | *Askfolio · link in bio* |

**脚本 2：我做了这个（做法 B 或 C，30 秒）**

| 秒 | 画面 | 说的话（中文）/ 英文字幕 |
|---|---|---|
| 0–3 | 你对着镜头（或只拍手和电脑） | 我一个人花了三个月做了一个 App。 / *I spent 3 months building an app, alone.* |
| 3–8 | 电脑上的代码、架构图快速闪过 | 因为我发现，书读三遍还是记不住。 / *Because reading something 3 times doesn't mean you remember it.* |
| 8–16 | 手机录屏：上传 → 提问 → 看出处 | 它只根据你自己的笔记回答，每句话都标出处。 / *It answers only from your own notes, and shows the source.* |
| 16–25 | 手机录屏：出题 → 作答 → 追问 → 全对彩蛋 | 然后 AI 根据你的笔记出题，批改，追问你漏掉的地方。 / *Then an AI tutor quizzes you, grades you, and follows up on what you missed.* |
| 25–30 | 你拿着手机对镜头 | 现在上架了，叫 Askfolio。 / *It's called Askfolio. It's on the App Store now.* |

**脚本 3：技术向（LinkedIn / Reddit，60 秒，做法 B 或 C）**

讲三件事，每件配一张图（架构图用 `docs/architecture.md` 里的两条链路）：
1. 回答怎么做到有出处（检索 → 只用检索到的段落回答 → 引用编号对到原文）
2. 出题的 agent 怎么决定下一步（LangGraph 的图：出题 → 批改 → 追问）
3. 一个人怎么把它做出来、上线到 App Store（网页、桌面、手机共用一套后端）

拍的时候：手机竖着拍、自然光、背景整洁；一条拍不好就分段拍，剪辑我来做（配字幕、配乐、调节奏、加 Askfolio 的片头片尾）。
