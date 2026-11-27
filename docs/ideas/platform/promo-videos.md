# 宣传视频策划：完整版 + 模块视频 + 亮点短视频

> 状态：策划（2026-11-26）。agent 镜头和机器人形象已定稿（第二节），完整版做横屏 + 竖屏两版，9 条亮点短视频都做；等手机端新样式定下后统一重录。手机端新功能打磨好之前不录新功能；现有视频要按新样式重录（结构、节奏、标题、旁白都不变，只换手机画面）。

## 一、现在有什么

| 视频 | 形式 | 时长 | 用途 |
|---|---|---|---|
| 宣传片（完整介绍） | 动画 + 截图 | 27 秒，旁白版 32 秒（片头即开场） | 社交媒体、App Store 预览 |
| 模块 1 建库和提问 / 模块 2 学习 / 模块 3 报告和辅导 | 真实录屏 | 接片头后 32–34 秒，旁白版 38–43 秒；App Store 版不接片头，29–30 秒 | 社交媒体、YouTube、App Store 预览 |
| 白天黑夜、iPhone 和 iPad | 动画 + 截图 | 接片头后 16 秒，旁白版 18 秒；App Store 版 15 秒 | 社交媒体、YouTube、App Store 预览 |

统一的风格（以后所有视频沿用）：粉彩底色（淡紫、奶油黄、薄荷绿、天蓝）、圆形扩开的转场、顶部标题加一行小字、手机画面上的触点圆圈和放大镜头、App 图标收尾；旁白是 Zephyr 女声，语气清晰、明亮、活泼，不配音乐。

**品牌片头（2026-11-26 定稿）**：直接沿用宣传片开头的动作，不另做花样（试过加弹跳形变、星星、遮罩、圆形展开，都不如原版干净）。淡紫底，Folio 转着弹进来，`askfolio.` 逐字浮起，然后标语淡入；2 秒时 Folio 眨一下眼。全长 3.2 秒，停在最后一帧，下一幕怎么转场由各条视频自己决定。配了几个自己合成的轻音效（风声、落地「啵」、每个字母一个音阶小音符、眨眼），可以商用。文件在 `apps/mobile/store/video/brand/askfolio-intro-{portrait,landscape}[-tagline].mp4`：竖屏、横屏各一版，带 `-tagline` 的有标语，给完整版用。画面源文件是同目录的 `intro.source.html`，改尺寸用 `?w=&h=&tag=0|1`。

**每条视频都以品牌片头开场（2026-11-26 定）**：
- 片头放 2.6 秒，然后正片从 Folio 所在的位置用一个硬边的圆扩开，0.6 秒铺满画面（缓入缓出，和视频里幕与幕之间的转场是同一种），声音同时交叉淡入。脚本：`apps/mobile/store/video/brand/add-intro.sh <片头> <正片> <输出>`。
- 模块视频和短视频用不带标语的片头，完整版用带标语的。主宣传片本来就用这套动作开场，不再另接，只补上了同样的音效。
- **App Store 预览（886 宽）不接片头**：App Store 要求预览视频 15–30 秒，而且自动播放时最先看到的应该是 App 画面。超过 30 秒的整体略微加速压到 30 秒以内（学习 31.4 → 29.9 秒、报告 30.3 → 29.9 秒），不到 15 秒的让结尾图标多停一会儿（白天黑夜 13.2 → 15.2 秒）。

**每条视频配一张封面**（`apps/mobile/store/video/covers/`，1080×1920）：从视频里挑最能概括这条视频、画面完整的一帧（标题、手机画面都完整，不在放大镜头或转场中间），不一定是第一帧。无声版和旁白版共用一张。

## 二、agent 镜头：机器人 + 真实录屏（2026-11-26 定稿，样片：`apps/mobile/store/video/shorts/askfolio-short-3-questions-*.mp4`）

**想表达什么**：题目不是从题库里随机抽的。一个 agent（LangGraph 驱动）读你的笔记、出题、批改、决定下一步、讲清你漏掉的点。这是 Askfolio 和普通刷题 App 最不一样的地方。

### agent 的固定形象（以后所有体现 agent 的视频都用它）

素材在 `apps/mobile/store/brand/agent-robot-{normal,scan,think,happy}.svg`。

- 样子：Folio 的文档形身体（淡紫 + 右上角折角）、两侧深色耳朵条、黄色方块天线、深色面罩里两只发光的薄荷绿眼睛、粉色脸颊，**不画嘴**。平涂，和 Folio、App 图标同一套画法
- 四种表情，对应 agent 正在做的事：

  | 表情 | 眼睛 | 什么时候用 |
  |---|---|---|
  | normal | 两个圆点 | 待命、读文档、出题 |
  | scan | 一道来回伸缩的光条，天线闪 | 批改、检查你的回答（配一束扫向手机的光） |
  | think | 一只眼变成「?」，歪头，天线闪 | 做决定（配一个分叉，选中的那条路亮起来） |
  | happy | 两道弯月 | 讲解完、答对了 |

- **以后所有体现 agent 能力的视频都要出现这个形象**：知识图谱、自适应辅导、智能体式检索等。它只代表「一个 agent」，不画成好几个机器人，宣传上不夸大成「多智能体」

### 画面结构

- **手机是主角**：整台手机放进画面（宽 640，底部圆角露出来），播放真实录屏
- **机器人在手机左侧边上**（宽约 210），有动作：题卡从它身上沿弧线飞进手机、扫描光扫过你的回答、在分叉前歪头选路
- 机器人旁边弹出小标签，写的是**后端真实的数据**（批改出的「Covered / Missing」、追问、出处文档名），不编造
- 每一幕一个大标题 + 一行小字 + 一种底色（从中间圆形扩开切换），开头第一帧就是结论标题，结尾 1 秒图标收尾

### 节奏（按 Shorts 观众的习惯）

- 每幕 5–8 秒；旁白说完后留 1 秒以上；大标题至少停 2 秒（每秒读 3–4 个英文词）
- 关键动作放慢到 1 秒左右（题卡飞入、扫描、选路）；真实操作（打字）接近原速；等 AI 处理的部分快进到 1 秒多
- 一条 25–35 秒

### 「Folio 怎么出题」这一条的四幕（S3）

1. It writes a question just for you：题卡飞进手机 → 你作答
2. It checks what you got：扫描 → 「✓ Covered / ! Missing」
3. Then it decides what's next：思考 → 分叉 → 选中「Follow up」→ 指向追问
4. **And helps you get it right**：你补答**答对**（绿色「That's the missing piece.」，下面照样有讲解和原文出处）→ 笑眼。旁白：It asks a follow-up and helps you close the gap, right from your notes.（重录时补答要写出漏掉的那一点；产品流程见 `app/modules/learn/graph/nodes.py`：漏了要点才追问，每题最多一次，补答后都会给讲解和出处）

### 在其他视频里怎么用

- 模块视频里本来在「等待」的地方（出题中、准备中、文档处理中），换成 3–4 秒的机器人镜头
- **App Store 预览版不加**（苹果要求预览视频主要是 App 真实画面），YouTube 和社交媒体版加

## 三、完整版（YouTube 主视频，约 60 秒，横屏 16:9 和竖屏 9:16 各一版）

开头接带标语的品牌片头；不提价格；只讲「问题 → 痛点 → 主流程」。

| 段落 | 画面 | 大标题 | 旁白（Zephyr） |
|---|---|---|---|
| 片头 | 品牌片头（带标语） | — | — |
| 痛点（约 2.6 秒，点到为止） | 插画：PDF、DOC、MD 和拍下来的课本照片在 1.3 秒内落成乱糟糟的一堆；Folio 埋在最下面，只露出眼睛 | Read it three times. Still forget it? | Read it three times, and still forget it? |
| 答案登场 | Folio 从文件堆里弹出来，文件收拢成整齐的一摞，飞走 | Meet Askfolio | Meet Askfolio. It turns your notes into a tutor. |
| 建库（含拍照） | 录屏：新建资料库 → 上传 2 个 PDF、1 个 Word → Scan pages 选一张课本照片 → 识别出文字，展开看原图和文字 → 放进资料库 → 处理完成 | Bring your notes | Add PDFs and Word docs, or just snap a photo of a page. Folio reads it all and splits it into sections. |
| 提问 | 录屏：提问 → 回答 → 点出处看原文 | Ask, and see the source | Ask anything. Every answer comes from your notes, with the exact passage it came from. |
| 学习（agent） | S3 的四幕，1.5 倍速 | S3 自带的四个标题 | Then practice. An AI agent writes questions from your notes, checks what you got, and follows up until you get it right. |
| 进度 | 录屏：学习进度 → 文档的小节等级 → 新报告 | Watch it stick | Watch every section level up, and see exactly what to review next. |
| 结尾 | 图标、Askfolio、On the App Store；机器人从图标后面探出头，眨眼变笑眼 | — | Askfolio. Ask your docs, then practice. |

- 「More ways」预告位：等知识图谱这些功能上线，插在「进度」和「结尾」之间。
- 横屏：标题在左，画面在右；S3 那段用 S3 的横屏版式（`s3d.html?layout=landscape`），底色铺满全屏。
- 拍照上传这段的素材：课本那页是做出来的照片（真实内容，讲 embedding），PDF 和 Word 由示例文档转换。网页预览里「从相册选」发出去的不是文件（按手机的方式组的表单），录制时在脚本里把请求换成真正的照片，后端照常用 Gemini 识别。

## 四、亮点短视频（YouTube Shorts / 社交媒体，竖屏）

开头接**快速片头**（`askfolio-intro-portrait-fast.mp4`：同样的动作两倍速，1 秒后正片就从 Folio 的位置扩开），这样第 1 秒多一点就看到结论标题。每条的第一个标题就是结论，结尾 1.5 秒图标收尾。

| # | 标题 | 素材和做法 |
|---|---|---|
| S1 | Answers with sources | 模块 1 的录屏：先停在带角标的回答上（结论）→ 提问 → 点出处看原文 |
| S2 | How Folio finds the answer | 检索动画：三份文档拆成 14 张小节卡片（真实小节名）→ 和问题最相关的两张亮起（这次提问实际引用的那段覆盖的两节）→ 只根据它们作答，带角标和出处 |
| S3 | How Folio writes your questions | 机器人 + 录屏四幕（第二节），第 4 幕补答答对 |
| S4 | Explain it in your own words | 模块 2 的讲解题录屏 |
| S5 | Flashcards | 模块 2 的闪卡录屏，结尾是全对彩蛋 |
| S6 | Level up to a gold star | 学习进度圆环 → 文档的小节等级 |
| S7 | Your study report | 模块 3 的报告录屏：数字 → 进度条 → Folio 的点评和下一步 |
| S8 | A tutor that adapts | 机器人 + 录屏：读报告定三个目标 → 看你答对 → 选路「Ask: a flashcard」（这一轮真实的决定：「You got the first question right, so let's try a flashcard」）→ 3 of 3 goals |
| S9 | Day and night, iPhone and iPad | 现有那支，换成快速片头 |

每条按旁白排节奏：一组画面配一句，旁白说完至少留 1 秒，大标题至少停 2 秒多。

## 五、进度（2026-11-26）

1. ✅ 手机端新样式下重录全部录屏（模块 1、2、3，S3 的两段，完整版的建库 + 拍照 + 提问），截图重截。
2. ✅ 模块视频 1–4 和宣传片换成新画面，每条接品牌片头、配封面；App Store 版不接片头，时长压进 15–30 秒。
3. 🟡 短视频 S1–S9 和完整版（横 / 竖）：画面和封面都做好了，已放进 `shorts/`、`youtube/`、`covers/`。除了 S9，现在都是**无声版**：新旁白 30 句等免费额度生成（每天有上限），生成后按旁白长度排节奏、合成，原地替换。
4. ✅ 模块视频的 YouTube 版和社交媒体版（1080 宽）把「等待」的地方换成 3.4 秒以上的机器人镜头，手机往右让出位置，旁边的标签写真实发生的事（App Store 版不加）：
   - 模块 1 文档处理中：Reading 3 documents → 14 sections, ready
   - 模块 2 出题中：Reading "Text becomes tokens" → Writing 10 questions；批改中（扫描眼）：Checking your answer
   - 模块 3 准备练习：Reading your report → 3 goals from your weak spots；一轮练习（思考眼）：Explain, or ask? → Ask: a flashcard

## 六、已定的事

1. 完整版横屏、竖屏都做。
2. agent 镜头的做法和机器人形象见第二节。
3. 亮点短视频 9 条全做。
4. 新旁白文案（一组画面配一句，按顺序）；要改文案就要重新生成那几句：

| 视频 | 旁白 |
|---|---|
| S1 | Every answer shows where it came from. / Ask a question about your notes. / Tap the number, and see the exact passage. |
| S2 | Here's how Folio finds the answer. / It splits your notes into small sections. / Then picks the few that match your question best. / And answers only from those, with citations. |
| S3 第 4 幕（换掉原来那句） | It asks a follow-up and helps you close the gap, right from your notes. |
| S4 | Explain it in your own words. / Write what you understand, like you're telling a friend. / Folio checks it against your notes and fills in the gap. |
| S5 | Flashcards that know what you know. / Flip the card, then say how well you knew it. / Get them all right, and Folio throws a little party. |
| S6 | Watch every section level up. / From new, to familiar, to a gold star. |
| S7 | See what you really know. / Your study report counts what you've mastered. / And Folio tells you what to focus on next. |
| S8 | A tutor that adapts to you. / It reads your report and sets goals from your weak spots. / Then it decides: explain first, or ask a question. / Every goal, checked off. |
| 完整版 | Read it three times, and still forget it? / Meet Askfolio. It turns your notes into a tutor. / Add PDFs and Word docs, or just snap a photo of a page. Folio reads it all and splits it into sections. / Ask anything. Every answer comes from your notes, with the exact passage it came from. / Then practice. An AI agent writes questions from your notes, checks what you got, and follows up until you get it right. / Watch every section level up, and see exactly what to review next. / Askfolio. Ask your docs, then practice. |
