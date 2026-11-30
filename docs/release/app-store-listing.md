# App Store 上架材料（第一版草稿）

> 2026-11-27 起草。照着在 App Store Connect（appstoreconnect.apple.com）里填。英文是要填进去的内容，中文是给你看的说明。
> 第一版先上**海外区（不含中国大陆）**，商店语言用英文。隐私问卷的填法和网页的隐私政策（`/privacy`，文案在 `packages/core/src/locales/en/legal.ts`）一致，改了一边要改另一边。
> 方括号 `[ ]` 里的是要你定的。

---

## 一、新建 App（My Apps → ＋ → New App）

| 字段 | 填什么 | 说明 |
|---|---|---|
| Platforms | iOS | |
| Name | **Askfolio** | 商店里显示的名字，最多 30 个字符 |
| Primary Language | English (U.S.) | |
| Bundle ID | `app.askfolio.mobile` | 打开发版时 EAS 已经登记好了，下拉框里能选到 |
| SKU | `askfolio-ios` | 只给你自己看的编号，随便填，以后不能改 |
| User Access | Full Access | |

---

## 二、App 信息（App Information）

| 字段 | 填什么 | 说明 |
|---|---|---|
| Subtitle | **Ask & study your own documents** | 名字下面那一行，最多 30 个字符（这句正好 30） |
| Category | Primary: **Education**，Secondary: **Productivity** | |
| Content Rights | 选「**包含**第三方内容」，并勾选「有权使用」 | 2026-11-27 改：有了网页导入，用户能把别人网站的公开网页存进知识库（只存在自己的库里、带回原网页的链接、遵守网站的 robots.txt / noai 规则，见 `docs/ideas/rag/web-docs-source.md`）。原来写的「不包含」是只有上传文件时的说法 |
| Age Rating | 问卷里各项（暴力、色情、赌博……）都选 None；「无限制的网页访问」选 No | 生成式 AI 的回答只依据用户自己的文档。如果问卷里有关于 AI 聊天 / 用户生成内容的问题，如实选 Yes，评级可能变成 12+ 或 13+，不影响上架 |

---

## 三、价格（Pricing and Availability）

- **价格**：付费下载，首发 0.99 美元，第 4 周起 2.99 美元（具体怎么设、怎么排好涨价，见 [`pricing.md`](pricing.md)）
- **地区**：选全部，**去掉中国大陆**（国内上架要做 ICP 和生成式 AI 备案，以后再说）和**欧盟 27 国**（第一版先不上：欧盟要交易商的地址证明，还没拿到，补上的步骤见 `eu.md`）
- **iPad**：支持（`app.json` 里 `supportsTablet: true`），iPad 截图也要传

---

## 四、版本页（1.0 Prepare for Submission）

### 宣传文本 Promotional Text（最多 170 个字符，以后改不用重新审核）

```
Turn your notes, PDFs and docs into answers with sources, practice questions and a study report that shows what you've mastered.
```

2026-11-30 起每人有存储上限（30 份文档 / 约 1,500 页，见 `docs/ideas/engineering/storage-limits.md`）。买断制的 App 要让买的人事先知道，建议换成下面这句（142 个字符，没超 170）：

```
Turn your notes, PDFs and docs into answers with sources, practice questions and a study report. Holds up to 30 documents (about 1,500 pages).
```

首发价期间用 [`pricing.md`](pricing.md) 第二节第 4 步那句（也已经带上了上限）。

### 描述 Description（最多 4000 个字符）

```
Askfolio turns the documents you already have into something you can talk to and learn from.

Upload your notes, PDFs, Word files or Markdown, or scan printed pages with your camera. Then ask questions in plain language. Every answer is written only from your own documents and cites the exact passage it came from, so you can tap a source and read the original right away. If the answer isn't in your documents, Askfolio says so instead of making something up.

ASK YOUR DOCUMENTS
• Answers drawn only from your files, with numbered sources you can open
• Follow-up questions that remember what you were just talking about
• Harder questions are researched step by step across several documents, and you can see where it looked
• Your question history, kept per library

LEARN WHAT'S INSIDE
• Practice rounds written from your own material: quick checks, flashcards and "explain it in your own words"
• Explanations graded against the key points, with a follow-up question when something is missing
• Answer by voice if you prefer to talk it through
• A study report that shows what you've mastered, what you're still learning and what needs review
• An adaptive tutor round that focuses on your weak spots

YOUR LIBRARIES
• Organise documents into libraries for each subject, course or project
• Scan pages from books or handouts and keep the photos with the text
• Share files into Askfolio from other apps
• Use the website too: scan the QR code on the sign-in page and you're in
• Room for up to 30 documents (about 1,500 pages) across all your libraries, enough for a full term of courses. Once you reach it, delete some to add new ones; existing documents keep working

PRIVATE BY DESIGN
• Your libraries are private to you
• Delete any document, library or your whole account at any time
• Before you start, Askfolio explains what is sent to AI providers and asks for your permission
• Bring your own API key from a model provider if you prefer

Askfolio is made for students, self-learners and anyone who reads a lot for work: course notes, handbooks, specifications, reports.
```

### 关键词 Keywords（最多 100 个字符，英文逗号分隔，不加空格；不用重复名字和副标题里已有的词）

```
study,notes,pdf,flashcards,quiz,AI tutor,RAG,learning,revision,exam,reader,knowledge base,research
```

### 网址

| 字段 | 填什么 |
|---|---|
| Support URL | `https://askfolio.net/support` |
| Marketing URL（可选） | `https://askfolio.net` |
| Privacy Policy URL（在 App Privacy 页填） | `https://askfolio.net/privacy` |

### 版权 Copyright

```
2026 [你的名字或工作室名]
```

### 截图和预览视频

- 截图：`apps/mobile/store/screenshots/` 里的英文版（iPhone 6.9 寸 / 6.5 寸，iPad 13 寸）
- 预览视频（可选，最多 3 段，每段 15–30 秒）：`apps/mobile/store/video/` 里文件名带 `app-preview-886x1920` 的几段（886×1920 是 iPhone 6.9 寸的预览尺寸）

### 构建版本 Build

打正式包并上传后，在这里选它（见最后「提交顺序」）。

---

## 五、App 隐私（App Privacy → Get Started）

先回答：**Do you or your third-party partners collect data from this app? → Yes**。然后逐类勾选。下面每一类都是：**和用户身份关联（Linked to the user）= Yes，用于跟踪（Tracking）= No**。

| 类别（Data Type） | 勾选的项 | 用途（Purposes） | 依据 |
|---|---|---|---|
| Contact Info | **Phone Number** | App Functionality | 手机号登录（国内用户），用于再次登录 |
| Contact Info | **Name** | App Functionality | GitHub / Google / Apple 登录带来的名字，用户自己设的昵称 |
| User Content | **Photos or Videos** | App Functionality | 拍照上传的书页照片；用户设的头像 |
| User Content | **Other User Content** | App Functionality | 上传的文档、提问和回答、练习作答、学习报告 |
| Identifiers | **User ID** | App Functionality | 账号 id |
| Usage Data | **Product Interaction** | App Functionality | 每天用了几次回答、多少 token（免费额度和成本统计） |
| Diagnostics | **Crash Data**、**Other Diagnostic Data** | App Functionality | 服务端出错和 App 崩溃上报给 Sentry |

**不勾**的（我们不收集）：Email Address（不存邮箱）、Location、Contacts、Browsing History、Search History、Health、Financial Info、Purchases、Advertising Data、Audio Data（语音作答由苹果的语音识别在手机上转成文字，我们只收到文字）。

**Tracking：No**（没有广告、没有跨 App 跟踪，所以不用做 App Tracking Transparency 弹窗）。

---

## 六、审核信息（App Review Information）

| 字段 | 填什么 |
|---|---|
| Sign-in required | 勾上 |
| User name | `17200969774` |
| Password | `[你在 Railway 设的 ASKFOLIO_REVIEW_CODE]` |
| Contact（联系人） | [你的名字、能接电话的号码、邮箱]：只给苹果审核员用，不公开 |

**Notes（审核备注）**：

```
Demo account (no SMS needed):
1. On the sign-in screen, tap "Phone (China)" at the bottom.
2. Enter 17200969774 and tap "Get code".
3. Enter [REVIEW CODE]. (This number never receives SMS; the code above always works.)
You can also sign in with Apple.

The demo account already has libraries with documents, questions, practice rounds and a study report, so every feature can be tried without uploading anything.

Notes on features:
- Right after the first sign-in, the app explains what is sent to AI providers and to whom, and asks for consent. Tap "Agree and continue".
- After sign-in and the AI consent screen, a one-page "A bit about you" form appears (role and goals, optional). Tap "Skip for now" to go straight in.
- Answers and practice questions are generated by an AI model (Google Gemini) only from the user's own documents.
- Add from a web page: the user pastes a link to a public page (docs, articles); our server downloads that one page, respects the site's robots.txt and "noai" rules, and saves its text in the user's own library with a link back to the source. Pages behind a login are not imported.
- Content checks: every new document is checked with OpenAI's moderation service, and only illegal content (sexual content involving minors) is blocked. This is disclosed on the consent screen and in the Privacy Policy.
- Camera: used to scan printed pages into a library, and to scan the QR code on our website's sign-in page (askfolio.net/login) to sign in there.
- Microphone and speech recognition: optional, to answer practice questions by voice.
- "Save to Askfolio" share extension: share a PDF, Word or Markdown file from another app to add it to a library.
- Account deletion: Me → Delete account.
```

---

## 七、提交顺序

1. [x] 在审核账号里准备好示例内容（两个知识库、问答、练习、报告）
2. [x] App Store Connect：新建 App → 填第二到第六节
3. [x] 打正式包并上传（构建版本 7）：在 `apps/mobile` 下
   ```bash
   eas build --profile production --platform ios
   eas submit --platform ios --latest
   ```
   上传后在 App Store Connect 里等它处理完（十几分钟到一小时），版本页的「Build」里就能选到
4. [x] （建议）先通过 TestFlight 在自己手机上装正式包试一遍：连的是线上后端，登录、问答、Apple 登录、分享进来都走一下
5. [x] 版本页选上 Build（2026-11-29 已提交） → **Add for Review** → **Submit**。审核一般 1–3 天；被拒的话，Resolution Center 里会写原因，把原文发我
