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

**旁白和配乐（2026-11-28）**：7 句旁白（Zephyr）都配上了，每段的长度按旁白排：句子前留 0.4 秒、说完留 1.2 秒，agent 那一段放宽到 22 秒（四幕看得清），开头那句加快 12%，痛点段仍然只有约 4 秒。配乐用代码合成：痛点段几个低沉稀疏的音，Folio 登场后明亮的拨弦琶音，agent 段多一层轻快的高音节奏，结尾钟声和弦；旁白响起时音乐自动压低（侧链压缩）。全长 73 秒（含片头）。分段时间在混音脚本的 `full-voice.json` 里：痛点 0:03、登场 0:07、建库 0:13、提问 0:25、学习 0:37、进度 0:59、结尾 1:07。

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

## 四之二、教用户怎么用的视频（`howto/`，2026-11-27）

只解决最常见的「找不到在哪儿」：一条只教一件事，每一步一个大标题（带步骤号），触点圆圈和放大镜头标出要点的按钮，静音也能照着做。开头接快速片头，左上角标签写「HOW TO」。

| # | 视频 | 教什么 | 时长 |
|---|---|---|---|
| H1 | Use your own AI model | Me → Model & usage（先看免费额度）→ 选服务商和模型 → 粘贴 API key → Save & verify（录到粘贴为止，key 显示成圆点） | 约 21 秒 |
| H2 | Set your preferences | 学习页小圆钮进 Preferences → 回答长度 → 题型 → 每轮题数 → 追问开关 → 记忆（What Folio remembers）→ 第二个入口 Me → Preferences | 约 34 秒 |
| H3 | 3 ways to add your notes | 上传文件（PDF）→ 拍照上传（识别出文字、对照照片）→ 网页导入（贴链接）→ 三份都 Ready | 约 32 秒 |

- 网页导入在本机录制时，代理会把域名解析成 198.18.x.x，被后端「只连公网地址」的安全检查挡掉；录制用的预览后端单独放行了这个网段（线上没有这个问题，仓库代码没改）。
- 旁白每条 4–7 句（共 16 句），和其他新旁白一起按免费额度生成，配好后替换现在的无声版。
- 发在哪：YouTube 播放列表「How to use Askfolio」、网站 Support 页；不作为社交媒体宣传的重点。

## 四之三、Folio 小短片（`films/`，49 部，2026-11-28）

不介绍产品的小动画：只讲 Folio 的小故事，好玩、能转发，让人记住这个角色。都是 12–14 秒竖屏，配乐和音效用代码合成（可以商用），没有旁白（不占旁白额度），片尾一句话 + 字标。源文件和做法在 `apps/mobile/store/video/films/source/`。

| 片子 | 故事 | 片尾 |
|---|---|---|
| Paper Plane | Folio 看见纸飞机飞过，把自己折成纸飞机，翻个大跟头撞进书堆（BONK!），晕乎乎爬出来，最上面那本书正好落在头上 | Try. Crash. Learn. |
| Highlighter | 荧光笔进来画重点，越画越停不下来，整页涂黄，还在 Folio 身上划一道；Folio 叫来三支彩色笔，把自己画成彩虹 | Highlight what matters. (Not everything.) |
| 2 a.m. | 深夜台灯下，时钟跳到 2:00，Folio 打哈欠、点头、惊醒、又睡着；闪卡飘下来当被子，呼出的 z 变成 A B C，月亮眨眼，关灯 | Sleep is studying too. |
| Copycat | 机器人学 Folio 的动作（蹦、摆、弹），Folio 空中转两圈，机器人转过头栽倒、眼睛变叉；Folio 扶它起来，击掌，冒爱心 | Better together. |
| Snooze | 闹钟响了，Folio 扔枕头砸停接着睡；第二次闹钟变大，再砸；第三次大得吓人，Folio 吓醒弹出被窝冲出画面，闹钟得意地笑 | Five more minutes? Nope. |
| Letter Rain | 云下起字母雨，Folio 撑伞走来，字母从伞上弹开；它收起伞仰起脸，字母落在身上被吸进去，身上印满字母，发光 | Let it sink in. |
| Coffee | Folio 喝了一大杯咖啡，开始抖，然后带着残影满屏乱窜，晕乎乎停下，啪地趴倒睡着；咖啡杯全程一脸无语 | Pace yourself. Coffee is not a study plan. |
| Gold Star | 金星放在高高的书架上，Folio 跳两次够不着；想到办法，书一本本飞来搭成台阶，它一级级跳上去，晃一晃，抱住金星 | One step at a time. |
| Fishing | Folio 在码头打瞌睡钓鱼，咬钩惊醒，钓上一条问号鱼；歪头研究，问号变成亮起来的灯泡，水里的小问号鱼一起跳，它开心地再甩一竿 | Curiosity bites. |
| Bookworm | 书虫在书里钻出一串小洞，最后开出一个大圆洞，Folio 从洞里探出头 | Read between the lines. |
| Paper Boat | 雨天 Folio 把自己折成纸船，在水坑里遇见小黄鸭，雨停出彩虹 | Go with the flow. |
| Pomodoro | 番茄钟 25 分钟专心看书，铃一响躺椅、遮阳伞、墨镜、果汁全出来，休息 5 分钟再回去 | 25 on. 5 off. |
| Chef Bot（机器人） | 机器人厨师把一长卷笔记切成四个小节，跳进碗里，Folio 尝一口星星眼（agent 把文档切成小节） | Bite-sized learning. |
| Domino | Folio 一推，一排闪卡像多米诺骨牌倒下，最后一张翻出大大的 ✓ | One idea leads to another. |
| Balloon | 想法一个个冒出来，Folio 鼓成气球飘上天，啪地炸成彩纸，撑着纸降落伞落地 | Let your ideas fly. |
| Hide & Seek（机器人） | Folio 躲进一堆文件，机器人用扫描光一张张找，找到了（agent 找出准确的那一段） | Found it. Every time. |
| Snowball | 推着印「A」的小雪球越滚越大，粘满字母，Folio 戴红帽子爬上顶 | Learning snowballs. |
| Juggle | 抛接的书从三本加到五本，越来越快，全砸下来，最后只顶一本 | Focus wins. |
| Sticky Notes | 一阵风把便签贴满 Folio，它一抖，便签飞上墙拼成爱心 | Note to self: you've got this. |
| Rocket | 骑铅笔火箭冲上月球，插上书签旗 | Aim high. |
| Library Night | 图书馆熄灯，书变成鸟飞出书架，Folio 拿指挥棒让它们排成 A | Books have wings. |
| Puzzle | 拼图缺最后一块，缺口的形状就是 Folio，它跳进去补上 | You're the missing piece. |
| Seesaw（机器人） | 千页厚书把 Folio 翘上天，机器人一张张放闪卡直到平衡（agent 按你的情况调整练习） | Find your balance. |
| Typewriter | 会笑的打字机打出「hello, folio!」，字母飞上天，Folio 认出名字跳起来 | Every word counts. |
| Garden | 给花盆浇水，长出书页叶子，开出灯泡花 | Ideas grow. |
| Treasure Map | 跟着地图虚线走到 X，挖出宝箱，里面是金星 | Every note leads somewhere. |
| Recharge（机器人） | 机器人电量耗尽歪倒，Folio 跑来插上电，充满后蹦起来 | Recharge. Then try again. |
| Constellation（机器人） | 机器人把星星一根根连起来，连成 Folio 形状的星座，眼睛变爱心（agent 把知识点连成图谱） | Connect the dots. |
| Kite | 放闪卡风筝，大风把 Folio 也带上天，一起在空中转圈 | Let curiosity lift you. |
| Skateboard | 尺子滑板冲坡，第一次摔个跟头，第二次稳稳落地 | Practice the tricks. |
| Ice Cream | 冰淇淋球 A–E 越叠越高，最上面那球落在 Folio 头上 | Knowledge stacks up. |
| Magic Hat（机器人） | 帽子里依次飞出铅笔、书、闪卡，最后蹦出机器人 | A little magic. |
| Popcorn | 玉米粒爆成带字母的爆米花，最后炸出「POP QUIZ!」 | Pop quiz! |
| Bubble Wrap | 一路踩破气泡膜，每个泡冒一颗星星，越踩越快 | Small wins add up. |
| Laundry | 纸团丢进洗衣机，出来是一叠整齐的闪卡 | From messy to neat. |
| Dance Party（机器人） | 迪斯科球下一起跳舞，机器人面罩变成音乐跳动条 | Study hard. Dance harder. |
| Surf | 在卷起来的书页浪上冲浪，冲上浪尖翻一圈 | Ride the wave. |
| Snap | 拍下课本一页，照片飞进手机变成整齐的文字（拍照上传） | Snap it. Learn it. |
| Detective（机器人） | 机器人侦探拿放大镜找出答案里缺的那块，补上（agent 批改：找出漏掉的要点） | Every gap filled. |
| Paper Toss | 纸团扔废纸篓，没进、没进，第三次 SWISH! | Third time's the charm. |
| Sandcastle | 书形沙块堆的城堡被浪冲掉，再堆一座更高的 | Build it again. Better. |
| Cat Nap | 猫趴在笔记上，Folio 用毛线球把它引开 | Distractions? Roll with it. |
| Piano | 在一级级升高的琴键上跳出音阶，音符变星星 | Step by step, note by note. |
| Hourglass | 沙漏流完就翻，一次比一次快 | Practice makes it easy. |
| Chalkboard（机器人） | 机器人写「?」，Folio 写「!」，机器人眼睛变爱心（agent 出题，你作答） | Every question has an answer. |
| Roller Coaster | 坐在「学习曲线」过山车上，最后冲到最高点 | Ups and downs are part of it. |
| Fireflies | 用罐子收集萤火虫字母，罐子变成台灯 | Collect little lights. |
| Pen Pals（机器人） | 纸飞机传信，机器人读完回一架，里面是金星（agent 批改给反馈） | Write back. It's worth it. |
| Campfire（机器人） | 机器人用眼睛的光点火，一起烤星星棉花糖 | Best study buddies. |

## 四之四、营销视频（`marketing/`，12 部，2026-11-28）

按时间节点发的小动画，和 Folio 小短片同一种做法（源文件在 `films/source/m-*.html`，音频 `audio4.py`），每部 12–13 秒，有配乐和音效、没有旁白，开头就有大标题（静音也看得懂）。

- 首发价倒计时（按 `docs/release/pricing.md`：首发 0.99、第 4 周涨到 2.99、买断）：Launch Price、Less Than a Latte、Pay Once、7 Days Left、Last Day
- 季节节点（不写价格，每年能重发）：Back to School、Finals Week、New Year
- 圣诞系列（不写价格，源文件 `x-*.html`，音频 `audio5.py`，旋律是自己写的、不用现成的圣诞歌）：Study Advent、Deck the Tree、Winter Break、Secret Santa

发布时间、标题和文案见 `launch-media.md` 的「营销视频清单」。

## 五、进度（2026-11-26）

1. ✅ 手机端新样式下重录全部录屏（模块 1、2、3，S3 的两段，完整版的建库 + 拍照 + 提问），截图重截。
2. ✅ 模块视频 1–4 和宣传片换成新画面，每条接品牌片头、配封面；App Store 版不接片头，时长压进 15–30 秒。
3. 🟡 短视频 S1–S9 和完整版（横 / 竖）：画面和封面都做好了，已放进 `shorts/`、`youtube/`、`covers/`。除了 S9，现在都是**无声版**：新旁白 30 句等免费额度生成（每天有上限），生成后按旁白长度排节奏、合成，原地替换。
   - **完整版重做（2026-11-29 开始）**：作者在落地页上发现完整版少了网页导入，而且录屏是旧界面（资料库页没有「From a web page」入口）。在成片上硬插一段试过，旁白音色、节奏和截图都对不上，于是整支重做：结构、画面风格不变，建库（加网页导入）、提问、进度用现在的 App 重录，新加「Folio 会记住你」「语音 / 多端」两段，旁白一次全部重新生成。源文件和进度在 `apps/mobile/store/video/full/source/README.md`。✅ 2026-11-29 出片（95 秒，横竖两版），已替换 `youtube/` 的两支、封面、落地页的宣传片和首屏循环短片；开头「Read it three times」和结尾两屏的背景从米白换成米黄横线笔记本纸（试过淡紫、彩色光晕、渐变、浅暖灰，作者选了横线纸）。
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
