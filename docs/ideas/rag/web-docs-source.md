# 公开的技术文档作为文档来源

> 状态：🟡 单页导入已做（2026-11-27）；整站找页、公共知识库第一版已做（2026-12-01，分支 `public-library`，见最后「做了什么（公共知识库）」）；跨库提问先不做。层：L2（检索的数据来源）· 产品

## 想法

很多技术网站把文档公开放在网上（React、Python、Webpack、各家云服务的文档）。现在知识库只能「上传文件 / 拍照」，想学一门技术得自己把网页存成文件再传。能不能直接「给一个网址，把文档拉进知识库」？

## 现在的样子

- 文档只有三个来源：上传文件（PDF / Markdown / Word / 纯文本）、拍照识别、从别的 App 分享进来
- 一份文档进来以后走同一条流水线：存原文 → 切分 → 向量化 → 可以检索、出题、生成图谱
- 所以「网页来源」只要在最前面多一步「抓取 + 转成 Markdown」，后面全部复用

## 几种做法（从小到大）

```
  +------------------+    +-------------------+    +----------------------+
  | A. one URL       |    | B. whole doc site |    | C. public libraries  |
  | paste a link,    | -> | llms.txt / sitemap| -> | one shared copy,     |
  | fetch 1 page     |    | / GitHub docs dir |    | many readers         |
  +------------------+    +-------------------+    +----------------------+
         |                         |                          |
         v                         v                          v
  +-----------------------------------------------------------------+
  | fetch -> clean HTML -> Markdown -> existing pipeline (chunk,    |
  | embed, index) ; keep source_url + fetched_at for citations      |
  +-----------------------------------------------------------------+
```

**A. 贴一个网址，抓一页**（最小，能先做）
- 后端抓这一页，去掉导航栏、页脚、广告，只留正文，转成 Markdown 存成一份文档
- 出处除了指向原文段落，再带一个「打开原网页」的链接
- 适合：一篇教程、一个 API 页面

**B. 整个文档站**
- 好消息：越来越多文档站提供 `llms.txt` / `llms-full.txt`（专门给 AI 读的一份目录或全文，纯 Markdown，最干净）；没有的话看 `sitemap.xml`
- 另一个更干净的来源：很多项目的文档本身就是 GitHub 仓库里的 Markdown（`docs/` 目录），直接拉仓库里的文件，比抓网页好得多
- 一个站可能几百页：要让用户选范围（只要「Guides」这一节），并且有页数和字数上限（和现在的免费额度挂钩）

**C. 公共知识库**（以后）
- 很多人都会想要「React 官方文档」。每人各抓一份、各算一遍向量很浪费
- 做成平台维护的公共知识库：抓一次、建一次索引，用户「加入」就能问、能练（现在的「分享链接」就是一个知识库多个读者，可以复用）
- 定期按 `ETag` / `Last-Modified` / 内容哈希检查更新，只重建变了的页

## 要想清楚的问题

| 问题 | 说明 | 倾向 |
|---|---|---|
| 版权和网站规则 | 公开 ≠ 可以随便复制。要看 `robots.txt`、网站条款、文档的许可证（很多是 CC BY / MIT，可以；有的禁止抓取） | A 是用户替自己抓（像浏览器「另存为」），风险小；C 是平台复制分发，必须只收许可证允许的 |
| 安全：SSRF | 「后端按用户给的网址去请求」是经典漏洞：用户填 `http://169.254.169.254/`（云服务器的内部地址）或内网地址，就能让服务器替他访问内网 | 必须做：只允许 http/https、解析域名后拒绝内网和保留地址、跟随跳转时每一跳都检查、限制大小和超时 |
| 网页会变 | 文档更新后，旧的出处位置就对不上了 | 每份网页文档记 `fetched_at`，出处显示「抓取于某天」；重新抓 = 新版本 |
| 正文提取质量 | 代码块、表格、折叠内容容易丢；有的站是前端渲染的，直接请求拿不到正文 | 先支持 llms.txt、GitHub、普通静态页；前端渲染的站先不支持（要无头浏览器，重） |
| 成本 | 整站几百页 → 向量化和图谱生成的钱 | 页数上限 + 走现有额度；C 的公共库平台出一次钱 |

## 版权怎么规避（2026-11-27 讨论）

> 下面是产品上的做法，不是法律意见；上架地区的具体规定，正式开放前值得找懂的人看一眼。

核心思路：**只做「用户替自己存一份来读」，不做「平台复制给别人看」**。前者和浏览器「另存为」、稍后读（Pocket / Readwise）、NotebookLM 加网址是一类事，风险低；后者才是真正的转载。

| 做法 | 为什么 |
|---|---|
| 网页来源的文档**只在自己的知识库里**，带网页来源的知识库**不能开分享链接**（或者分享时只带标题和原网址，不带正文） | 分享出去 = 我们在替用户转载。这一条挡掉了绝大部分风险 |
| 守 `robots.txt`；用诚实的 User-Agent（写明是 Askfolio、带联系网址）；不绕过登录、付费墙、反爬 | 网站明确不让抓的就不抓；公开、可识别 |
| 只抓用户点名的那一页 / 那一个站，按页数上限；慢慢抓（同一个站每秒一两页） | 不做大规模爬取，不给对方服务器添负担 |
| 每份文档记原网址和抓取时间；出处、文档页都显示「来自 xxx」并能点回原网页 | 署名 + 给原站导流，许可证（如 CC BY）通常要求署名 |
| 能读到许可证时记下来：GitHub 仓库读 `LICENSE`（MIT / Apache / CC BY 属于允许转载的），网页读页脚或 `<meta>` | 以后做公共知识库（C）时，只收许可证允许的 |
| `llms.txt` 优先 | 网站自己放出「给 AI 读的版本」，等于明确欢迎被 AI 工具读取（不等于许可证，但意愿很清楚） |
| 用户协议加一句：导入的内容用户要有权使用；收到权利人要求就删 | 和上传文件同一个原则；有删除的流程（邮件联系 → 删掉那份文档） |
| 不拿抓来的网页训练模型 | 见 [data-flywheel.md](data-flywheel.md)：只有许可证允许的才考虑 |

## 作者的要求（2026-11-27）：安全、合法地存，能想到的风险都规避

分享链接整个功能先关掉了（见 [content-safety.md](../platform/content-safety.md)），所以「网页文档被分享给别人」这条风险现在不存在；以后如果重开分享，**带网页文档的知识库仍然不能分享**。
完整的风险清单和对应做法（做的时候逐条对照，测试覆盖）：

| 风险 | 做法 |
|---|---|
| **网站不让抓** | 守 `robots.txt`（按我们的 User-Agent 和 `*`）；守页面上的 `noai` / `noimageai`（`<meta name="robots">`、`X-Robots-Tag` 响应头）；守欧盟的「文本和数据挖掘保留」声明（`tdm-reservation` 头 / `/.well-known/tdmrep.json`）。任何一条说不，就不抓，告诉用户原因 |
| **转载** | 只进抓取人自己的知识库；不分享、不进公共库、不拿去训练 |
| **署名** | 每份文档存原网址、抓取时间、能读到的许可证；文档页和出处都显示来源并能点回原网页 |
| **绕过限制** | 不带用户的 cookie、不登录、不过付费墙和验证码；遇到 401 / 403 / 付费墙就停 |
| **给对方添负担** | 诚实的 User-Agent（Askfolio + 联系网址）；同一站每秒最多 1–2 页；每次最多 N 页；尊重 `Retry-After` |
| **SSRF（借我们的服务器访问内网）** | 只允许 http / https 和 80 / 443 端口；解析域名后拒绝内网、本机、云服务器元数据等保留地址；每次跳转都重新检查；不跟随到别的协议 |
| **恶意内容** | 只取文字：不执行网页里的脚本、不存图片和附件；HTML 清理后转 Markdown；大小、页数、字数上限（和上传文件同一套），超时 |
| **违法内容** | 和上传文件走同一道入库检查（只拦违法） |
| **个人信息** | 网页里偶尔有别人的邮箱、电话：和上传文件一样只在用户自己的知识库里，不另外处理；删除文档就彻底删掉 |
| **权利人要求删除** | 用户协议写明：导入的内容用户需有权使用；收到权利人通知就删；留下处理记录 |
| **网页之后改了 / 下线了** | 存的是抓取那一刻的快照，标明日期；不自动重新抓（自动反复抓更像爬虫） |

## 我的建议

1. 先做 **A（单页）+ B 里的 llms.txt 和 GitHub Markdown**：这三种最干净、实现小，SSRF 防护一次做好
2. 等有人真的在用，再看哪些文档被很多人重复抓，挑许可证允许的做 **C**
3. 和第 2 个想法（[上传内容安全](../platform/content-safety.md)）共用：网页来源也要过同一道检查

## 入口（2026-11-27 作者选定）

- 手机：知识库标签上「扫描页面」下面加一行「从网页添加」，点了从底部升起贴网址的抽屉
- 网页：文档面板里黑色「上传文件」左边加一个白色次要按钮「添加网页」，点了弹出同样内容的小窗
- 抽屉 / 小窗里一行小字说明：只存在自己的知识库、带回原网页的链接；网站不允许的和要登录的页面不能导入
- 图标：示意稿里的地球表情太丑，换成和「扫描页面」同一套的线条图标（四个方案待作者选）

## 还没定的

- 手机上要不要做（手机上贴链接很自然，从浏览器「分享到 Askfolio」也能接住）

## 公共知识库（2026-12-01 定）

作者的目标：公开的技术栈文档放成公共库，所有人都能用；每个人的提问、练习各自独立；版权上稳妥。

```
 public library "Next.js 15 docs"     one copy: documents + index, built and updated by Askfolio
        │  users "add" it to their list (free, no quota used)
        ├── Alice: her questions, answers, rounds, review cards
        ├── Bob:   his questions, answers, rounds, review cards
        └── (later) Carol's own library references it → one question searches both
```

| 决定 | 内容 |
|---|---|
| 谁建库 | **只有平台建公共库**（现在用命令建：`services/api/scripts/public_library.py`；以后挪进管理后台，见 [feedback-and-admin.md](../engineering/feedback-and-admin.md)）。用户自己建的知识库永远是私有的（以后重开分享链接，也只是「给某几个人看」，不是公共库）。用户可以「申请收录某个框架」，按申请多少排队 |
| 收什么 | **只收开源项目的文档**，许可证允许转载和改编的：MIT、Apache、BSD、CC BY、CC BY-SA、CC0。CC BY-NC（非商业）、CC BY-ND（禁止改编）不收。**个人技术博客暂不支持**（大多没有许可证 = 保留所有权利） |
| 存几份 | 文档和索引只存一份，处理的钱平台出一次；用户添加不占自己的额度 |
| 各自独立 | 提问记录本来就按「知识库 + 提问的人」分开存（`app/modules/ask/repository.py`，`owner_id + kb_id`）；练习、复习卡、记忆、学习报告做的时候逐个核对，凡是按 `kb_id` 存、没带用户的都要补上用户 |
| 版本 | 一个版本一个库（Next.js 15、Next.js 14），用户自己选 |
| 抓取顺序 | `llms.txt` → GitHub 仓库的文档目录（顺便读 `LICENSE`）→ sitemap 加路径前缀 → 最后才顺着链接爬 |
| 页面上写清楚 | 每个公共库：来源、许可证、版本、抓取日期；每条出处都能点回原网页 |
| 合规 | 每次更新重新检查许可证；守 robots.txt、`noai`、TDM 保留声明；权利人要求就下架，留处理记录 |
| 和 11-27 的规矩 | 不冲突：用户自己导入的网页仍然只在自己的库里、不分享；公共库是平台按许可证收录的另一条路 |

**「添加」就是「常用」（2026-12-01 定）**：不另做收藏 / 星标（两个状态用户分不清）。已添加的公共库进切换抽屉的「公共知识库」一组，组内按最近使用排；目录页搜索时已添加的排最前、标「✓ 已添加」；以后跨库提问和 MCP 搜索默认只搜已添加的。

**公共库能问能练（2026-12-01 定）**：除了不能改文档，和自己的库一样。

| 大家共用一份（平台出一次钱） | 每人各一份 |
|---|---|
| 原文、段落、向量索引、文档目录、知识点图谱、建议问题 | 提问记录、练习（题目、作答、掌握程度）、复习卡、记忆、学习报告 |

- 在公共库里提问、练习照常扣自己的每日次数（每次都调模型，按人花钱）；入库是平台出一次
- 代码上要改的两处（以后做）：① 读知识库的地方从 `require_owned`（只有主人）换成「主人，或已添加这个公共库的人」；② 学习相关的集合里只按 `kb_id` 存、没带用户的，补上用户 id（动手前逐个集合核对）

**版本、更新、申请、下架、语言（2026-12-01 定）**

```
 Next.js 14 docs   (frozen: no more refresh)      ← old projects still need it
 Next.js 15 docs   15.0 → 15.1 → 15.2  refreshed in place (same library)
 Next.js 16 docs   new library when 16 ships
```

| 问题 | 定下的做法 |
|---|---|
| 版本 | **大版本各是一个库**，可以同时存在；新大版本出来后旧库冻结（不再更新、照常能用），页面顶部提示「有新版本」一键添加。换版本时提问记录和进度**不迁移**（内容变了，搬过去对不上），留在旧库里。**小版本**在原库里更新 |
| 文档更新 | 每周按 ETag / Last-Modified / 内容哈希查一次，只重建变了的页；库页面写「更新于某天」。旧回答保存的是当时引用的原文，永远能看：原文变了标「这段已更新」，整节删了标「已删除」，给「看现在的版本」链接。学习进度：没变的节照旧；变了的保留进度、加「内容有更新」标记、下次优先出题；删了的节不再计入 |
| 申请收录 | 第一版：目录页最下面「缺哪个框架？申请收录」→ 填名字和文档地址 → 进现有反馈渠道（[feedback-and-admin.md](../engineering/feedback-and-admin.md)）；按人数排队、先查许可证、做好通知申请过的人。人多了再做投票和状态页 |
| 下架 | 权利人要求就立刻下架：目录里没有；已添加的人看到「应权利人要求已下架」，不能再问和练；原文和回答里引用的原文一起删，用户自己写的问题保留；留处理记录。**更重要的是建库时就避免**（见下面「建库前查许可证」） |
| 语言 | 研究智能体写搜索词时用文档的语言（中文问题 → 英文搜索词；改的是智能体的提示词，不多调一次模型）；回答用用户的语言，引用原文保留英文；**上线前做一组「中文问题 + 英文文档」的检索评测**，用数据确认 |
| 移除 | **只从列表里拿掉，记录保留**：提问记录、练习进度、复习卡都还在，复习卡暂停（不进每天的复习）；重新添加就全部恢复。移除时可以勾「同时删除我在这个库里的记录」，注销账号也一起删。理由：防手滑，一个月的记录点错一下就没了代价太大 |
| 数量上限 | 每人能添加的公共库：**免费 3 个，Pro 25 个**（数字等订阅上线时再按数据调）。上限主要是订阅的引导，不是省钱（添加几乎不花钱，花钱的提问和练习已有每日次数管）。超了走统一的额度提示（见 [quota-notice.md](../platform/quota-notice.md)）：订阅上线前说「先移除一个」，上线后出现「升级 Pro」。自己建的知识库**先不限数量**（入库已经有文字额度管，再限数量等于卡两次） |
| 跨库提问 | **先不做**（作者 2026-12-01：比较麻烦，想清楚再做）。以后做的话，后端能力和 MCP「跨库搜索」是同一个 |

**建库前查许可证**（为了尽量不用下架）：
- 看的是**文档**的许可证，不是代码的：很多项目代码是 MIT，文档另有许可证（比如 React 文档是 CC BY 4.0），有的文档目录根本没写许可证（= 不收）
- 记下证据：许可证文件或页面的地址 + 查看日期，存进库的元数据；每次更新重新查一遍，变了就停更并人工看
- 只收文档许可证明确允许转载和改编的（MIT、Apache、BSD、CC BY、CC BY-SA、CC0）；拿不准的不收，或写信问维护者拿到书面同意

**标签（2026-12-01 定）**：分两步。

| | 先做：公共库的分类标签 | 以后：自己文档的标签 |
|---|---|---|
| 解决什么 | 公共库多了以后怎么找（「前端 / Python / 数据库」「官方文档 / 教程」） | 一个库里文档多了怎么筛选、怎么只在一部分文档里提问 |
| 谁来打 | 平台从固定词表里选，用户不能加 | 用户自己起名 |
| 用在哪 | 公共库目录：标签筛选 + 搜索 | 文档列表筛选；提问时「只查带某标签的文档」= 检索时按元数据过滤 |

**手机上的入口（2026-12-01 定方向）**：不加新标签页；三页共用的知识库切换抽屉分「我的知识库」「已添加的公共库」两组，下面「浏览公共库」进目录页；公共库在知识库标签页里只读（没有上传 / 拍照 / 网页，换成来源卡片 + 移除）；还没有文档的新用户引导里多一个「先添加一个公共库试试」。

设计稿（2026-12-01 作者选定：分组用方案 A，「浏览公共库」用方案 C 的彩色卡；另外两个方案是抽屉顶部分段「我的 | 公共」、一个列表混排加「PUBLIC」小标记）。是在手机 App 里用真组件 + 假数据画的，截完图临时代码已删，做的时候照图重写：

| 切换抽屉 | 公共库目录 | 选中公共库时的知识库标签 |
|---|---|---|
| ![](img/public-library-pick.png) | ![](img/public-library-catalog.png) | ![](img/public-library-public.png) |

- **切换抽屉**：小标题「我的知识库」「公共知识库」分两组；私有库是文件夹插画，公共库是彩色圆角方块里一本翻开的书，下面一行「312 页 · MIT」；两组下面一张淡天蓝的「浏览公共库」卡（左边三本小书叠在一起，一行例子「React、Next.js、Python、Django…」，右边箭头），最下面黑色「+ 新建知识库」不变
- **公共库目录**：返回 + 大标题 + 一句「官方开源文档，持续更新，免费添加」；搜索框；一排横滑的标签胶囊（选中的是黑底，就是上面「先做」的分类标签）；每行：书本头像、名字、页数 · 来源 · 许可证，右边白色「添加」胶囊或绿色「✓ 已添加」；最下面「缺哪个框架？申请收录」
- **选中公共库时的知识库标签**：切换胶囊里的头像换成书本；知识库卡片照旧；下面一张来源卡片（「PUBLIC · MIT」小标记 + 「由 Askfolio 维护」、来源（能点开原网站）、版本、许可证、更新日期、一句「只读，你的提问、练习和复习卡只属于你」）；文档列表只读，没有上传 / 拍照 / 网页三个入口

## 做了什么（2026-11-27）

- 后端：`app/rag/web/`（网站规则、防 SSRF 的请求、抽正文）+ `documents/services/web_import.py` + 接口 `POST /knowledge-bases/{id}/documents/web`。上面「风险清单」逐条对应：robots.txt（取不到按不允许）、noai / noarchive / none、TDM 保留（响应头、meta、tdmrep.json）、401 / 403 停、不带 cookie、诚实的 User-Agent、只连公网地址且每一跳都查、只存文字、大小 / 时间 / 每天次数上限、同一份内容不重复存、文档开头写来源、记原网址 / 抓取时间 / 许可证、走同一道入库审核。测试：`tests/test_web_import.py`（45 个，不联网）+ `tests/test_web_import_api.py`
- 界面：手机「扫描页面」下一行 + 底部抽屉，网页「添加网页」按钮 + 小窗，图标是浏览器窗口加向下箭头；文档页显示「来自 xxx · 抓取于某天 · 许可证」
- 还没做：整站导入（llms.txt 里列的多页、sitemap）、从 Safari「分享到 Askfolio」、公共知识库（C）；隐私政策和用户协议要补的话见 `../platform/legal-additions.md`（等作者确认）

## 第一批公共知识库（2026-12-01 讨论，许可证在核实）

方向不只编程文档: 按人群挑, 硬门槛只有「文档本身的许可证允许转载和改编」. 第一批的目的是看哪一类效果最好, 所以每类一两个.

| 内容 | 给谁 | 备注 |
|---|---|---|
| OpenStax《心理学》2e | 学生 | 开放大学教材, 有版次 (= 一个版本一个库) |
| OpenStax《经济学原理》或《统计学入门》 | 学生 | 二选一, 看许可证和大小 |
| Google 开发者文档风格指南 | 写作的人 | |
| GitLab 手册的「产品」部分 | 产品经理 | 只收一部分, 整本太大 |
| Next.js 15 | 程序员 | 作者熟, 用来判断质量 |
| LangGraph | 程序员 | 作者正在学 |
| Python 3.13 教程 | 学生 + 程序员 | |
| 维基百科的一个专题合集 (比如「机器学习」) | 泛知识 | 试「按专题收」: 要新的找页方式 (分类 + 页数上限) |
| **VOA 慢速英语** (Learning English) | 学英语的人 (非英语母语) | 美国政府作品大多是公有领域, 转载自通讯社的要筛掉; 先收一段时间、一个级别 |

**许可证核实结果 (2026-12-01, 逐个读了许可证页面, 证据链接如下)**

| 内容 | 结论 | 许可证 · 证据 | 要注意的 |
|---|---|---|---|
| OpenStax 全部教材 (心理学 2e、经济学原理 3e、统计学入门 2e) | ❌ | CC BY-NC-SA 4.0, 并且「不得放进大模型或生成式 AI 产品, 除非 OpenStax 书面许可」(各书 preface 页, 如 openstax.org/books/psychology-2e/pages/preface) | 之前以为是 CC BY, 错了. 只能申请书面许可 |
| Google 开发者文档风格指南 | ✅ | CC BY 4.0 (developers.google.com/style 页脚; developers.google.com/terms/site-policies) | 改编要写「Portions of this page are modifications based on work created and shared by Google…」并链回原页; 没有 llms.txt, 抓网页 (约 70 页) |
| GitLab 手册「产品」 | ✅ | CC BY-SA 4.0 (handbook.gitlab.com/handbook/about/handbook-usage/) | 相同方式共享: 改编的内容 (出的题) 也要 CC BY-SA; Markdown 在 gitlab.com/gitlab-com/content-sites/handbook 的 content/handbook/product/ |
| Next.js | ✅ | MIT (github.com/vercel/next.js/blob/canary/license.md) | 只有仓库级的 MIT, 没有单独的文档许可证; 有 nextjs.org/llms.txt |
| LangGraph | ✅ | MIT (github.com/langchain-ai/docs 的 LICENSE) | 文档在 langchain-ai/docs 的 src/oss/langgraph/; Python / JS 混排要筛 |
| Python 3.13 教程 | ✅ | PSF 2.0 (docs.python.org/3.13/license.html) | 保留 PSF 声明; 改编要说明改了什么; cpython 仓库 Doc/tutorial/ 17 个 .rst |
| 维基百科专题 | ✅ | CC BY-SA 4.0 (en.wikipedia.org/wiki/Wikipedia:Copyrights) | 相同方式共享; 只收文字 |
| VOA 慢速英语 | ⚠️ | 公有领域, 只限「VOA 独家制作」(learningenglish.voanews.com/p/6021.html) | 文末署名写「根据 AP / Reuters / AFP 报道改编」的不收; VOA 自己的系列可以; 署名「Source: VOA」, 不能把 Voice of America 当品牌用 |

**作者定的 (2026-12-01)**:
- ① **第一批不放教材**. 而且这类网站**用户自己导入也不行** (规避风险: 用户导入后我们照样算向量、交给模型回答 = 放进了 AI 产品). 已做: `app/rag/web/rules.py` 的 `AI_PROHIBITED_SITES` (人工维护, 每项写证据; 先放 openstax.org), 单页导入和建库都先查, 原因 `ai_prohibited`, 界面说「这个网站不允许把内容用于 AI 工具」. 上传 PDF 认不出来源, 靠用户协议和删除流程兜底
- ② 相同方式共享 (CC BY-SA): 已向作者解释 (从这份内容改出来的题、讲解也要按 CC BY-SA 提供并署名; 代码、别的库、用户自己的东西不受影响), 我建议接受, 等作者确认
- ③ **VOA 只收它自己的系列** (Let's Learn English、Everyday Grammar、Words and Their Stories), 新闻稿一律不收 **要补的功能**: 每个库一段「署名文字」(各家要求的写法不同), 在库页面和出题的地方显示.

- **语言学习先做英语** (作者定). FSI 外交学院课程 (公有领域, 但多是扫描版)、Tatoeba 例句库、维基教科书的语言课放以后
- **艺术先不做** (作者定): 我们只存文字, 艺术离不开图; 做完第一批看效果再说. 以后最适合的是乐理、艺术史这类以文字为主的
- 很多教育内容是 CC BY-NC (MIT 开放课程、可汗学院、LibreTexts、Smarthistory), 按规矩不收, 除非书面授权
- 已补: 许可证白名单加了 `public-domain` (VOA); `preview` 命令 (只找页、抽几页估总字数, 不建库: `uv run python -m scripts.public_library preview <地址>`); 维基专题改用精选清单 (见下). 还要补: 可能还有 CC BY-SA 2.5 / 3.0 (看核实结果); 署名格式按 CC BY / BY-SA 的要求核对 (作者、许可证、原文链接、有改动要注明)

**第一批怎么建的 (2026-12-01)**: 命令和每个库的参数 (名字、来源、版本、许可证 + 证据、署名文字、抓取设置) 都在
`services/api/scripts/public_libraries/first_batch.sh`, 线上照着再跑一遍就行.

| 库 | 怎么找页 | 页数上限 | 署名 |
|---|---|---|---|
| Python 3.13 Tutorial | 顺着链接 (docs.python.org/3.13/tutorial/) | 60 | PSF 版权声明 + 说明我们只切段落、出题, 不改原文 |
| Google Developer Documentation Style Guide | 顺着链接 | 120 | Google 要求的「Portions of this page are modifications based on work created and shared by Google…」 |
| GitLab Handbook: Product | sitemap (路径 /handbook/product/) | 120 | CC BY-SA 4.0, 改出来的题和讲解同样 CC BY-SA |
| Next.js 16 docs (16.4) | llms.txt | 320 | MIT, 版权 Vercel |
| LangGraph docs (Python, 1.2) | sitemap (路径 /oss/python/langgraph) | 60 | MIT, 版权 LangChain |
| Wikipedia: Machine Learning | 精选清单 118 篇 (`scripts/public_libraries/wikipedia-machine-learning.txt`, 按主题分组, 标题都对过维基的接口) | 150 | CC BY-SA 4.0, 每份文档链回原文 (作者名单在原文的历史里) |
| VOA: Everyday Grammar & Words and Their Stories | 两个系列列表页的前 8 页 (`/z/4456?p=0..7`、`/z/987?p=0..7`) | 200 | 「Source: VOA」; 正文里提到 AP / Reuters / AFP 的不收 |

**建库结果 (2026-12-01, 本机演示数据库)**: 7 个库 848 份文档, 全部入库成功, 0 失败 (维基是换成精选清单、清理正文以后重建的结果).

| 库 | 收了 | 没收的和原因 | 抽查 (只看检索) |
|---|---|---|---|
| Python 3.13 Tutorial | 18 | | 「列表推导式」→ 数据结构一章 ✅ |
| Google 风格指南 | 86 / 87 | 1 页 404 | 「要用主动语态吗」→ Active voice 页 ✅ |
| GitLab 手册: 产品 | 99 | | 「产品团队怎么排优先级」→ 跨职能优先级页 ✅ |
| Next.js 16 docs | 306 | | 「Server Component 里怎么取数据」→ Fetching Data 排第二 (第一是 BFF 指南) |
| LangGraph docs | 34 / 37 | 3 页取不到 | 「怎么用 checkpointer 持久化」→ Checkpointers 排第二 |
| Wikipedia: 机器学习 | 118 / 118 | | 「过拟合是什么、怎么避免」→ Overfitting ✅;「dropout 怎么正则化」→ Dropout 排第二;「梯度消失」→ Vanishing gradient problem ✅;「ROC 曲线怎么画」✅ |
| VOA (两个系列) | 187 / 192 | 5 篇提到通讯社, 按规矩筛掉 | 「amplifiers 和 downtoners」→ 那一课 ✅ |

- 花费: 入库时轻量模型 1,098 次调用 (51 万输入 + 12 万输出 token, 约 0.5–0.8 美元), 加上向量 (约 650 万字, 估计 0.3 美元左右), 一共 1–1.5 美元
- 第一次导入时网络抖了一下, Google 和 GitLab 取不到 robots.txt (按规矩当作不允许) 一页都没收; 加了「临时问题再试一次」后重导正常. 断网期间漏的页, 再导一次是「没有变化」
- **发现的质量问题**:
  - ① 已修: 维基百科的正文带「Part of a series on…」导航表格、`[edit]`、`<sup>[5]</sup>` 引用编号、`[citation needed]`、文末参考文献, **公式整个丢了**. 现在抽正文之前按 MediaWiki 的网页结构先清理 (`app/rag/web/mediawiki.py`: 认 class 名, 不认网址, 别的维基站也能用), 公式换成 `$TeX$`. 重建后 460 段里这些零件都是 0, 321 段带公式
  - ② 已修: 维基专题按「大纲页上的前 120 个链接」挑, 漏了 Overfitting 这类核心条目. 改成人挑的精选清单 (抓取设置的 `urls`), 换清单用 `set-plan` + `import`: 新清单里没有的页会删掉 (这次删了 68 篇, 新加 69 篇, 49 篇换成清理后的)
  - ③ 还没做: Next.js / LangGraph 最贴的那页排第二, 以后看评测要不要调检索

- 名字用的是现在的真实版本: Next.js 已经是 16 (不是 15), LangGraph 是 1.2
- 标签词表补了 `writing` `product` `english` `knowledge` (原来的 `language` 是编程语言, 不适合 VOA)
- VOA 的 Let's Learn English 没有统一的课程目录 (课和课之间只有「下一课」链接), 要另写一种「顺着下一课走」的找页方式, 放第二批
- 本机建库要打开 `ASKFOLIO_WEB_FETCH_DEV_FAKE_IP`: 本机代理的「假 IP」模式把外网域名解析成 198.18.x.x, 防 SSRF 的检查本来会挡; 这个开关只在开发环境生效, 而且只放行域名解析出来的 (见 `app/rag/web/fetch.py`)

## 做了什么（公共知识库，2026-12-01，分支 `public-library`）

```
 scripts/public_library.py (author only)
   create ── license gate (ALLOWED_LICENSES + evidence url) ──▶ knowledge_bases: owner = platform, visibility = public, catalog {...}
   import ── find pages by the stored fetch_plan:
               urls (curated list) │ index_pages (links on list pages) │ neither: llms.txt → GitHub tree → sitemap → crawl
             └─ each page: fetch_page (same rules as single-page import) → documents.save_page → index job
             └─ rerun = refresh: unchanged skipped (content hash) · changed replaced · gone removed (not when truncated)
   preview ── find pages + sample a few, store nothing        set-plan ── change fetch_plan, applied on next import
   freeze ── old major version: frozen + newer_id

 users                                   permission (knowledge_bases/service.py)
   GET  /public-libraries (all; filter in   require_readable   look: docs list, contents, graph (anyone signed in)
         core filterLibraries)
   PUT  /public-libraries/{id}/membership  require_usable     ask, history, MCP tools: owner or member
   DELETE ...?erase_records=               require_learnable  practice: readable, but a public library must be added
   library_members { user, kb, added_at, last_used_at, removed_at }
```

**后端**
- 找页：`app/rag/web/site.py`（四种来源的解析都是纯函数；每次有页数上限，截断时说清楚）。测试 `tests/test_web_site.py`（不联网）
- 公共库就是普通知识库：主人是 `config.public_library_owner`（不是真账号），`visibility = public`，多一个 `catalog`（来源、版本、许可证 + 证据地址、更新日期、标签、冻结 / 新版本，接口里原样返回）。用户自己的知识库永远没有 `catalog`；首页「公开知识库」也不再列公共库
- 抓取设置 `fetch_plan`（`public_libraries/schemas.py` 的 `FetchPlan`：`urls` 精选清单 / `index_pages` + `prefix` 列表页上的链接 / 都不填自动找，三选一；`exclude_text`）存在知识库文档上，**不进 `KnowledgeBase` 模型、不进接口**：知识库模块只负责存取，内容由公共库模块定
- 公共库的数据（建库、更新日期、冻结、抓取设置）和添加记录都经过 `knowledge_bases/service.py`（`create_catalog` / `mark_checked` / `freeze` / `get_fetch_plan` / `add_member` / `remove_member` / `added_ids` / `note_used`…），公共库模块不碰知识库的 repository
- 添加 / 移除：`library_members` 集合。移除只写 `removed_at`，记录保留；`erase_records=true` 时调 `auth.api.erase_in_kb`（和注销账号同一张集合表 `IN_KB_BY_USER`）硬删这个人在库里的提问、练习、复习卡、报告、记忆；注销账号也会删掉 `library_members`
- 下架（平台删掉一个公共库）：「知识库要删了」的通知里连添加记录一起删（`delete_members_for_kb`，登记在 `app/main.py`）；「添加着的」也只算还在的库，下架的不显示、不占名额
- 功能开关 `ASKFOLIO_PUBLIC_LIBRARIES_ENABLED`（`features.public_libraries`；不设时开发环境开、线上关）：关着时网页首页那一组、目录页（404）、手机切换抽屉的浏览卡都不显示；后端目录和「我添加的」是空的，打开 / 添加是 404
- 上限：免费 3 个（`public_libraries_free`；Pro 的 25 个等订阅上线），超了 `PUBLIC_LIBRARY_LIMIT`，`details.quota.kind = public_libraries`
- 权限：三个检查分开（`require_readable` 看 / `require_usable` 问 / `require_learnable` 练）。问答、问答历史、智能体和 MCP 的工具用 `require_usable`；练习的各个接口用 `require_learnable`（保留了「能读就能练」的老规矩，只是公共库要先添加）。**检索按内容的主人查**：块上存的 `owner_id` 是平台，问答和工具环境里换成 `kb.owner_id`；提问记录、额度、记忆按提问的人
- 学习数据本来就按人存（审过 ask_history、learn_*、review_cards、exams、coding、memories 的查询都带了 owner_id），不用改结构
- 新模块 `app/modules/public_libraries/`（目录、添加、移除、建库和更新），登记进了 import-linter 的两条规则
- 建库命令：`uv run python -m scripts.public_library create|import|preview|set-plan|freeze|list`（用法写在文件头）
- 测试：`tests/test_public_libraries.py`（许可证和标签的闸、导入和更新、冻结、目录和上限、精选清单和换清单、下架后让出名额、功能关着、没添加不能问但能看、添加后检索找得到平台的段落、移除保留记录 / 删除记录、各人的历史分开），`tests/test_mediawiki.py`（维基正文清理），`tests/test_access_sweep.py` 登记了三个新接口

**网页**：首页「你的知识库」下面一组「公共知识库」（添加着的 + 淡天蓝的「浏览公共知识库」卡）；目录页 `/public-libraries`（搜索、标签胶囊、添加 / 已添加、上限提示、申请收录走邮件）；知识库页认出公共库：头部「公共 · 许可证」+ 添加 / 移除（确认框里可以勾「同时删除我的记录」），来源卡片代替上传，有新版本时一条提示，添加后 Documents（只读）/ Ask / Learn。代码 `features/public-libraries/`，e2e `e2e/public-libraries.spec.ts`（数据库里没有公共库时跳过）

**手机**：照定稿的设计稿：切换抽屉分组 + 浏览卡、目录页 `app/public-libraries.tsx`、知识库标签上选中公共库时只读 + 来源卡片 +「···」里移除 / 移除并删除记录。代码 `src/features/libraries/public.tsx`、`store.ts`（公共库也进共用的知识库数据）

**本地看效果**：公共库只能用命令建。不想联网时可以用假页面建两个演示库（只放在单独的数据库里，不碰开发库），见对话里用过的 `ASKFOLIO_DB_NAME=askfolio_public_demo` + 注入假的「找页 / 取页」的办法；真建库直接跑 `scripts.public_library create` + `import`（要 worker 开着入库）

**还没做**：
- 每周自动更新（现在要手动再跑一次 `import`）、更新后「这段已更新 / 已删除」的出处标记、学习进度的「内容有更新」标记
- MCP 的 `list_knowledge_bases` 列出添加着的公共库（权限已经通了，MCP 的事等作者看完第九节再定）
- 跨库提问（作者说先不做）
- 订阅上线后 Pro 的 25 个；那之前还要做：手机上公共库的文档列表按需取（现在每次回到页面会把添加着的每个公共库的文档列表都取一遍，3 个还好，25 个就太多）
- 「中文问题 + 英文文档」的检索评测、智能体用文档的语言写搜索词
