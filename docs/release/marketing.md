# 营销：上架前后要做的事（操作步骤）

> 照着做的步骤。每条视频的文件、发布日期、文案见 [`video-catalog.md`](video-catalog.md)，发布策略见 [`../ideas/platform/launch-media.md`](../ideas/platform/launch-media.md)；账号怎么注册、怎么避免限流见 [`social-accounts.md`](social-accounts.md)；文章见 [`blog.md`](blog.md)；定价见 [`pricing.md`](pricing.md)；上架流程见 [`checklist.md`](checklist.md)。
> 状态：2026-11-28 写好；2026-11-29 定了上架日期（见下面「定下来的时间安排」），已提交审核。苹果的后台常改，下面的菜单路径以当时 App Store Connect 里看到的为准。

## 定下来的时间安排（2026-11-29）

**12 月 8 日（周二）上架；1 月再用一个更新提第二次推荐。**

| 日期 | 做什么 |
|---|---|
| 11/29 | ✅ 已提交审核（构建版本 7，发布方式选「手动发布」） |
| 11/30 | ✅ 已提交推荐提名「Askfolio Launch」（App Launch，日期 12/8，素材：官网 + Google Drive 素材文件夹；怎么填见第二节）。提交后的提名还能改一部分（类型和 Related Apps 不能改），TestFlight 公开链接有了可以补进素材 |
| 12/1 左右 | 审核通过后**先不点 Release**，停在「Pending Developer Release」（可以停几周，不会过期） |
| 12/1–12/7 | TestFlight 外部测试群（先过一两天的 Beta 审核，再试用几天）；生成各平台的追踪链接（第一节）；在「价格表」排好 1/12 涨价 |
| **12/8（周二）** | **北京时间晚上 9–10 点**点 Release（= 美国东部 12/8 早上 8–9 点：只上海外区，按美国的一天开始算；提名表单里填的也是北京时间 12/8）；Vercel 设 `NEXT_PUBLIC_APP_STORE_URL` 和 `NEXT_PUBLIC_LAUNCH_PRICE_UNTIL=2027-01-12`；朋友群评分；按 `launch-media.md` 发视频 |
| 12/8–12/20 | 每天回评论；做 1.0.1（App 里的评分弹窗 + 第一周的问题），**赶在 12/22 前送审**（苹果大约 12/23–27 圣诞停审） |
| 12 月上中旬 | 用 1.0.1 提第二次推荐，类型 **App Enhancements**，时间点填 1/5，主题「新年计划 / 新学期」 |
| 2027-01-12 前后 | 价格自动涨到 2.99 美元 |

### 这周（12/1–12/7）要办的，办完打勾

> 都在仓库的文档里，换一台电脑 `git pull` 就能接着做。只在本机的东西：**发布包**（`apps/mobile/store/publish/`，不进 git）在新电脑上用 `python3 scripts/publish-kit/build.py 2026-12-01 2026-12-08` 重新生成；**素材文件夹**在 Google Drive 上（链接已填进推荐提名），和电脑无关。

- [ ] **数据库备份恢复演练**（上架前必做）：Atlas 上确认有每天的快照，恢复到一个临时的新集群看数据在不在，步骤见 `docs/engineering/fault-drills.md` 最后一节
- [ ] **花费和出错率报警**：Sentry 里按 `checklist.md` 的「Sentry 报警规则」设好（报警来了怎么办见 `operations.md`）（2026-11-30 在另一个会话里做）
- [ ] **按发布包发视频**：12/1、12/2、12/5 各一条，几点发、发什么见 `apps/mobile/store/publish/README-1201-1208.md`（账号注册见 `account-signup.md`）
- [ ] **TestFlight 外部测试群**：先过一两天的 Beta 审核；有了公开链接，补进推荐提名的 Supplemental Materials（第二节）
- [ ] **分享进来在真机上测一遍**：TestFlight 装的正式包，从文件 App / 微信 / 邮件 / Safari 分享到「Save to Askfolio」（`checklist.md` 第五节）
- [ ] **排好 1/12 涨价**：价格表里加一条 2027-01-12 → 2.99 美元（`pricing.md` 第二节）
- [ ] **追踪链接**：每个平台一条，`ct` 的名字见第一节；`ct=website` 那条上架日填进 Vercel
- [ ] **Hacker News 账号**：注册后先正常评论几次，上架日发 Show HN（第八节 3）
- [ ] **登记 BetaList、Indie Hackers**（第八节 2）
- [ ] **博主名单**：20 个左右记成表，上架后第一周发邮件（第三节）
- [ ] **审核通过后**：看左边栏有没有「促销码」，决定送博主用促销码还是礼品卡（第三节）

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
| 上架前 1–2 周 | 注册账号、养号（`social-accounts.md`）；拉一个 TestFlight 朋友群；准备博主名单和邮件；做好每个平台的追踪链接；登记产品目录网站 | 四、三、一、八 |
| 上架当天 | 朋友群下载 + 评分；按发布计划发帖；Show HN | 四、八 |
| 上架后第 1–4 周 | 每天回评论和 App Store 评价；第 1 周给博主发邀请 | 四、三 |
| 上架后第 1–2 周 | 设好 App Store 关键词和 In-App Event；Apple Search Ads 小预算试投两周 | 八 |
| 上架后长期 | 每两周写一篇能被搜到的文章；公开开发（build in public）；找学生和老师；看追踪数据决定在哪个平台加力 | 六、八、一 |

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

**什么时候交**：越早越好。苹果的两处说明不一致：一处写「至少提前 3 周」，另一处写「至少提前两周，最好提前三个月」。我们 11/30 交、12/8 上架，只提前 8 天，**照样交**：不花成本，而且 1 月的第二次提名（App Enhancements）会有一个月的准备时间。

**编辑看什么**（苹果原话的意思）：没有固定清单；看体验和界面设计、新意、无障碍、本地化，以及商店页本身（截图、预览视频、描述、评分）。介绍里要写清楚**这次提名的是什么、为什么现在、有什么特别**。

### 1. 提交前准备（约 30 分钟）

| 要准备的 | 怎么做 | 用在表单哪里 |
|---|---|---|
| 一个公开的素材文件夹链接 | 在 Google Drive 或 iCloud Drive 建文件夹 *Askfolio press kit*，设成「有链接的人都能查看」，放进：宣传片 `apps/mobile/store/video/askfolio-promo-1080x1920.mp4`、App 预览 `askfolio-app-preview-886x1920.mp4`、截图 `apps/mobile/store/screenshots/en-v2/`（iPhone 和 iPad 各 6 张）、App 图标 `apps/mobile/assets/icon.png` | Supplemental Materials |
| 官网能打开 | 用手机打开 `https://askfolio.net`，确认没登录时看到的是落地页 | Supplemental Materials |
| （可选）TestFlight 公开链接 | 外部测试群通过 Beta 审核后才有；如果提名提交以后还能编辑素材就补上，不能就算了 | Supplemental Materials |

YouTube 账号暂时不开（见 `social-accounts.md`），所以视频放网盘文件夹，不放 YouTube。

### 2. 逐项填写

入口：App Store Connect → 「App」→ 选 Askfolio → 左边栏「推荐」（Featuring）→「提名」（Nominations）→「+」（第一次要先点 Get Started）。需要账户持有人、管理员、App 管理或营销角色，个人账号就是账户持有人。

| 顺序 | 字段 | 填什么 |
|---|---|---|
| 1 | 名字（只给自己看） | `Launch – Dec 2026` |
| 2 | Choose a Type | **App Launch**（**提交后不能改**） |
| 3 | Description | 下面的英文 A |
| 4 | Choose a Publish Date | 选 **Day**，**Dec 8, 2026**。日期按你电脑的时区算，填北京时间的 12/8 就对（我们是北京时间 12/8 晚上点 Release） |
| 5 | Related Apps | 默认已经勾了 Askfolio（灰色，改不了），别的 App 不要勾（**提交后不能改**） |
| 6 | Platforms | iOS（iPhone 和 iPad） |
| 7 | Relevant Countries or Regions | 保持默认的 All，不用去掉中国大陆和欧盟：这里只是告诉编辑「在哪些地区推荐有意义」，不决定 App 在哪里卖，没上架的地区编辑本来也推荐不了 |
| 8 | Localizations | English (U.S.)（商店页只有英文） |
| 9 | In-App Events | 不填 |
| 10 | Supplemental Materials（最多 5 个链接） | ① `https://askfolio.net` ② 素材文件夹链接 ③（有的话）TestFlight 公开链接 |
| 11 | Helpful Details | 下面的英文 B |

最后先点 **Save as Draft**，从头看一遍，再点 **Submit Nomination** → 弹窗里 **Submit**。

**A. Description**（上限 1000 个字符，这段约 890）

> Askfolio is a new study app for iPhone and iPad, launching December 8 as university finals begin.
>
> Students add their own course material (PDFs, Word files, notes or photos of textbook pages) and ask questions in plain language. Every answer comes only from their documents and cites the exact passage, so they can check it before an exam. If the answer isn't there, Askfolio says so instead of guessing.
>
> The same material becomes practice: quick checks, flashcards and "explain it in your own words" questions, graded against the key points with a follow-up on what was missed, and reviews scheduled with spaced repetition. A study report shows what's mastered and what to review next.
>
> Students can tell Askfolio who they are and what they're studying for (an exam, a job interview or just to learn), and examples and questions lean toward that goal.
>
> One-time purchase, no subscription.

**B. Helpful Details**（上限 500 个字符，这段 474）

> Solo indie developer. Answers come only from the student's own files, each citing the exact passage, unlike chatbots that answer from the internet, which is what worries students and teachers at exam time. Private libraries; the app asks consent before sending anything to AI providers, and data can be deleted in-app. Practice can be answered by voice, and it follows system light/dark mode. Works on the web too. Timed for December finals; 1.0.1 planned for late December.

### 3. 交了以后

- 苹果**不会通知「没选上」**，选上了也不一定提前说。如果在考虑你，会给有管理员 / App 管理 / 营销角色的人发邮件要宣传图（不带字的主视觉、App 图标等）：**看到就尽快回**，素材用上面那个文件夹，缺什么再做
- 状态在「提名」列表里能看到（草稿 / 已提交）
- 1 月的第二次提名：12 月上中旬，1.0.1 送审后，回到这里点「+」，类型选 **App Enhancements**，日期填 1/5，介绍写 1.0.1 新增的东西和「新年 / 新学期」；可以用「复制」（Duplicate）从这次的提名开始改，但日期、平台、素材链接不会被复制，要重新填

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

视频一周后就没人看了，**文章能被 Google 搜到好几年**。博客已经做好：`askfolio.net/blog`，第一篇《Active Recall vs. Rereading》已写好。放在哪、怎么写一篇新文章、写作计划（每两周一篇，排到 2027 年 2 月）、转发到 Medium / dev.to / LinkedIn 的做法、Google Search Console 的设置，都在 [`blog.md`](blog.md)。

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

---

## 八、还能做的推广（2026-11-29 补充）

### 1. 落地页留邮箱（要先决定）

还没上架时，落地页的下载按钮是「Coming soon」，感兴趣的人没地方留下联系方式。加一个留邮箱的框，12/8 给这些人发一封「上线了，首发价到 1/12」。主动想要的人比关注者值钱。

**要改代码，也要改隐私政策**（现在写的是「我们不存邮箱」），所以先记在 [`../ideas/platform/email-waitlist.md`](../ideas/platform/email-waitlist.md)，作者定了再做。

### 2. 登记到产品目录网站（上架前后，半天）

每个都是一条免费外链（对 Google 排名有用）加一点流量。资料统一用：名字 Askfolio、一句话 *Turn your notes into a tutor that quizzes you*、介绍用 `app-store-listing.md` 的宣传文本、图用商店截图 en-v2、视频用完整版 YouTube 链接、链接用官网（带 `?ref=<网站名>` 方便在网站数据里区分）。

| 网站 | 什么时候 | 怎么填 / 注意 |
|---|---|---|
| **BetaList**（betalist.com） | 上架前（现在就可以） | 收「还没上线的产品」；免费排队要几周，付费可以加快（不必） |
| **Indie Hackers**（indiehackers.com → Products） | 上架前 | 个人账号建产品页；之后发「上线了」帖、每月更新一次数据 |
| **AlternativeTo**（alternativeto.net） | 上架日 | 添加 Askfolio，并标成 **Quizlet、NotebookLM、Anki** 的替代品：搜这些产品替代品的人会看到 |
| **There's An AI For That**（theresanaiforthat.com） | 上架日 | AI 工具目录，分类选 Study / Education；免费提交排队较久 |
| **Futurepedia**（futurepedia.io） | 上架日 | 同上 |
| **Uneed**、**Microlaunch**、**Peerlist Launchpad** | 上架后几周，错开 Product Hunt | 小一些的发布平台，各自有每周榜单 |
| **SaaSHub**（saashub.com） | 上架后 | 同 AlternativeTo，可以标替代品 |

记一张表：网站 / 提交日期 / 上线日期 / 链接 / 带来的访问。网站现在**没有访问统计**，看不到每个网站带来多少人；要看的话得先开访问统计（也记在 [`../ideas/platform/email-waitlist.md`](../ideas/platform/email-waitlist.md) 里，和留邮箱一起决定）。

### 3. Hacker News「Show HN」（上架日或之后一两天，美国东部早上 8–10 点）

HN 的读者是程序员，在意「怎么做的」，适合讲技术。**用个人账号**，账号最好提前注册、先正常评论过几次。

- **标题**（平实，不加感叹号和营销词）：`Show HN: Askfolio – a study app that answers only from your notes and quizzes you`
- **链接**：官网 `https://askfolio.net`（不要直接放 App Store：HN 的读者很多用安卓或电脑，网页版能直接试）
- **第一条评论**（自己发，讲清楚是什么、怎么做的、想要什么反馈）：

  > Hi HN, I built Askfolio to learn RAG and LangGraph, and it turned into something I use for studying.
  > You upload your notes (PDF, Word, a photo of a page, or a web page). Answers come only from your documents, with a citation to the exact passage. Then an agent built with LangGraph writes questions from each section, grades what you write against the source, and asks a follow-up on what you missed.
  > Stack: Next.js and Expo on the front, FastAPI and MongoDB on the back. Happy to go into the retrieval and the agent design. There's a free daily limit, or you can bring your own API key.
  > I'd love feedback on the practice flow: what would make you actually use it before an exam?

- 当天一直在评论区回复；**不要叫朋友去点赞**（同一网络的投票会被识别，帖子会被降权）

### 4. App Store 页面优化（上架后第 1–2 周开始，之后每月看一次）

商店页决定「搜的人能不能找到」和「看到了会不会下载」。现在的副标题、关键词在 `app-store-listing.md`。

1. **关键词**：上架一两周后，App Store Connect → App 分析 →「获客」看「App Store 搜索」带来多少下载；用下面第 5 点 Search Ads 试出来的高转化词替换效果差的词（关键词改了要随新版本一起提交）
2. **前三张截图最重要**：大多数人只看到前三张就决定了。按转化率调整顺序（App 分析 →「指标」→ 商店页转化率）
3. **In-App Events（App 内活动）**：上架后可以建活动卡片，会出现在搜索结果和 App 页面上，相当于多占一个位置。适合的活动：*Finals Week Prep*（12 月、5 月）、*New Year Study Reset*（1 月）、*Back to School*（8–9 月）。App Store Connect → 选 Askfolio →「App 内活动」→ 新建：活动名（30 字符内）、简短描述、长描述、一张 1920×1080 的卡片图、开始结束时间（最长 31 天），要过审，提前一周提交
4. **评分**：见第四节；评分数量和分数也直接影响搜索排名

### 5. Apple Search Ads 小预算试投（上架后，两周，可选）

不是为了买量，是为了**花一点钱知道哪些搜索词能带来下载**，再把这些词用到免费的关键词里。

1. searchads.apple.com 用开发者账号登录 → 选 **Advanced**（Basic 不让选关键词）→ 付款方式
2. 建一个活动：国家选美国，每日预算 5–10 美元；广告组里手动加 10–20 个关键词，比如 `study app`、`flashcards`、`quiz maker`、`pdf study`、`exam prep`、`ai tutor`、`notes quiz`，匹配方式选「完全匹配」；再开一个「搜索匹配」（Search Match）的广告组让苹果自己找词
3. 两周后看「关键词」报告：每个词的花费、点击、下载、每次下载的成本（CPA）。把 CPA 低、下载多的词放进免费关键词；没有下载的词停掉
4. 总花费控制在 100–150 美元；之后要不要长期投，看一个下载值多少钱（现在买断 0.99 / 2.99，长期投大概率不划算）

### 6. 直接找学生和老师（长期）

刷到视频的人很快就走了；在学习社群里认识你的人留得久。

- **Discord 学习服务器**（比如 Study Together 这类大服务器，和各专业、各考试的小服务器）：先当普通成员参与；有「自我推广」或「资源分享」频道的，按规则发一次
- **大学的 subreddit**（r/<学校名>）和备考版（r/MCAT、r/APStudents 这类）：**先读规则**，多数不让推广；能发的用「我做了这个，期末周免费试用，想听意见」的口气
- **老师和助教**：老师推荐给整个班的效果最好。找教育类博主和老师社群（X 上 #EduTwitter、LinkedIn 上的教育工作者），发一封短邮件，讲「学生用自己的讲义练习，答案带出处，不会胡编」，附 TestFlight 或促销码
- **校园大使**（以后）：有了一些用户后，每个学校找一个学生，给他们推荐码和小礼物

### 7. 公开开发（build in public，长期，个人号）

在 X 和 LinkedIn 上用个人号持续分享做产品的过程：每周一两条。这批关注者以后的作品也用得上（见 `social-accounts.md` 第一节）。

可以发的：
- **数字**：下载量、收入、转化率、哪个平台带来的用户（真实数字，好坏都发；「上架第一周卖了 37 份」这种比「我们很成功」吸引人得多）
- **决定和理由**：为什么买断不订阅、为什么 12/8 上架、为什么回答只用你的文档
- **技术细节**：一张架构图 + 一段话；一个 bug 怎么查出来的
- **失败和教训**：比如宣传片第一次插入的片段为什么被推翻重做
- 节点：上架、第 100 / 1000 个用户、第一次被苹果推荐（如果有）、第一个差评和怎么改的

格式：第一句就是结论或数字；配一张截图；话题标签 `#buildinpublic #indiehackers`。

