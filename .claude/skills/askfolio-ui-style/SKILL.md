---
name: askfolio-ui-style
description: Askfolio 前端界面样式规范（浅色 / 深色两种模式、米白 / 近黑底、品牌紫、胶囊按钮、大圆角卡片、柔和彩色光晕、常规字重大标题）。在 apps/web 里新建或修改任何页面、组件、Tailwind 类名、颜色、字体、间距、动效之前必须先读；用户说「改界面」「调样式」「页面太丑」「加个组件」时也使用。
---

# Askfolio UI Style

Askfolio 是一个**开发者工具风格**的应用：柔和、圆润、留白充足：大圆角卡片、胶囊按钮、细字重大标题，点缀几团柔和的彩色光晕。
设计语言参考了现代开发者产品官网的通用做法（近白底、中性灰阶、细线框、常规字重的大标题），
但品牌是我们自己的：**askfolio 字标、我们自己的配色、文案和图标**。不照搬任何其他产品的 logo、插画或文案。

**两种模式**：浅色（米白底、墨黑胶囊主按钮）和深色（近黑紫调底、淡紫胶囊主按钮），右上角太阳 / 月亮切换。
两种模式用**同一套 token 名**，组件里只写 `bg-surface` / `text-ink` 这类 token，**不写 `dark:` 变体**（唯一例外：主题切换按钮里两个图标的显隐）。

**五条总原则**

1. **中性为底，颜色稀缺。** 大面积是中性色；品牌紫只出现在「这里是重点」；彩色光晕只做装饰，每页最多一处。
2. **大字不加粗。** 标题靠字号和紧字距撑起来，用常规字重（400）或中等（500），不用 600+。
3. **灰色正文，墨色强调。** 说明文字是灰色；需要强调的短语直接换成墨色，而不是加粗或换品牌色。
4. **圆润、轻盈。** 容器是大圆角（24px）+ 1px 细边框 + 浅色模式下一层很淡的投影；按钮都是胶囊。
5. **结构有规矩。** 字号、间距、圆角只能从本文件的固定档位里选，不临时发明。

---

## 1. Token（唯一的颜色来源）

**颜色三端只有一份：`packages/tokens/src/index.ts`**（每个颜色的值和用途都写在那里，下面这张表只列用途，不抄值）。手机 App 直接用；网页的 `apps/web/src/app/tokens.css` 由它生成（`@theme` 是浅色值，`.dark { … }` 覆盖同名变量），改完在 `apps/web` 跑 `pnpm gen:tokens`。**不要在 `globals.css` 或组件里写颜色值**（有测试拦）；要新颜色先加进 tokens，浅色、深色各一份。
**组件里只能用这些 token**，禁止 Tailwind 默认色板（`zinc-*`、`gray-*` 等）和写死的十六进制颜色。

**两层 token（2026-12-02）**：
- 第一层是**色板** `palette`（同一个文件）：九组颜色（`lilac` 紫、`butter` 黄、`mint` 绿、`sky` 蓝、`peach` 蜜桃、`coral` 珊瑚红、`paper` 暖米白、`ink` 蓝紫灰、`night` 深色模式的底），每组 50–950 十一档，50 最浅。网页类名 `bg-lilac-100`、`text-ink-600`；手机 `colors.palette.lilac[100]`。色板两种模式不变。
- 第二层是下面这张表的**用途 token**（`brand`、`ink`、`flashcard`…），值指向色板里的某一档；放不进阶梯的几个（深色模式的光晕、头像的淡紫、代码高亮）单独写原值。
- **选颜色先选用途 token**；只有「同一种颜色浅一档 / 深一档」这种用途 token 里没有的，才直接用色板。不要用透明度临时调一个新颜色。
- **彩色方块的底**用 `tile-lilac / tile-butter / tile-mint / tile-sky / tile-peach`：值和手机 `tint()` 一样，两种模式都是同一块明亮的粉彩；方块上的字用 `text-art-ink`（深色模式也是深色字），方块上的小白卡用 `bg-paper-50/80`（不跟着深色模式变暗）。

| Token | 用途 |
|---|---|
| `canvas` | 页面底色 |
| `surface` | 卡片、输入框、列表 |
| `ink` | 标题、强调短语、正文（浅色是偏蓝紫的墨色，不用纯黑：纯黑太硬） |
| `graphite` | 正文、说明、元信息（跟着 ink 往蓝紫偏） |
| `line` / `line-strong` | 边框、分隔线 / 输入框、次按钮边框 |
| `bubble` | 回答气泡：浅色比面板深一点，深色比面板亮一点（深色不能用 canvas，比面板暗像一个洞） |
| `brand` | 品牌紫：强调词、Eyebrow、链接悬停、焦点、选中态 |
| `primary` | 主按钮、发送按钮的填充。浅色是带一丝冷调的黑（和 Folio 眼睛 `art-ink` 同色），**不跟 ink 用同一个蓝紫墨**：大面积实心色会把色相放大，按钮发闷。手机端叫 `ui.fill`，黑色胶囊、开关、进度条、翻页圆点这些实心黑都用它 |
| `flashcard` | 闪卡正面（比品牌紫浅一档的薰衣草紫），上面的字用 `on-fill` |
| `state-learning` / `state-review` / `state-mastered` | Learn 章节软状态 Learning（天蓝）、Needs review（橙）和 Gold star（金）的文字色；进度条里用 `art-sky` / `art-peach` / `art-butter` |
| `state-mastered-wash` / `state-mastered-line` | Gold star 胶囊的底色和描边：很浅的柠檬黄底 + 明黄描边，金色感在边框和字上（比其他三档的浅色胶囊更亮） |
| `on-fill` | **任何实色填充**（primary / brand / danger）上的文字。不写 `text-white` |
| `ok` / `warn` / `danger` | 只表达状态 |
| `notice-error` / `-success` / `-info` / `-warning` | 只给通知（`Toast`）用：比状态色亮，在页面角落一眼看到；蓝色不用品牌紫（紫色在全站是「能点 / 被选中」） |
| `butter` `lilac` `peach` `sky` | **只给** `aura` / `gradient-soft` 两个装饰工具类用 |
| `cream` | **所有当底色 / 色块用的黄**（黄色图块、答错的小图块、金星胶囊底、手机的黄色方块）；插画里的黄用 `art-butter`，不用它 |
| `soft` / `off` / `track` | 更浅的提示字（输入框提示、次要小字）/ 没选中的图标（手机标签栏）/ 进度条和滑块没走到的那一段 |
| `remove` | 删除这类「要小心」的操作：白底 + 这个颜色的细框（比 `danger` 柔和，删除不是报错） |
| `progress-mastered` / `-familiar` / `-learning` / `-review` / `-new` | 掌握程度的进度条、分段条上每一档的颜色（金星 → 熟悉 → 在学 → 待巩固 → 没开始），网页和手机同一套 |

- 半透明叠加用 token + 透明度：悬停 `hover:bg-ink/5`（两种模式下都是「稍微变深 / 变亮」）。
- 遮罩层（弹窗背后）用 `backdrop:bg-black/40`，这是唯一允许的 `black`。
- 阴影 token：`shadow-card`（卡片，深色模式为无）、`shadow-composer` / `shadow-composer-focus`（输入框、浮层）。深色模式在 `.dark` 里换成黑色投影。

**装饰工具类**（globals.css）

| 类名 | 是什么 | 用在哪 |
|---|---|---|
| `aura` | 四色径向渐变 + 48px 模糊的一团彩雾 | 首页主视觉预览卡片后面；弹窗顶部。一般**不放在文字正下方**，每页最多一处；例外是弹窗顶部那一条标题区的底（`opacity-60`） |
| `gradient-soft` | 四色斜向渐变（不模糊） | 小图标底块：空状态图标、预览卡片里的回答图标 |
| `wallpaper` | 首页图标纹理（SVG 当遮罩，颜色取 ink） | 只在首页背景层 |

---

## 2. 字体（只有两种）

| 字体 | Tailwind | 用在哪 |
|---|---|---|
| **Figtree** | `font-sans`（默认） | 所有标题、正文、按钮 |
| **Source Code Pro** | `font-mono` | Eyebrow、数字型元信息：时间、大小、计数、文件类型徽章 |

- 字重只用 **400 / 500**，外加两个例外：字标 `askfolio.` 用 600，首页主视觉的 Lead 说明用 300（`font-light`）。
- 不用斜体、不用衬线体。强调靠「灰 → 墨」的颜色变化。
- **中文正文用 MiSans**（`misans` 包，`app/layout.tsx` 引入 300 / 350 / 400 / 500 四个字重，按字符范围切块、按需下载，随网站打包，不走 CDN）。字体顺序 Figtree → MiSans → 系统字体：英文字母用 Figtree，中文字落到 MiSans。
- **中文首页大标题「机打油墨」**：中文用京华老宋体（`@chinese-fonts/jhlst`，老式铅字印刷宋体），英文（askfolio.）用打字机字体 Special Elite（next/font）；只用在 `h1[data-hero-title]`，字号比英文版小一档（`clamp(1.45rem, 3.4vw + 0.6rem, 2.6rem)`，否则显得吵）。介绍段不用它：京华老宋体字形偏老式（真 → 眞、内 → 內），正文里很扎眼。京华老宋体的版权声明是 All rights reserved，作者说可免费商用，但没有正式许可证。试过思源黑体、MiSans、霞鹜文楷、得意黑、思源宋体、站酷小薇（缺字）、汇文明朝体（日文式标点）。
- **中文排版**（`globals.css` 末尾，`:lang(zh-CN)`）：标题字距归零（不用负字距）；页面大标题 h1 用 500；正文整体 350、小字（text-sm / text-xs）300，写在 `@layer base` 里，元素上明确写了字重的（按钮、标签）不受影响；`font-light` 用 350；首页介绍段（`data-lead`）行距 1.85。
- **中文首页标题文案**：要像说话，不要喊口号（试过「把文档变成答案」「让文档开口说话」等，用户嫌像口号），现在是小号灰色的问句「读文档太慢？」+ 大字「那就问 askfolio. 吧」+ 一行「它把你的笔记变成「私人导师」」（英文 Too much to read? / Just ask askfolio. / It turns your notes into a tutor.），askfolio. 用彩色字标（`WordmarkLetters`，文案里写 `{askfolio}`，`Rich` 的 slots 换成它）。
- **界面文案不写在组件里**：放在共享包 `packages/core/src/locales/{en,zh}/<功能>.ts`（手机 App 也用）（en 是基准，zh 类型检查键一致）；服务端 `await getT()`，客户端 `useT()`；句中强调用 `*星号*` + `Rich`。中文按中文习惯重写，中文和英文 / 数字之间留空格。

---

## 3. 字号阶梯（只能从这里选）

| 档位 | 用在哪 | 类名 |
|---|---|---|
| Display | 首页主标题，**全站只有一处** | `text-[clamp(2.75rem,6.2vw,4.5rem)] leading-[1.02] font-normal tracking-[-0.04em] text-balance text-ink` |
| Page title | 详情页标题 | `text-3xl md:text-4xl leading-tight font-normal tracking-[-0.025em] text-ink` |
| Section title | 区块标题 | `text-xl font-medium tracking-[-0.01em] text-ink` |
| Lead | 主视觉里标题下方的说明 | `text-lg leading-relaxed font-light text-graphite`（细字重，和常规字重的大标题拉开层次） |
| Card title | 卡片标题、列表主文字 | `text-base font-medium text-ink` |
| Body | 回答正文、说明 | `text-base leading-relaxed` |
| Small | 提示、按钮文字 | `text-sm text-graphite` |
| Eyebrow | 区块 / 页面类型标签 | `Eyebrow` 原语（`font-mono text-xs uppercase tracking-[0.08em] text-brand`） |
| Meta | 时间、大小、计数 | `font-mono text-xs text-graphite` |

**标题强调**：大标题整句常规字重，只把一个**关键词**设为 `text-brand`。**不要给强调词加粗** —— 同一行里粗细混用很突兀，强调只靠颜色。
**正文强调**：灰色句子里，把关键短语包成 `<span className="text-ink">`。

```tsx
<h1 className="...Display...">
  Turn your documents into <span className="text-brand">answers.</span>
</h1>
<p className="...Lead...">
  Create a library and <span className="text-ink">upload your files</span>. ...
</p>
```

---

## 4. 圆角

| 档位 | 用在哪 |
|---|---|
| `rounded-full` | **所有按钮**（Button、IconButton、发送键）、胶囊标签、状态胶囊、标签页 |
| `rounded-lg`（8px） | 很小的图标块（size-6）、文档行首的文件图块（size-9 / size-11）、上传插图里的文件卡片 |
| `rounded-xl`（12px） | 输入框；内容容器**里面**的块：紧凑文档行、上传行、面板里的拖放区 |
| `rounded-2xl`（16px） | **卡片和对话**：面板（`panelClasses`）、知识库卡片、首页预览卡片、空状态、提问框（composer）、对话气泡（问题右下角 / 回答左上角 `rounded-md`）、单选卡片、Alert、Toast、引导气泡 |
| `rounded-3xl`（24px） | 只给浮层：弹窗 `Dialog`、桌面上的抽屉 `Drawer` |

`Tag`（等宽方角小标签）保留 `rounded`，和胶囊区分。

## 5. 布局与间距

- 页面容器：`mx-auto max-w-5xl px-6 md:px-10`；`main` 自带 `pt-6 pb-10 md:pt-12 md:pb-14`；它外面一层全宽的容器带 `overflow-x-clip`（装饰故意伸出内容区时不出横向滚动条；裁剪不放在限宽的 `main` 上，否则宽屏上光晕会在内容区右边缘被切断；用 clip 不用 hidden，hidden 会让 sticky 失效）。顶栏高 `h-14 md:h-16`。
- **手机上纵向尽量紧凑**：上下留白都比桌面小一档（只在手机上改，`md:` 保持桌面不变），目标是第一屏放下首页的文案 + 预览卡片（390×844 实测卡片底边在 738px）。首页手机端：标题 `text-[clamp(1.75rem,7.4vw,2.25rem)]`（「Turn your documents」一行，标题两行，又不顶到右边缘），Lead `text-[15px] leading-[1.7] max-w-[19.5rem] text-balance`（比标题窄、字小一号，和标题拉开层次；各行一样长，不留孤零零的尾词），间距有节奏：标题→段落 `mt-4`（一组），段落→按钮 `mt-7`（下一步动作），卡片 `p-5`、高度跟着内容走（不预留最高那组的高度：换下一组时卡片是淡出的，高度变化只挪动第一屏之外的内容），Folio 小人缩小。
- 顶栏和页脚：**通栏** `border-b` / `border-t border-line`，内容放在容器里。顶栏 `sticky top-0 z-40`，往下滚时固定；右侧是主题切换 + 设置入口（`/settings`，登录后才显示）。知识库的「编辑」入口用 `EditIcon`，`SettingsIcon` 只给用户设置。
- 顶栏和页脚在 `components/layout/site-chrome.tsx`（`SiteChrome`）里，由 `app/(site)/layout.tsx` 套上；单独看文档的页面（`app/(viewer)/`）不套：只有中间的文档，周围是固定的深色 `viewer-backdrop`（两种模式一样，像浏览器的 PDF 阅读器），页面里只有文档的预览（`viewer-text` 只用在加载 / 出错的提示上）。
- 页脚（`SiteFooter`）：上面三栏 —— 字标 + 一句介绍 · Contact（邮箱 `mailto:` 链接）· Built with（技术栈），桌面上 `md:flex md:justify-between` 横排，栏间空隙自动相等（不用 12 栏栅格，否则左宽右挤）；栏标题用等宽小写大写字 `font-mono text-xs uppercase text-graphite/80`。下面一条 `border-t border-line` + 版权和一句 Meta。**只放真实存在的东西**，不放没有对应页面的假链接。字标用 `Wordmark`，顶栏和页脚共用：`askfolio.` 里 a / f / 最后一个 o 三个字母分别是 `text-mark-lilac` / `text-mark-butter` / `text-mark-sky`，句点是 `text-brand`。`mark-*` 只给字标用（浅色模式是深一档的同色，深色模式是粉彩）。
- 首页主视觉：**左右两栏**（`md:grid-cols-12`，`items-center`），每栏一个明确的任务：
  - 左栏 `md:col-span-7` = 文案 + 操作，**登录前后共用**（`features/home/components/hero-copy.tsx` 的 `HeroCopy`，2026-12-02 作者选的方案 v3；以前两边各一套，看着像两个产品，只有按钮由外面传）：Eyebrow「AI study app」→ 问句「Too much to read?」（`md:text-[1.875rem]` 细字灰色）→ 大字「Just ask askfolio.」（`md:text-[clamp(2.75rem,4.8vw,3.5rem)]`，彩色字标）→ 一行「It turns your notes into a」+「tutor.」放进品牌紫小标签（`bg-brand text-on-fill rounded-xl -rotate-3`，像贴上去的，整句最想让人记住的词）→ Lead 说明（几种来源，含网页；`font-light`，`text-balance`）→ 按钮。登录后按钮是新建知识库，下面不加说明小字。
  - 右栏 `md:col-span-5` = 产品预览卡片（一问一答 + 引用角标 + 来源文档），`hidden md:block`，手机上只显示左栏。
    **卡片和左栏上下对齐**：上边缘对齐大标题字形顶部（`md:pt-11`），下边缘对齐创建框底部（`md:items-stretch` + 卡片 `h-full`）。
  - 创建框和知识库页的提问框同一套样式：输入框和按钮装在一个 `rounded-xl` 外框里（`p-1`，输入框和按钮都是 `h-9`），`shadow-composer`，聚焦时 `shadow-composer-focus`。
- **没登录时的首页 = 落地页**（`features/home/components/landing/`，方案 B，2026-11-28 作者选定）：首屏左边是和登录后共用的 `HeroCopy`（见上一条）→ 黑色「Download on the App Store」胶囊（`buttonClasses("primary","lg")`，没上架时是不能点的白色「Coming soon to the App Store」）+ 白色「Use on the web」（去登录）→ 一行等宽小字（设备 · 首发价 · 一次买断）；右边一部手机（外框 `bg-viewer-backdrop`，两种模式都是深色；大圆角是在画手机，不算界面圆角档位），里面是 9 秒静音循环短片（`LoopVideo`：像 GIF 但用 mp4，减弱动态效果时停在封面），手机后面一处 `aura`。下面依次：How it works（原样）→ 宣传片（`<video controls preload="none">`，白卡里）→ 三个卖点（白卡，上半是淡色底 + 裁掉标题的商店截图）→ 价格（左：首发价胶囊 + 大号细字价格 + 划掉的原价 + 下载按钮；右：包含什么的打勾列表）→ 常见问题（一张白卡里几行 `Collapsible`）。区块之间 `mt-16 md:mt-24`。登录后的首页不变（新建知识库的主视觉 + 自己的知识库）。价格、App Store 链接、社交媒体链接都在 `lib/marketing.ts`
- 页脚多一栏「Follow」：社交媒体图标（`components/layout/social-icons.tsx`，单色线条，`iconButtonClasses` + `Tooltip`），**只显示 `lib/marketing.ts` 里填了链接的**，一个都没填就整栏不显示；版权那一行在上架后（设了 App Store 链接）多一个「Get the iPhone app」
- 首页「How it works」（`features/home/components/how-it-works.tsx`，只给没登录或还没有知识库的人看）：**不用卡片**。四栏（上传 → 索引 → 提问 → 学习；`sm` 两栏、`lg` 四栏），每栏：插画（`w-40`，`h-36` 区域）→ 编号小圆点（`size-8`，白底 + 淡紫细圈，等宽字体 01/02/03）→ 标题 → 一句说明，全部居中；编号之间一条淡紫虚线（`border-dashed border-brand/25`，只在四栏并排时显示）。后面垫一层往四周渐隐的页面底色，文字不直接压在背景纹理上。悬停某一步：插画上浮 6px，编号变实心品牌紫白字，标题变品牌色；第一步的纸往上升，第二步的放大镜轻轻往上一抬，第三步的 Folio 轻轻一跳，第四步前面那张题卡往上抽
- 区块之间**只用留白分隔，不用分隔线**。唯一的例外：首页主视觉和「Your libraries」之间一条 `border-t border-line`（容器宽，`pt-12 md:pt-14`）—— 上面是介绍，下面是你自己的工作区：

| 关系 | 间距 |
|---|---|
| 首页主视觉 → 下一区块 | `mt-16 md:mt-24` |
| 详情页区块之间 | `mt-14` |
| 返回链接 → 页面标题 | `mt-5`（返回链接本身往上收 `-mt-1 md:-mt-4`，离顶栏近一些） |
| 页面头部 → 标签栏 → 第一个区块 | `mt-7` / `mt-7`（设置页） |
| 区块标题 → 内容 | `mt-5`（列表）/ `mt-6`（卡片网格） |
| 标题 → 元信息 | `mt-1`（区块）/ `mt-2`（页面） |
| 元信息 → 主操作 | `mt-8` |

- 区块头：左边标题（下面一行 Meta），右边该区块的操作（如 Upload），和左边整块**垂直居中**（说明在手机上折成两行时按钮也不会沉到底部）。
- 卡片网格：`grid gap-4 sm:grid-cols-2 lg:grid-cols-3`。

---

### 桌面 App（Electron）的外壳

桌面窗口里页面内容和网页共用，**外壳不同**（`components/layout/desktop-chrome.tsx`，服务端从 User-Agent 认出桌面，见 `lib/desktop-server.ts`）：

- **整体紧凑一档**：`<html class="desktop-app">` 的基准字号 15px（网页 16px），rem 算的字号和间距一起缩。不要在组件里单独写桌面字号。
- **顶栏** `h-12 bg-titlebar text-on-titlebar`（一整条品牌紫，深色模式深一档；token `titlebar` / `on-titlebar`）：左边白色字标（`Wordmark inverse`，Mac 留出红绿灯 `pl-[84px]`），右边语言 / 主题（`tone="inverse"`）、设置、一条竖分隔、头像 + 名字、退出。整条能拖动窗口（`[-webkit-app-region:drag]`），按钮和链接包一层 `[-webkit-app-region:no-drag]`。
- **左侧栏** `w-64 border-r bg-canvas`（`features/knowledge-base/components/desktop-nav.tsx`）：顶上 `SearchField`（和网页同一个，输入即筛选，⌘K 聚焦）；每行 `rounded-xl px-2 py-2`：`size-9` 的配色图块（和右边两行字一样高）里放 `FolderArt`（配色用 `card.tsx` 的 `paletteOf` / `TILE`）+ 名字 `text-sm` + 一行 `text-xs`「2 份文档 · 私有」；悬停 `bg-brand-wash`，当前 `bg-brand-wash-strong`。底部固定一块新建角 `rounded-2xl bg-brand-wash p-4`：`NewFolderArt` + 一句话 + 整宽主按钮。
- **工作区** `bg-surface`（白底），自己滚动（`data-scroll-root`），内容 `max-w-5xl px-8 pt-7`；页面里的大白卡加 `data-desktop-flat`，桌面里去掉边框和阴影（不框里套框），并用负外边距抵掉里面内容的左右留白，内容和标签下的分割线一样宽。没有页脚、首页介绍和「‹ 返回」（知识库页、设置页都不要）。
- 页面里吸顶的东西用 `top-(--header-h)`，不写死网页顶栏的高度；滚回顶部先找 `data-scroll-root`。

## 6. 卡片与列表

- 卡片：`Card` 原语（`panelClasses` + `p-5 md:p-6`），静态白色容器。
- 可点击卡片（知识库卡片，外壳写在 `components/cards/library-card.tsx`；首页带学习进度的卡片 `features/learn/components/library-card.tsx` 同一种悬停）悬停：边框变成半透明品牌紫、底色铺一层很淡的紫（`hover:border-brand/50 hover:bg-brand-wash`），**不上浮、不加阴影**，和上传行同一种反馈。
- 知识库卡片（`src/components/cards/library-card.tsx`，知识库和公共知识库两个功能共用所以放在 components）：示例想法、首页「公共知识库」一组（`PublicLibraryCard`：书本图块 + 来源网站，底部页数和许可证，传 `art` 换掉文件夹插画）、拿不到学习数据的自己的知识库共用 `KnowledgeBaseCard`：传 `title`、`badges`、`description`、`footer`（底部左边）、`meta`（底部右边的日期）、`docs`（文档数）、可选 `art`，再传 `href` 或 `onClick`；外壳样式在组件内部。
- **首页「你的知识库」**（2026-12-02 作者选定：方案 A + 方案 B 的文件名标签 + 方案 C 的统计行）用 `LibraryProgressCard`（`features/learn/components/library-card.tsx`，首页在服务端取每个知识库的 Learn 总览和 `GET /recent-files` 的文件名后做好卡片传给网格）：和 Learn 文档卡同一种手法，右上角斜着的淡色色块上站着同色淡 Folio（表情跟着整个知识库：没开始平静、学着微笑、全金星惊喜；色块只在自己那一层裁掉，卡片本身不 `overflow-hidden`，悬停提示才能伸出卡片），从上到下：名字 + 描述 → 一个中性胶囊说下一步，一直有（接着做 · 2/10 / 下一节：某某 / 都学会了 / 还没开始 / 还没有文档）→ 前两个文件名的 `Tag`（一行，太长截断；多的写 +N，悬停 +N 用 `Tooltip` 列出其余的，最多 8 个，再多写「还有 N 份」；放在胶囊下面是因为那里已经过了右上角的色块，能用整张卡的宽度）→ 贴底一行（数字墨色 + 灰色 docs · 几节在学 `text-state-learning` · 几节待巩固 `text-state-review` · ✦ 金星只写数字 `text-state-mastered`，读屏念完整的「N 颗金星」，0 的不写）→ Learn 的分段进度条 `StateProgress`。没有日期、没有悬停箭头（放不下，悬停靠边框和底色变化）。网页上的 Learn 只给 App 用户：拿不到总览时胶囊按有没有文档写「还没开始 / 还没有文档」，底部只有文档数，进度条空着。「浏览公共知识库」在公共库卡片下面单独一整行（淡天蓝底 + 白色「去看看」胶囊）尽量矮，从上到下：
  - 顶部：左边 `size-14 rounded-2xl` 的浅色图块（底色 = 文件夹的颜色）+ `FolderArt`（文件夹插着几张纸，张数 = 文档数，最多 3；0 张时是探头的 Folio）；图块右侧名称 `text-lg font-medium` + 描述最多两行（没有描述时名称和图块垂直居中）
  - 图块下面一排小标签 `badges`（可见性 / Idea；以后的 tags 也放这里）
  - 底部：一条横贯整张卡片的分隔线（上半段 `-mx-5 -mt-5` 撑满卡片宽度，用它的 `border-b`）分开，左边 footer（文档数：数字 `text-xl font-medium text-ink/70` + 灰色小字 documents；示例想法是示例文件名 `Tag`），右边日期 `font-mono text-xs`；底部永远贴着卡片底边，同一行卡片对齐
  - **插画水印**：同一张 `FolderArt` 放大（`w-40`）、调淡（`opacity-(--art-watermark)`：浅色 0.16、深色 0.08，变量在 `globals.css`，和 `--art-tint-*` 一样按模式切换，组件里不写 `dark:`）、倾斜 -16°（更有趣），放在上半段的右下角，下半截被分隔线截断（上半段 `overflow-hidden`）—— 像盒子藏在分隔线后面；不压日期；悬停时水印里的纸也往上抽
  - **卡片底色只用白色，颜色只来自插画**（上面的水印）
  - 配色（`library-card.tsx` 的 `paletteOf`）：**有文档固定紫色**；**空的知识库两种颜色搭配**（文件夹 + 探头的 Folio），按名字哈希从六组里挑：紫黄、紫粉、紫蓝、粉蓝、粉绿、蓝绿；同一个知识库永远同一组，不用随机数（服务端和浏览器要渲染得一样）
  - 卡片本身轻微透明：`bg-surface-soft`（surface 80%，不加模糊），首页背景纹理隐约透出来；悬停 `bg-brand-wash-soft`（同样 80%）。这是全站唯一的半透明卡片
  - 悬停：边框半透明品牌紫，纸往上抽出，日期左移、品牌色箭头从右侧滑入
- 悬停底色一律用 `bg-brand-wash` / `bg-brand-wash-strong`（不透明），不写 `bg-brand/[0.04]` —— 半透明会让背景纹理从卡片里透出来。
- 列表：`divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface`，行内边距 `px-5 py-4`。
- 文件类型徽章：`size-9 rounded-xl border border-line bg-canvas font-mono text-xs text-graphite uppercase` —— 中性色，颜色留给状态胶囊。
- 句子里的文字链接 / 文字按钮（Retry、Open Settings、Get a key）：用 `textLinkClasses`（`button.tsx`），不手写下划线那串类名；灰色的次要入口（Learn 的「or mix questions…」「Practice whole document」「Ask about this section」）用 `mutedLinkClasses`。
- 空状态：用 `EmptyState` 原语（白底虚线框，虚线只用在空状态和上传行）：`icon`（品牌色圆底）+ `title` + 一句说明，可选 `action`；区块头的数量为 0 时不显示。
- 首页「Your libraries」区块（`features/knowledge-base/components/browser.tsx`，客户端组件，数据由页面在服务端取好）：只有标题（不带数量）和卡片网格。以前右边有一个按名字过滤的搜索框，2026-12-02 顶栏有了全站搜索（`features/search/components/global-search.tsx`：文档图标左边的搜索胶囊 `w-56 lg:w-72` + ⌘K，弹窗里按名字和标题找知识库、文档、使用说明，不搜正文）后去掉了，免得两个搜索框重复。**「私有 / 公开」在界面上收起来了**（知识库一律私有，见 design-log 2026-11-23）：不放可见性筛选、可见性标签、「公开知识库」区块，表单里也没有这一项
- **卡片网格为空时不放一个大空框**，而是在网格的位置直接放卡片（首页「Your libraries」的 `StarterGrid`）：三张「示例想法」卡（点开新建弹窗并预填名称、描述）。不放「新建」卡 —— 首屏已有主按钮，空状态只提供不同的东西（现成的想法），不重复同一个入口；示例卡和知识库卡片是**同一个组件**（`KnowledgeBaseCard`）：右上角是 `Badge`（星形 + Idea）而不是可见性，左下角是示例文件名而不是文档数，不加图标块；尺寸和 `KnowledgeBaseCard` 一致，有内容之后网格不会跳。

---

## 7. 控件

| 控件 | 用法 |
|---|---|
| 主按钮 | `<Button>` —— `primary` 实色胶囊（浅色墨黑 / 深色淡紫）+ `text-on-fill`，`font-medium` |
| 次按钮 | `<Button variant="secondary">` —— 白底 + `border-line-strong`，悬停 `bg-canvas` |
| 淡天蓝按钮 | `<Button variant="sky">` —— `bg-art-sky/20` + `border-art-sky`，悬停深一点；和黑色主按钮并排、又要比白色次按钮显眼的入口（文档栏的「Add web page」，2026-12-02） |
| 品牌紫按钮 | `<Button variant="brand">` —— `bg-brand text-on-fill`，悬停 `bg-brand/85`；用在需要醒目、又不想用黑色主按钮的地方（文档栏搜索框右边的圆形上传、拖放区的 Upload file） |
| 尺寸 | `size="md"`（h-10，和输入框配对）/ `size="sm"`（h-8，区块头里的行内操作）/ `size="field"`（h-9，和搜索框并排，如 Upload file）/ `size="xs"`（h-7 `text-xs`，列表行里悬停才出现的小按钮，如 Learn 的 Practice）/ `size="compact"`（h-8 窄内边距，History）/ `size="lg"`（h-11，只给登录页的第三方登录按钮）。要别的高度 / 内边距 / 字号就加一档尺寸，**不要在 className 里写 `h-9`、`px-2` 去覆盖**：同类工具类谁生效看样式表里的先后，写了常常不生效（所以字号也写在每一档尺寸里，不在公共部分）。上传按钮也用 `Button` 的样式：搜索框右边的「Upload file」是 `primary` + `field`，拖放区里的是 `primary` + `sm` |
| 输入框 | `<Input>` 或 `INPUT` 常量 —— 白底、`border-line-strong`，聚焦时品牌色边框 + 浅色光晕 |
| 聊天输入框（composer） | 见下方「Composer」 |
| 文字链接（返回） | `text-sm text-graphite hover:text-ink`，前置 3.5 号 chevron，悬停左移 2px |
| 鼠标指针 | 可以点的东西悬停都是小手：`globals.css` 的 base 层统一给 `button`（未禁用）、`[role=button]`、`summary`、`select` 设了 `cursor: pointer`，组件里**不用**再写 `cursor-pointer`；禁用的按钮保持箭头 |

**Composer**（聊天输入框，参考主流 LLM 聊天产品的通用做法）

- 组件：`features/ask/components/composer.tsx`（`Composer`），问答面板只负责发出去之后的事。
- 外框：`rounded-2xl shadow-composer` + `composerFrameClasses()`（`components/ui/input.tsx`，文档搜索框也用它，**不手写**下面这些类），点外框任意位置聚焦输入区。
- 状态（都在 `composerFrameClasses` 里）：`border border-line-strong bg-surface`；悬停 `hover:border-graphite/40`；聚焦 `focus-within:border-brand/50 focus-within:shadow-composer-focus`；
  过渡 `transition-[border-color,box-shadow] duration-200`。不能提问时传 `composerFrameClasses(false)`：只留外框，没有悬停和聚焦效果。
  聚焦阴影 = 3px 极浅品牌色光晕 + 向下扩散的柔和投影 + 贴边细投影，让输入框「轻轻浮起」，而不是只套一圈硬的蓝框。
  两个阴影定义在 `globals.css` 的 `--shadow-composer` / `--shadow-composer-focus`，颜色用 `color-mix` 从 ink / brand 混出来。
- 输入区：`<textarea rows={1}>`，无边框、`text-base leading-relaxed`，随内容长高（`useLayoutEffect` 按 `scrollHeight` 设高度），`max-h-52` 后内部滚动。
- 键盘：Enter 发送，Shift+Enter 换行；**`e.nativeEvent.isComposing` 为真时不发送**（中文输入法确认候选词）。
- 底部工具栏：左边 `font-mono text-xs` 的快捷键提示（手机上隐藏），右边 `size-9` 的 `IconButton`：
  发送 = `tone="brand"`（品牌色 + 向上箭头，没有内容时 `disabled:bg-line disabled:text-graphite/60`）；
  生成中变成停止 = `tone="brand-soft"`（淡紫底 `bg-brand/12` + 品牌色小方块，不用实心黑，不抢正在出字的回答）。
- 屏幕阅读器：回答区域生成时 `aria-busy`，不逐字播报；旁边一个一直挂着的 `sr-only` `role="status"` 只播报状态变化（Answer ready. / 出错信息 / Stopped.）。
- 补充说明放在外框下方 `mt-2.5 text-sm text-graphite`，左边缘和外框对齐。

**状态胶囊**（`Pill`，`components/ui/pill.tsx`）：浅底 + 同色细边框 + 前置圆点（可换成小图标），进行中的圆点呼吸（`pulse`）。`Pill` 只管样子，颜色由用的地方给：文档状态是 `features/documents` 的 `StatusPill`，一节的掌握程度是 Learn 的 `StatePill`。

| 状态 | 颜色 |
|---|---|
| pending 排队中 | `text-warn bg-warn/8 border-warn/20` |
| processing 处理中 | `text-brand bg-brand/8 border-brand/20`，圆点 `animate-pulse` |
| ready 已就绪 | `text-ok bg-ok/8 border-ok/20` |
| failed 失败 | `text-danger bg-danger/8 border-danger/20` |

---

## 8. 图标

- 线性图标，`stroke="currentColor"`，`strokeWidth` 1.75–2，`size-3.5`（行内链接、按钮）或 `size-4`（卡片标题前）。
- 默认 `text-graphite`，悬停或激活时变 `text-brand`。
- 内联 SVG，不引入图标库；不用 emoji。

---

## 8.5 首页背景

- 纹理：`apps/web/public/assets/wallpaper.svg`（无缝平铺的图标壁纸），通过 `wallpaper` 工具类当 **CSS 遮罩**用：
  形状来自 SVG，颜色来自 `ink`，所以浅色模式是淡墨线条、深色模式是淡白线条（深色额外降到 55% 透明度）。
  平铺宽度 735px（手机）/ 1250px（md 以上）；深浅改 SVG 里的 `fill-opacity`。
- 用法：首页最外层一个 `pointer-events-none fixed inset-0 -z-10 wallpaper` 的 `aria-hidden` 层。
- 光晕：主视觉右侧预览卡片后面一个 `aura` 层（手机上在标题右上方、60% 透明度）。
- 顶栏、页脚是实色 `bg-canvas`，纹理不会从字标和页脚文字底下穿过。

## 8.6 插画

参考 Phantom / Dafi：页面里有一套**统一风格的扁平插画**，让产品有性格。全部是我们自己画的内联 SVG，放在 `src/components/illustrations/`：

- `parts.tsx`：零件。**吉祥物 Folio**（折了右上角的淡紫色纸 + 眼睛 + 腮红，`mood`：happy / sad / wow）、`Paper`（白纸 + 彩色色带 + 横线）、`Sparkle`（四角星）、`Dot`、`Bubble`（对话气泡）。
- `scenes.tsx`：成品场景，由零件拼成：`UploadArt` `IndexArt` `AskArt` `LearnArt`（首页 How it works 四步：上传 → 索引 → 提问 → 学习）、`SignInArt`（登录）、`LostArt`（404）、`OopsArt`（出错）、`EmptyBoxArt`（访客看到的空知识库）、`LearnArt`（Learn 标签：Folio + 两张斜放的题卡 A / ? + 薄荷绿对勾气泡；收获页用 `mood="wow"`）、`FolioMark` / `SparkleMark`（单个元素，首页预览卡片四周的点缀）。

规则：
- 颜色只用 `art-*` token（packages/tokens）：粉彩色（lilac / butter / peach / coral / mint / sky）两种模式**不变**；`art-ink` 只画在粉彩色块上（眼睛、箭头）；纸用 `art-paper` / `art-rule`，跟着主题变。直接画在页面背景上的描线用 `ink`（否则深色模式看不见）。
- 构图：一团很淡的圆形色块（Halo）把元素聚在一起，主体 1–2 个，周围 2–4 个星星 / 圆点。不加描边阴影、不用渐变。
- 一律 `aria-hidden`，宽度由调用方的 `w-*` 决定。新场景先在 `parts.tsx` 里找零件，**不手写一套新画风**。
- 放在哪：页面头部上方（登录、404、出错）、空状态（`EmptyState` 的 `art`）、首页。列表、表单、内容区里不放。

## 8.7 主题切换

- 主题 = `<html>` 上有没有 `.dark`；用户的选择存在 localStorage（`askfolio.theme`）。
- `src/lib/theme.ts` 的 `THEME_SCRIPT` 以内联脚本放在 `<head>`，绘制前执行：选过用选过的，没选过跟系统。`<html>` 带 `suppressHydrationWarning`。
- `src/components/layout/theme-toggle.tsx`：顶栏右侧，浅色显示月亮、深色显示太阳；两个图标都渲染，靠 `dark:` 显隐，不存 React 状态。

## 8.8 滚动条

- 原生滚动条，只改样子（`globals.css`）：细、圆头、没有轨道底色，滑块颜色 `line-strong`，两种模式跟着 token 变。**不隐藏原生滚动条，不用 JS 画滚动条。**
  - 标准写法 `scrollbar-width: thin; scrollbar-color: var(--color-line-strong) transparent`（Firefox、Chrome 121+）。
  - Safari 还不认 `scrollbar-color`，用 `::-webkit-scrollbar` 兜底：10px 宽、3px 透明边框 + `background-clip: padding-box`，看起来是 4px 的细条；悬停 `graphite/55`。Chrome 两套都认时以标准属性为准。
- 无头 Chrome 截图默认隐藏滚动条，要检查时用 `--headless=new` 并去掉默认参数 `--hide-scrollbars`。

## 9. 动效

- 只用 CSS（`animate-rise`：`opacity 0 → 1` + `translateY(8px) → 0`，0.5s），每页最多一处进入动画。
- Learn 标签里换一层（首页 → 文档页 → 一轮 → 收获，以及返回）：整层 `animate-view-in`（淡入 + 上浮 10px，0.4s，先快后慢），`learn-panel.tsx` 的 `ViewIn` 按层换 key 重新播放；开关章节抽屉不算换层，不重播。
- 交互过渡用 `transition`（颜色、边框、2px 位移），不做弹跳和缩放。
- 必须尊重 `prefers-reduced-motion`（globals.css 已全局处理）。
- **循环动画只有两处**（「正在等」的时候才用，别的地方不加）：
- 一处：首页预览卡片（`features/home/components/answer-preview.tsx`）循环演示流式回答 —— 问题出现 → 「正在思考」三个点（`animate-typing`）→ 回答按小段流出（光标跟随、引用角标流到才出现）→ 来源依次出现 → 停留 → 淡出重来。
  首屏和服务端渲染是完整状态，挂载几秒后才开始循环；未流出的文字透明占位，卡片高度不跳；`prefers-reduced-motion` 时不播。
- 另一处：Learn 开一轮时等出题的几秒（`learn-panel.tsx` 的 `Preparing`）—— 动画插画 `PreparingArt`（`scenes.tsx`）按题型设置演一场：闪卡和「自动」→ 发牌（题卡依次飞进来）、快速检查 → 想题（思考泡泡里 ? → A → 对勾轮流出现）、用自己的话讲 → 写题（铅笔一行行写，写完盖对勾章）；Folio 会眨眼（`Folio` 的 `blink`）。下面是横排的三步（读这一节 → 出 10 道题 → 对照原文检查），每 2 秒亮一步，当前步的圆圈里是跳动的三个点，做完变绿色对勾。SVG 元素自带 `transform` 属性，CSS 动画要加在里面一层 `<g>` 上（`Anim`）。
- 无头 Chrome 截图默认带 `--force-prefers-reduced-motion`，看到的是这个动画的完整状态；要截中间帧得去掉这个参数。
- **全对通关的彩蛋**（`summary.tsx`）：一轮每题都对（`@askfolio/core/learn` 的 `isPerfectRound`），收获页先弹一张 `Dialog`：Folio 动图（`public/assets/celebrate/<场景>.gif`，4:3 圆角，五个场景随机挑一个 `pickCelebration`）→ 等宽小字「10 / 10 · 节名」→「Perfect round!」→ 这段动图配的一句话 → 黑色胶囊「See what you picked up」。动图是 `scripts/celebrate/` 逐帧画出来的（Folio 和插画同一个形象），改动作 / 颜色改那里再重新生成，不在页面里另做。

---

## 10. 禁止清单

- ❌ Tailwind 默认色板、任意十六进制颜色、`text-white` / `bg-white` —— 只能用 token（例外：登录按钮上 Google 的官方标志；遮罩层 `bg-black/40`）
- ❌ 组件里写 `dark:` 变体（主题切换按钮除外）—— 需要两种模式不同的颜色，就加一个 token
- ❌ 插画不用 `components/illustrations` 的零件和 `art-*` 色，另起一种画风
- ❌ 自己写渐变、彩色光斑 —— 只用 `aura` / `gradient-soft`；`aura` 每页最多一处，不压在文字下（弹窗顶部的底除外，见第 1 节）
- ❌ `font-semibold` / `font-bold`（字标除外）、斜体
- ❌ 方角按钮：按钮一律 `rounded-full`（搜索框也是两边半圆）；卡片 / 面板一律 `rounded-2xl`
- ❌ 用分隔线划分页面区块（顶栏 / 页脚的通栏边框、首页主视觉下方那一条除外）
- ❌ 一个区块里出现多个主按钮

---

## 11. 组件约定

共用的样式原语放在 `apps/web/src/components/ui/`，页面里**用原语，不手写同样的类名、不重复造轮子**：

| 原语 | 职责 |
|---|---|
| `Button` | 四种外观：`primary`（主操作，每区块最多一个）、`secondary`、`danger`（**只出现在确认弹窗里**）、`ghost`（页面上低调的入口，如 Settings）、`ghost-danger`（低调的危险入口：Delete、Remove key，悬停变红）；三种尺寸 `sm` / `md` / `lg` |
| `IconButton` | 只有图标的按钮（关闭、删除、重试、提问框的发送 / 停止），必须传 `label`：屏幕阅读器读它，悬停 / 键盘聚焦时也用它做提示（自带公共的 `Tooltip`，不用浏览器的 `title`）。`tip`：提示往哪边展开，`end`（默认，往左）/ `start` / `false`（自己另有提示，或在屏幕最底下，比如 Toast）。`tone`：`default`（灰图标，悬停浅底）/ `danger`（悬停变红）/ `brand`（品牌色实心，禁用时浅灰：发送键）/ `brand-soft`（淡紫底 + 品牌色图标：停止键）。`size`：`xs`（size-6）/ `sm`（size-7）/ `md`（size-8，默认）/ `lg`（size-9，和 h-9 的输入框一样高）——不要用 `className` 写 `size-*` 覆盖。这个文件不加 `"use client"`（`iconButtonClasses` 要给 Server Component 用）。链接要长成图标按钮时用 `iconButtonClasses()`，提示用 `Tooltip` 包起来 |
| `icons.tsx` | 全站线性图标集中在这里，页面里不手写 SVG 路径（第三方品牌 logo 除外，如登录按钮的 GitHub / Google） |
| `SearchField` | 搜索框（`components/ui/input.tsx`）：两边半圆 + 放大镜 + `composerFrameClasses` 外框；知识库列表、文档列表、Learn 章节目录共用，宽度由 `className` 给 |
| `Input` / `Textarea` / `Field` / `FormError` | 输入框、多行输入框；`Field` = 标签（选填项标 `optional`）+ 控件 + 提示 / 错误；`FormError` = 表单整体提交失败的报错（`role="alert"`）；`fieldShellClasses` 是三种输入控件共用的外框（Select 也用它）；`composerFrameClasses()` 是提问框式的外框（提问框、文档搜索框） |
| `Select` | 下拉选择（`components/ui/select.tsx`）：自绘的 listbox，不用原生 `<select>`（系统菜单改不了样式）。受控 `value` / `onChange` + `options`；传 `name` 时带一个隐藏 input，表单里和原生 select 一样提交。键盘 ↑↓ / Home / End / Enter / Esc 齐全 |
| `LinkTabs` / `TabPanel` | 页面级标签页：一排链接，当前项下面 2px 品牌色线（一整条，换标签时滑过去，300ms；点下去就开始滑，不等服务端），整排下面一条 `border-line` 底线；`TabPanel` 包住当前标签的内容，换标签时淡入（`animate-tab-in`，0.25s，上移 4px）。当前标签记在地址里（刷新、分享、后退都停在同一个标签），服务端只渲染那一块；`replace` + `scroll={false}`。和 `Segmented` 的区别：这个是导航（去另一块内容），`Segmented` 是表单控件（选一个值）。传 `navigate` 时（知识库页：三块内容都已在页面上，见 `kb-workspace.tsx`）普通点击只交给它用 `history.replaceState` 改地址，不回服务器；按着 Cmd / Ctrl 点照常在新标签页打开 |
| `Avatar` | 用户头像：有图片地址就显示图片，没有、或者加载失败（访问不到 GitHub / Google 的头像 CDN）都显示默认头像（`bg-avatar-bg` 浅灰圆底 + 浅紫色的 Folio：`avatar-paper` 文档、`avatar-fold` 折角、`avatar-face` 浅一点的紫色表情），不出现裂开的图片图标。挂载后补查一次「水合前就已经失败」的情况。不提供 Folio 预设头像 |
| `Segmented` | 分段选择：白底胶囊里排几个选项，选中的铺 `bg-ink/[0.06]`，选了立刻生效。某个选项需要一句说明时传 `hint`：选项文字后面带小 ⓘ（只是图标，选项本身是按钮，不能再套按钮）：**只有悬停 ⓘ 本身**才弹出气泡（悬停整个选项就弹会挡住点击），键盘聚焦这个选项时也弹，并用 `aria-describedby` 关联。`size`：`sm`（设置项，手机上内边距收窄，保持一行）/ `xs`（工具栏，如文档抽屉的 Preview / Source）。选项多或每个都要解释时用 `RadioCards` |
| `RadioCards` | 单选卡片：每个选项写清楚「选了会怎样」（`description` 可选），用于可见性这类有后果的选择。原生 radio + `has-checked:`，表单里用不需要 JS；也可以受控（传 `value` / `onChange`，比如考试卷的选择题）；没有 `legend` 时外层自带 `role="radiogroup"` |
| `Dialog` / `DialogActions` | 弹窗：包装原生 `<dialog>`（遮罩、Esc、焦点锁定都是原生的）。受控 `open` / `onClose`；所有弹窗打开、关闭都有过渡（面板略小略低 ↔ 原样、遮罩淡入淡出；CSS `@starting-style` + `transition-discrete`，内容在关闭动画播完前不卸载，每次打开换 key 重新挂载）；打开时聚焦 `data-autofocus` 元素，没有则聚焦面板。头部三种：`art`（插画）—— 新建（`NewFolderArt`）、登录（`SignInArt`）这种「欢迎」弹窗；`icon`（小图标块，`iconTone` 为 `soft` 渐变底 / `danger` 淡红底）—— 设置、删除确认这种办事的弹窗，**不放插画（太重）**，只有一块打开时左右摇一摇再立正（`animate-wiggle`）的圆角图标块 + 两颗小星星；都不传就是普通左对齐弹窗。传了 `art` 或 `icon`：顶部一团柔和光晕，图、标题、说明居中，关闭按钮在面板右上角。`DialogActions stretch`：按钮等宽并排 |
| `Collapsible` | 折叠行：点一行展开下面的内容，再点收起，展开 / 收起都有高度过渡（grid 行高 `0fr ↔ 1fr` + 淡入，0.3s）。整行是按钮（`aria-expanded`），悬停整行浅紫底（`bg-brand-wash`，**没有圆角**），行末 ⌄ 展开后翻成 ⌃。收着时内容加 `inert`。不用原生 `<details>`：它展开是瞬间的，能加动画的 `::details-content` 现在只有 Chrome 支持高度过渡 |
| `Drawer` | 抽屉：从右侧滑出的面板，用来**不离开当前页看详情**（文档）。和 `Dialog` 共用 `use-native-dialog.ts`（原生 `<dialog>`、受控 `open` / `onClose`、遮罩淡入淡出、内容在关闭动画播完前不卸载）。桌面上是浮在右侧的 `rounded-3xl` 面板（四周留 12px，最宽 44rem），手机上铺满全屏不圆角；滑入滑出 `translate` 300ms。头部固定（一行标题 + 一行 `meta` + 右上角关闭，所有抽屉一致，补充信息都放进 `meta`），只有内容区滚动；可选 `footer` 是底部固定的一条操作栏（`footerClassName` 可以让它只在手机上出现）。`Dialog` 是「做一件事」，`Drawer` 是「看」。**叠放**：一个抽屉开着时又打开另一个（章节抽屉里点出处打开文档），新的盖在上面（后打开的原生 dialog 在最上层，Esc 只关最上面那个），下面的往左让 3rem、露出一条边；关掉上面的，下面的退回来。谁压着谁记在 `drawer.tsx` 的模块级栈里，调用方什么都不用传 |
| `ConfirmDialog` | 确认弹窗：**每处只给 `title` 和 `description`**，按钮固定 —— `tone="confirm"` 主按钮色 Confirm，`tone="danger"` 红色 Delete（淡红垃圾桶图标块，两个按钮等宽并排；描述里的对象名用 `ConfirmSubject` 包成小标签），不允许自定义按钮文案和颜色。没有右上角关闭按钮（有「取消」；Esc、点遮罩照样能关）。接收一个 Server Action，处理中状态、错误显示都内置；**默认聚焦「取消」**，误按回车不会执行 |
| `Toast` | 弹出通知：**右上角**（顶栏下方；手机上左右撑满）的小窗，从上面落下来，几秒后自动消失，不占版面。用于「需要知道、但不值得在页面上留位置」的结果（上传失败、重复文件、Learn 开一轮失败、免费轮次用完）。四种 `tone`：`error` 红 / `success` 绿 / `info` 蓝 / `warning` 柠檬黄（`notice-*` 四个 token，比状态色亮）。样子：整块铺一层这个颜色的浅底 + 同色描边；左边一个实心色圆，里面的符号四种各不相同（✕ / ✓ / i / !，不看颜色也分得清；警告的符号用深色，黄底白字看不清）。出错和警告是 `role="alert"`，其他是 `status`。传 `id` 让同一条提示能再次出现；挂在不会因换页重新挂载的地方（否则换页时又弹一次） |
| `Tooltip` | 悬停提示（`components/ui/tooltip.tsx`，**全站唯一的提示气泡组件**，不在别处另写）：黑底白字（`bg-primary text-on-fill`，和首页 New 按钮同色；深色模式下是淡紫底深色字），`rounded-xl`、`shadow-composer`。`children` 是函数，拿到气泡 id 放到触发元素的 `aria-describedby`；`placement` 选 `bottom-start` / `bottom-end`（往离屏幕边缘远的方向展开），`wide` 是多行说明（`w-64`），不传是一行短提示；特殊位置用 `bubbleClassName`。**显示规则**：鼠标悬停，或键盘 Tab 到（`:focus-visible`）；**鼠标点击后不显示**（只认 `:focus-visible`，不用 focus-within）。上传按钮的格式说明、`InfoTip` 都用它。不用浏览器自带的 `title` 提示 |
| `InfoTip` | 标题旁边的 ⓘ：悬停或键盘聚焦时弹出一小段说明（白底圆角气泡，`text-xs`，宽 `w-64`，在图标下方：默认桌面左对齐，手机右对齐 —— 往右会伸出屏幕，隐藏时也会撑出横向滚动）。纯 CSS 显示隐藏；**只放纯文字**，鼠标移开就消失，放链接点不到。目前用在提问框左下角（免费额度、用谁的模型） |
| `Chip` | 可点的小胶囊（按钮）：点一下把值填进别处，如设置页的模型建议、提问的建议问题。传 `selected` 就是可选中的（带 `aria-pressed`，选中时淡品牌色高亮），不传就是普通按钮；`mono`（默认）用等宽字体，普通短句传 `mono={false}`。和 `Badge` / `Tag` 的区别：那两个只展示、不能点 |
| `Badge` / `CountBadge` | `Badge`：中性小胶囊（可带图标），比如示例想法卡片上的「Idea」。`CountBadge`：区块标题旁的数量，半浅的品牌紫底（品牌色混 22% 进 surface，不透明）+ 品牌色数字（`h-6 min-w-6 text-xs`，`tabular-nums`），看得到但不抢标题；不用实心（太显眼） |
| `Tag` | 等宽方角小标签：文件名、文件格式（`specs.md`、`MD`） |
| `SectionHeader` | 区块标题：`title` + 旁边的 `badges`（数量）+ 下一行 `description`，右边 `actions`。首页列表和知识库页的 Documents 共用，**不手写 h2** |
| `CardGrid` | 卡片网格（1 / 2 / 3 列），子元素是 `<li>` |
| `PageHeader` | 页面头部：`eyebrow` → `title`（右侧 `actions`）→ `description` → `meta`；知识库页、文档页、登录页、错误页、404 页共用。首页主视觉不用它。**不手写页面 h1** |
| `Skeleton` / `PageSkeleton` | 加载占位。路由的 `loading.tsx` 只引用这里的组件，不在路由里手写骨架 |
| `focus-ring`（`globals.css` 里的工具类） | 键盘焦点环。所有可交互元素写 `focus-ring`，**不手写** `focus-visible:ring-2 …` 那三个类 |
| `Card` / `panelClasses` | 白色内容面。`Card` = 带内边距的静态卡片；元素不同或不要内边距时（列表 `ul`、带标题栏的内容区）用 `panelClasses`，**不手写** `rounded-xl border border-line bg-surface` |
| `Alert` | 留在版面上的提示框：`danger`（加载失败、登录失败、弹窗里的操作失败）/ `info`（中性说明）/ `hint`（用法提示：浅紫底 + 提示图标，如知识点图谱上方）；可带 `title` |
| `EmptyState` | 空状态：白底虚线框；可选 `icon`、`title`、`action` |
| `BackLink` | 返回上一级的文字链接（左箭头 + 文字，过长截断） |
| `Eyebrow` | 等宽品牌色小标签 |
| `Pill` | 状态胶囊的样子（文字色 + 底 + 边框由使用方给）；文档状态 `StatusPill`、掌握程度 `StatePill` 都用它 |

出错和找不到：`src/app/(site)/error.tsx`（友好提示 + 重试；开发环境才显示错误原文，线上只显示错误编号）和 `src/app/not-found.tsx`。
页面上就地显示的加载失败（比如首页列表）同样：用户只看到一句话，排查信息只在开发环境显示。

组件放哪（目录规则见 `docs/codemap.md`，依赖方向由 ESLint 检查）：
- `src/components/ui/`：基础组件，和业务无关。
- `src/components/layout/`、`src/components/auth/`：跨功能共享的组件（顶栏、页脚、字标、登录弹窗）。
- `src/features/<功能>/components/`：某个功能自己的组件，如 `knowledge-base/components/`（`KnowledgeBaseCard`、`KnowledgeBaseForm` —— 新建和设置共用）、`documents/components/`（`DocumentList`、`UploadForm`）、`ask/components/`（`AskPanel`）。同一个功能的 Hook 放 `hooks/`，纯逻辑放 `utils/`，Server Action 在功能根目录的 `actions.ts`。
- `src/app/` 只放路由文件，不放组件。
- 静态资源（logo、apple-touch-icon、背景纹理）统一放在 `public/assets/`，按 `/assets/…` 引用；不用 `src/app/icon.png` 这类文件约定。logo 是 `public/assets/logo.svg`（Folio 折角纸 + 一颗黄色星星），在 `layout.tsx` 的 `metadata.icons` 里登记。

上传格式和大小的说明文字只从 `src/features/documents/utils/upload-rules.ts` 取（`UPLOAD_RULES`、`UPLOAD_HINT`），不在页面里写死。

**删除入口的约定**：
- 知识库：只在详情页标题旁的「···」菜单里（`components/ui/menu.tsx`，砖红字），首页卡片上不放，避免在列表里误删。
- 文档：行末 `IconButton`，桌面上悬停整行才出现（`md:opacity-0 md:group-hover:opacity-100`），触屏设备一直显示。

**文档区块**（知识库详情页）：
- **知识库页的工作区布局**（主人）：**三个标签 Documents / Ask / Learn**（学习链路：上传 → 提问 → 学习，见 `docs/ideas/learn/learning-loop.md`），**和设置页一样**：标签在上面，下面一块白色卡片放当前标签的内容。核心是**上传和提问框都在卡片的最上面**，第一屏一定看得到：
  - 页面头部用 `PageHeader compact`：不要小标签，标题小一号，描述 + 可见性 + 概况并成一行（概况和描述**同一种字体、同一个字号**（`text-[13px]` 灰色，比正文小一点，不用等宽字体）：`7 documents · 255 chunks · created Nov 6, 2026`（创建日期只写年月日，`formatCalendarDate`），有没就绪的时第一段是 `2 of 7 ready`、前面一个跳动的小点；**文档数、块数大一点**（`MetaFigure`：`text-sm tabular-nums`），颜色和周围一样，只靠字号强调；日期不强调；不显示总大小；文档数只在这里，不放在侧栏标题旁），右侧「分享」+「···」
  - **标签栏**（`features/knowledge-base/components/kb-tabs.tsx`，就是设置页的 `LinkTabs`，`mt-7`）：只有名字，不加编号、状态小字、箭头；有文档在处理时 Documents 旁边一个跳动的小点。`LinkTabs` 不加 `overflow-x-auto`：滚动容器会裁掉指着标签的引导气泡
  - **打开哪个标签**（`lib/kb-tab.ts`）：地址里的 `?tab=` → 上次停在的标签 → 第一次来：空知识库 Documents，有文档 Ask。上次的标签记在 cookie `askfolio-kb-tab`，**path 是这个知识库自己的地址**（`/kb/<id>`）：每个知识库各一份，只在打开它时才带上；服务端按它渲染（不闪）。标签栏在当前标签变了时写 cookie（点标签、打开带 `?tab=` 的链接都算）
  - **内容是一块普通白色卡片**（`panelClasses`，`mt-6`，宽屏最少 `lg:min-h-[max(32rem,calc(100dvh_-_18rem))]`，换标签时页面高度不跳）：**没有标题栏、没有渐变头部**（标签就是标题，不重复）；里面的面板不画自己的外框。卡片不能 `overflow-hidden`（会裁掉引导气泡）
  - **标签之间的连接**（链接都带参数，切过去的那个标签按参数做事）：Ask 回答下面（Copy 旁边，灰色小字 + `SparkleIcon`，悬停品牌色）「Quiz me on this」→ `?tab=learn&quiz=问题`，Learn 就这一问开一轮（主题名「From your question」）；Learn 讲解下面的「Ask about this」和收获页的「Ask about what you missed」→ `?tab=ask&ask=…`，填进 Ask 的提问框并聚焦，用户改一改再发。带过来的参数变了才生效（在渲染时比较，不用 effect）
  - Ask 有回答时，右上角 History 左边一个「New question」（ghost compact + `PlusIcon`）：收起当前一问一答（还在生成就先停下），建议问题回来；从 Learn 带问题过来（`?ask=`）时也会先收起之前的回答
  - Ask 的建议问题后面一个「More ideas」（灰色小字 + `RetryIcon`），换一组；现在是三组通用的假数据，以后换成从真实文档出的题（见 `docs/ideas/learn/learning-loop.md` 七点五）
  - **切标签不丢状态**：Ask 和 Learn 一直挂着，不是当前标签时只是隐藏（`hidden`），切回来时正在看的回答、答到一半的一轮都还在，回答还在生成时切走也不中断（隐藏时不跟着滚动）；Documents 是服务端渲染的列表，只在当前标签时渲染。三块显示时都播 `animate-tab-in`
  - **Learn 的空状态**：还没有就绪的文档时不显示主题，换成居中的 `LearnArt` + 标题 + 一句说明：没有文档 →「Learning starts with your documents」+ 墨黑「Upload a file」（去 Documents 标签）；文档还在处理 →「Almost ready to learn」，不放按钮
  - 加载占位（`PageSkeleton`）和这一页的版式一一对应：返回链接 → 标题 → 概况 → 三个标签 + 底线 → 一块白卡片（里面是搜索框和几行列表的细条占位，不画一整块灰色：大圆角的大灰块像个大椭圆）。`Skeleton` 默认胶囊圆角，调用方给了 `rounded-*` 时用调用方的
  - Ask 标签的卡片跟着回答变高，长回答整页滚动。回答生成时，回答的末尾在屏幕底部附近就整页跟着新字往下滚（`window.scrollBy`），用户往上翻了（末尾离屏幕底边超过 80px）就不打扰
  - Documents 标签（卡片里四周 `p-4 md:p-6`，和其他标签一样）：吸顶的搜索框（`h-9 rounded-full`，按文件名过滤）+ 右边墨黑的「Upload file」按钮（`UploadForm variant="button"`，`buttonClasses("primary", "sm", "h-9")`，和搜索框一样高；悬停弹出格式说明，文件也能拖到整块卡片上，`PanelDrop`）→ 一行表头（小号灰字 Name / Status / Type / Size / Added，下面一条 `border-line`）→ **每个文档一行**：图块 + 名字（`font-medium`）、状态胶囊（失败时旁边是重试图标）、类型、大小（等宽、右对齐）、添加日期、删除（悬停才出现）；**不显示块数**（切分是内部细节）；行与行之间一条 `divide-y divide-line` 细线，行是方角（圆角行配分隔线，线的两头会弯）；各列宽度固定（`document-list.tsx` 的 `COL`），表头和行共用，列才对得齐；窄屏只留图块、名字、状态、删除，宽一点依次加上大小、类型、日期。整行可点打开文档抽屉；**悬停和 Learn 的章节目录一样：整行 `bg-brand-wash`，标题变 `text-brand`**；正在看的那一行一直是 `bg-brand-wash`。还没有文档时整块是拖放区（`variant="dropzone"`，里面的「Upload file」也是墨黑 `primary`）
  - Ask 标签：右上角一行 History 按钮（`size="compact"` 的 ghost 文字按钮，`-mr-2` 让文字对齐提问框右边缘）→ **提问框** → 还没问时：紧跟着三个建议问题 `Chip`，下面是开场白（`AskArt` + "Answers about 知识库名 show up here" + 一句说明）；问了之后：当前这一问一答（`Exchange`）。再问就替换，**主区域只放当前这一问**，不像聊天产品那样一直往下堆
  - Thinking（发出问题、第一个字还没到）："Thinking" 后面是三个 3px 的小点依次跳起，贴着文字基线（`TypingDots`，大小由调用方给，`components/ui/typing-dots.tsx`，首页预览卡片也用它）。面板本身不加渐变和动效
  - 提问框：占位文字 "Ask anything about this library…"；左下角是快捷键提示（`font-mono text-xs`，手机上隐藏）+ `InfoTip`（额度和模型的说明，`features/ask/utils/quota.ts`）。不放在标题栏（会乱）
  - **History 抽屉**：头部和其他抽屉一样两行：标题 History，meta 写「知识库名 · 12 questions · Last asked Nov 12, 2026, 14:03」（不加 Knowledge base 前缀；最近一次的时间带年份，`formatFullDate`）（数量和时间来自已取到的第一页，取到之前只显示知识库）。`Drawer` 里按对话的样子列出以前的问答（和主区域同一个 `Exchange` 组件），按时间倒序：最新的在最上面，打开就停在顶部；更早的在最下面点「Show earlier questions」接在后面。按天分组：每天开头一条日期分隔线（两边 `h-px bg-line`，中间直接写日期 `text-xs font-medium text-graphite`，不加胶囊，写完整日期 `Tue, Nov 10, 2026`，`formatDay`）；每条回答气泡下面是时间（`17:56`），被中途停止的接着写 "· Stopped before the answer finished."。没有「Open」：历史只是看，不放回主区域；以后有了引用，气泡下面放来源 `SourceChip`，点开文档抽屉。只给主人看。每次打开现取最新一页（取的时候显示 Loading…），更早的在最下面点「Show earlier questions」加载
  - 一问一答（`features/ask/components/exchange.tsx`）：问题是右侧的淡紫气泡（`bg-brand-wash-strong`，右下角小圆角）；回答是左侧的浅灰气泡（`bg-bubble`，左上角小圆角，宽度跟内容走）。回答匀速打字（`use-typewriter.ts`，像视频播放器的缓冲：先攒 24 个字或 300ms 再开始；按平均来字速度匀速播放（30–250 字/秒），用落后多少微调（目标落后 0.4 秒，最快 2 倍、最慢 0.5 倍，慢下来而不是停住）；流结束后争取 0.8 秒吐完、不超过 750 字/秒；按时间算速度，不按帧；减少动态效果时直接显示）。**流式时分块渲染**（`StreamingMarkdown`：按空行切成顶层块，代码块里和列表 / 引用的续行不切，写完的块 memo 住不再重新解析，只有正在写的最后一块每帧更新；写完后整段渲染一次）；写完后气泡下面是 `CopyButton subtle`（灰色小字 Copy，复制后变对勾），历史里每条时间后面也有，前面是 Folio 小头像，正文 `text-[15px] leading-7`，块之间 `space-y-3`。**回答按 Markdown 渲染**（`components/markdown/markdown.tsx`，回答和文档预览共用，`variant` 分 `answer` / `document`，`react-markdown` + `remark-gfm`，不渲染原始 HTML，模型给的图片不显示）：
    - 标题：比正文大一点（`text-[17px] font-medium`），不用大标题；粗体只换成 `font-medium text-ink`，斜体换成 `text-ink`（不用粗体斜体）
    - 列表 `pl-5`，序号 / 圆点 `graphite/70`；引用块左边一条 `border-line-strong` 竖线，灰字
    - 行内代码：`rounded-md bg-ink/[0.06] font-mono text-[0.85em]`
    - 代码块：白底圆角卡片（`rounded-xl border-line bg-surface`），顶栏左边语言名、右边 `CopyButton subtle`，代码 `font-mono text-[13px]`，不折行，横向滚动；**语法高亮**用 `prism-react-renderer`（`code-highlight.tsx`，`React.lazy` 按需下载，回答里出现代码块才取，没到之前先显示无色代码）。配色是 globals.css `:root` / `.dark` 里的 `--color-code-*`（关键字品牌紫，字符串绿，函数橙，数字黄，类型 / 标签蓝，注释和标点灰），不用库自带主题。这几个变量不能放进 `@theme`：没有工具类用到它们，Tailwind 会把它们删掉。bash / java 从 `prismjs` 补（`prism-setup.ts` 先把 Prism 挂到全局），prisma 是自己写的简单语法。代码块按原文显示，原文里的空行、缺失的缩进都不改（比如笔记软件导出时每行后面多一个空行，也照原样显示）
    - 链接：只有完整网址（http / mailto）是链接；相对链接（`./other.md#x`）打不开，只显示成墨色文字
    - **引用角标**（`features/ask/components/citations.tsx`）：回答里的 `[n]` 变成小圆角标（`h-3.5 min-w-3.5 rounded-full bg-brand/10 font-mono text-[9px] text-brand`，像上标一样在前一个字的右上角：`relative -top-[0.5em]`，不用 `align-super`，免得撑高行距），悬停显示文件名；编号对不上任何来源时原样显示 `[n]`；代码块和行内代码里的 `[1]` 不动。来源文档被删了：灰色（`bg-ink/[0.06] text-graphite/60`）、点不开、悬停 "This document was deleted"
    - **来源胶囊**：气泡下面一行 `SourceChip`，只列回答里真的引用了的，按引用顺序；在 Copy 那一行上面
    - 点角标或来源：在当前页打开文档抽屉（`?doc=&from=&to=`），直接显示 Source，被引用的那一段 `<mark>` 高亮（`bg-brand/15 ring-2 ring-brand/15`）并滚到中间。历史抽屉里点来源时，文档抽屉叠在上面，关掉回到历史
    - 表格：外面一层 `rounded-xl border` 的横向滚动容器，行之间细线，表头 `bg-surface`
    - 链接：`textLinkClasses`，新标签页打开
    - 流式光标：CSS 伪元素 `.answer-caret`（globals.css）跟在最后一个段落 / 标题 / 列表项后面，不往 Markdown 里插字符。Thinking 也在回答气泡里。气泡下面的 `footer` 一行放说明（出错、被停止、时间、来源），和气泡左对齐
  - 来源文档胶囊（`SourceChip`，`components/markdown/source-chip.tsx`）：`rounded-full border-line bg-canvas font-mono text-xs`，前面品牌色序号 + 文件名（`1 embed-eval.md`）。传 `href` 是链接（点开文档抽屉），不传只展示（首页预览卡片）；文档已删除传 `deleted`：变灰、划线、点不开，悬停提示 "This document was deleted"
  - 空知识库：Documents 标签下面直接是整块拖放区（代替搜索框和列表）；Ask 的提问框不可用，开场白说明原因
  - **没有分步引导气泡**（原来的 `Tour` 已删除）：每个标签的空状态自己说明下一步 —— Documents 是整块拖放区；Ask 和 Learn 没有文档时是插画 + 说明 + 墨黑「Upload a file」（去 Documents 标签）；有文档在后台处理时，Documents 标签名旁边一个跳动的品牌色小点（`size-1.5 animate-pulse`，在 Ask / Learn 里也看得到），Queued / Processing 胶囊悬停（或键盘聚焦）时弹出「Indexing runs in the background…」（服务端组件里直接用 `<Tooltip describe>` 包一个可聚焦的 `span`，`describe` 让它给这个元素补上 `aria-describedby`）
  - **Learn 标签**（`features/learn/`，每一层只回答一个问题，见 `docs/product/design-log.md`；学习单位是 文档 → 章节，一次一道题，不打分）：
    - 首页（`home.tsx`，「我现在该练什么」）：**只有一个主角**：顶上一块（`bg-brand-wash rounded-2xl`，左边 `LearnArt`），有没做完的一轮是「Unfinished · 2 days ago / 章节名 / 文档 · question 2 of 3」+ Continue，否则是 Next up + Start，都熟了是「All caught up」+ Practice（混合）。下面一行灰色下划线链接「or mix questions from all your documents」。「Your documents」两列卡片（和首页知识库卡片同一种手法）：右上角一块斜着的淡色色块（`art-*`，按顺序轮流 lilac / sky / butter / mint），色块上站着同色的 Folio（`FolioFaceArt`）。两样都调淡，不用粉彩原色（原色和白卡片不和谐）：色块 `art-*/10–15`，Folio 身体是 40% 粉彩色 + 60% 卡片底色、折角 65%（传 `bodyClass` / `foldClass`）。**表情跟着这份文档的状态**（New 平静 `calm` / Learning、Familiar 微笑 / Gold star 惊喜 + 一颗金色小星星），悬停卡片时往上跳一下，**表情不换，只动细节**：嘴巴放大一点（圆嘴、笑嘴放大 1.25 倍，一字嘴变长），眼睛略睁大，腮红变深（卡片带具名的 `group/folio`，`Folio` 里用 `group-hover/folio:`，别处普通的 `group` 不会牵动它）；左边标题（最多占 62% 宽）→ 状态胶囊 → 进度一句话 + › → 细进度条。**不写文档类型**（MD / PDF）：学的是内容，不是文件格式。标题右边一个齿轮 `IconButton`（Question types）→ 标准 `Dialog`（`icon` 头部）：四张选项卡片（图标块 + 一句说明，Automatic · recommended），选了立刻生效并关上。**开始之前没有任何题型选择**
    - 文档页（`doc-view.tsx`，「学到哪了」）：「‹ All documents」→ 文件图块 + 标题 + 进度一句话 + 右边文字链接「Practice whole document」→ 细进度条 → **Next up**（主按钮 Start；有没做完的一轮时是「Unfinished」+「Continue · 2 / 3」；都熟了是「You know this document well」）→「Sections」+ 搜索框 → 按文档顺序编号的目录（`divide-y`，方角行；编号、章节名、状态胶囊 `StatePill`、›）。**点一行打开章节抽屉（只看）；悬停这一行时开练**：整行 `bg-brand-wash`（不是灰色），章节名变 `text-brand`（和 Documents 列表一致），编号淡出换成品牌紫实心小三角（`PlayIcon`，只是标记，本身没有悬停效果、没有提示），行末展开墨黑实心小胶囊「Practice」（`h-7 bg-primary text-on-fill text-xs font-medium`，悬停 `bg-primary/85`，深色模式是淡紫；试过淡紫底：不醒目、不好读）（没做完的那一节「Continue · 2/3」），宽度 0 → 自身（grid `0fr → 1fr`，300ms），把状态胶囊往左挤。整行是铺满的底层按钮，Practice 叠在上面（兄弟元素，不嵌套）。手机上没有悬停：不显示三角和 Practice，开练在抽屉底部
    - 章节抽屉（`section-drawer.tsx`，「掌握得怎样」）：标准 `Drawer`，标题是章节名，meta 是等宽小字「Section 03 of 12 · 文档名」，头部只有关闭（不放上一节 / 下一节：章节抽屉是从目录点进来看一节的，看完关掉回目录）。内容：状态胶囊 + 一句依据 →「Your past questions · 3」（不放原文：要看原文从出处点进文档抽屉）：`Collapsible`（展开 / 收起有过渡），每行对 / 再看看的小图块 + 题目 + 日期 · 题型 + ⌄（展开后翻成 ⌃），展开是当时的讲解和原文引用（和题目左对齐，不缩进；出处能点，文档抽屉叠在上面并高亮那一句）；没有时一句「Nothing yet.」。**桌面上抽屉里没有 Practice**（抽屉是「看」，开练要换页面，放进来就成了先关抽屉再换页的两次跳转）；手机上抽屉铺满全屏，底部一条（`Drawer` 的 `footer` + `footerClassName="md:hidden"`）整宽主按钮 Practice this section / Continue · question 2
    - 一轮里的题型（`type-row.tsx` 的 `TypeRow`）：题目上方一行带边框的说明（不能点）：品牌色题型图标 + 名字（`font-medium`）+ `auto` 小胶囊（系统选的才有）+ 一句灰色理由（Picked because this section is new / Your default, set on the Learn home）。**一轮里不能换题型**：题目在开始时一次出好（见 `docs/ideas/agent/learn-graph.md`），想固定某种在首页的题型设置里改，下一轮生效。原来的「Change + 展开三张选项卡片」已去掉
    - 混合练习时每道题的「Question n」后面跟着灰色小字出处「文档 · 章节」，练整份文档时只写章节；收获页最右边一个 ghost「Done」，回到进来的地方（首页或文档视图）
    - 一轮：顶上图块（文档的文件图块；混合 / 从 Ask 来时是淡紫星星）+ 范围名 + 小字「所在文档 · 题型」，右边几段短条进度 + `2 / 3`（只说第几题，不说对了几题）+ 关闭；内容 `max-w-2xl` 居中。题目在淡紫底块里（等宽小字 Question n）；选项是 `rounded-xl` 按钮（选中淡紫 + 实心紫字母；判后正确的绿色对勾，选错的划掉变灰，**不用红色**）；讲解前一个小图块（对 = 薄荷绿对勾，再看看 = 黄色 `RetryIcon`），正文带角标，下面直接引用原文那一句（左边品牌色竖线 + `mark` 高亮）；底部左「Ask about this →」右下一题
    - 闪卡：后面垫两张往两边斜着散开的卡（`bg-art-lilac/45` 左斜 6°、`bg-art-sky/55` 右斜 4°，露出边角），前面一张 `bg-flashcard`（薰衣草紫：比品牌紫浅一档，品牌紫整块铺开太重；深色模式单独一个值）+ `text-on-fill` 的大卡（`rounded-3xl h-72`，品牌色柔光投影），右下角一个 `opacity-10` 的大问号水印、右上两颗 `SparkleMark`，左上等宽小字「主题 · 1 / 3」，问题 `text-2xl` 左对齐，左下「Tap to flip」半透明胶囊（`bg-on-fill/15`）；点一下 3D 翻面（`perspective` + `transform-3d` + `rotate-y-180` + `backface-hidden`，500ms）到白底的答案；翻过来后下面是「From your documents」原文引用，再下面三个自评按钮（`FolioFaceArt` 的 sad / happy / wow + Still learning / Almost / Knew it，不用 emoji），只有 Knew it 算记住
    - 用自己的话讲：作答后列「You covered」「One thing missing」，再一块淡紫底的 Follow-up（只追问一次，可以跳过）
    - 收获：`LearnArt mood="wow"` + 「What you picked up」+ 软状态变化（两个胶囊中间一个 →，没变就不显示）→ 每条一张小卡（对勾 / 值得再看 + 来源 `SourceChip`）→ 下一步按钮：接着学（主按钮）/ 换下一个主题 / 去问一问
  - 访客：只读，上下堆叠的 Documents 区块（`SectionHeader` + 列表，空时 `EmptyState` + `EmptyBoxArt`）
- **紧凑文档行**（`compact`）：`size-9` 图块 + 文件名 + 一行「状态胶囊 + 大小」（和完整列表同一个 `StatusPill`），失败时 Failed 胶囊紧挨着重试图标，悬停胶囊看原因；行本身没有边框和阴影，悬停 `hover:bg-canvas`，不放 View 按钮，删除悬停才出现
- 访客看到的是 `Alert` 提示，没有提问区块
- 访客的 Documents 区块头：「Documents」+ 数量 `CountBadge`（索引中时旁边加脉动的品牌色圆点 + Indexing），下面一行「N of M documents ready.」
- 上传入口两种形态（`UploadForm`）：有文档时是搜索框右边墨黑的「Upload file」按钮（`variant="button"`，默认值）；还没有文档时是面板里的整块拖放区（`variant="dropzone"`）：`UploadArt`（`w-32`）→ 标题 + 一句说明 → 格式小标签（`Tag`）+ 大小上限 → `Upload file` 按钮（`buttonClasses("primary", "sm")`，墨黑，宽度跟着文字走），整块都可点，圆角 `rounded-2xl`（比面板小一档）。两种都能拖入文件；拖到上方时实线品牌色边框 + 标题变成 Release to upload，拖放区插画里的纸升得更高。file input 带空 `title`，避免浏览器弹出原生的「未选择任何文件」提示。格式和上限都取自 `src/features/documents/utils/upload-rules.ts`。
- 访客的只读列表（宽版 `DocumentList`）**不用表格**（表头 + 固定列显得死板）。每个文档一张独立的圆角小卡片（`rounded-2xl border shadow-card`，行间 `space-y-1.5`，不用分隔线），悬停边框淡紫 + `bg-brand-wash`。每行：
  - 左：`size-11 rounded-lg` 的浅色图块（Markdown 淡紫、纯文本蜜桃粉、PDF 天蓝、Word 奶黄，和知识库卡片同一种图块；颜色只在 `lib/file-types.ts` 里定义），里面是 `FileTileArt` 小文件（折角纸片，写着 MD / TXT，用调浅的颜色 `TINT`，一列排在一起不抢眼），平时放正、悬停整行时朝左歪一下（`group-hover:-rotate-6`）；行高紧凑（`py-2.5`）
  - 中：文件名（点开文档抽屉，悬停变品牌色）+ 一行小字「类型 · 大小 · 字符数 · 时间」（不显示切分的块数：那是内部细节），失败时换成错误原因（只读，没有 Retry）；`truncate`，手机上去掉字符数
  - 右：状态胶囊 · `View`（ghost 按钮，手机上隐藏 —— 文件名本身就是链接）。重试和删除只在主人的紧凑列表里
- 打开文档抽屉的链接（文件名、View、引用角标、来源胶囊）一律 `replace` + `scroll={false}`：抽屉和标签页一样不占浏览器历史，关抽屉也是 `replace`，后退直接离开这一页（理由见 `lib/routes.ts` 的 `routes.document`）
- **文档抽屉**（`View` 和文件名都打开它，不跳页）：地址是知识库页加 `?doc={docId}`，刷新、分享都还停在打开状态；旧地址 `/kb/{id}/documents/{docId}` 只做跳转。抽屉头部：文件名 + 状态 + 元信息；内容区顶部一条吸顶的浅灰条（`ViewerBar`；右边「Open in new tab」在前、Copy 在后。「Open in new tab」只在 Preview 视图时出现（`ghost` 小按钮，手机上只留图标）：PDF 打开原文件，其他格式打开单独的文档查看页 `/documents/{id}`——**只有文档的预览**，没有顶栏、标题、切换：md / txt 放在一张 `rounded-2xl bg-surface` 卡片上，Word 的白纸直接放在深色背景上；文件名只在浏览器标签标题和一个 `sr-only` 的 h1 里）。
  正文按文件格式交给一个查看器（`features/documents/components/viewers/`，登记表 `viewerFor`，每种格式一个，不在抽屉里写 if）。**视图名按概念起，所有格式一样**：`Preview`（看文档的样子：渲染后的 Markdown、Word 排版、PDF 阅读器）/ `Indexed`（被索引的那份文字，检索和引用都基于它，引用高亮只在这里），用 `ViewSwitch`（`Segmented` `xs`，Indexed 选项带 `hint`：文字后面一个小 ⓘ，悬停 ⓘ 或键盘聚焦这个选项时弹出说明）；纯文本也是 Preview / Indexed：Preview 用正文字体、墨色，`text-[15px] leading-7 whitespace-pre-wrap`，行宽 `max-w-[70ch]`。从列表打开默认 Preview，从引用打开默认 Indexed。
  PDF 的 Preview 是浏览器自带的 PDF 阅读器（`<iframe>`，铺满抽屉内容区的高度）；从引用打开时高亮上方一行「The highlighted passage is on page N.」+ `View it in the PDF`，点了切到 Preview 并翻到那一页（`#page=N`）。Word 的 Preview 用 docx-preview 渲染：灰底（`canvas`）上一张白纸（`page` token，纸上的颜色是一套固定的浅色值 `page-ink` / `page-line` / `page-link`，不能用 `ink` / `line` / `brand`；深色模式下整张纸加 `invert(0.9) hue-rotate(180deg)`，图片再反一次），页边距统一成我们的阅读边距，样式覆盖写在 `globals.css` 的 `.docx-original`；只统一「原样显示反而难看」的部分（字体、默认文字颜色、行距、段距、过大的字号、无边框表格的分隔线、链接色），文档自己的标题层级、加粗、特意设置的颜色和底色保留。
  Markdown 的 Preview 用 `Markdown variant="document"`（一级标题 `text-2xl`，二级 `text-xl`，块间 `space-y-4`）；Indexed 是规范文本 `font-mono text-sm leading-6 whitespace-pre-wrap`（`viewers/text-view.tsx`）；超过 20 万字符只显示前面部分并说明。
- 让 `<Link>` 长得像按钮：用 `buttonClasses(variant, size)`，不要复制按钮的类名。要在某个断点隐藏它，**把 `hidden` 放在外层元素上** —— `buttonClasses` 自带 `inline-flex`，同一个元素上写 `hidden` 会打架。
- 区块头的上传按钮：手机上文案是「Upload」，`sm` 以上是「Upload files」。按钮一律不折行（`buttonClasses` 自带 `whitespace-nowrap`）。
- **上传过程不加「上传中」的临时行**：上传通常很快，临时行一闪就被真实的一行替换，状态跳变反而突兀。
  上传中只由按钮自己显示 Uploading…；传完后新文档以 Queued 出现，之后的状态由 `AutoRefresh` 轮询更新。
- **上传结果不在按钮旁边显示文字**（会挤动整个区块）：成功不提示 —— 新文档立刻以 Queued 出现在列表里；重复文件、失败用 `Toast`。
- **知识库标题旁只放主人的操作**（2026-11-26 定，2026-11-27 改）：「编辑」「删除」两个 ghost 小按钮直接摆出来（删除用 `ghost-danger`，悬停变红；手机宽度只显示图标），分享链接打开时前面再加「分享」。原来编辑 / 删除收在「···」菜单里，作者说根本看不到。以前学习报告、知识点图谱、编程练习、模拟卷也平铺在这一排，七个按钮看不出主次；这四个属于学习、也是付费功能，挪到 Learn 标签最下面的**「更多练法」**（`features/learn/components/home/more-tools.tsx`：标题旁不加标签（整个 Learn 本来就只给 App 用户），两列白卡，彩色小图块 + 线条图标 + 名字 + 一句说明 + 右箭头）。描述一行最宽 `max-w-sm`，超出省略号，悬停看全文。
- 都必须经过 `ConfirmDialog`，文案写清楚删的是什么、连带删什么。

新加原语前先确认现有原语满足不了需求。

## 11.5 设置页

**左侧分组导航**（`SideNav`，`components/ui/side-nav.tsx`；当前一项记在地址里 `?tab=`，不带就是第一个；组件自己吸顶 `sticky top-[calc(var(--header-h)+2rem)]`，点页内锚点整页滚动时留在原地，页面不用再包一层）：组名用等宽小写大写字，当前项 `bg-brand-wash-strong`；Preferences 下面挂 Ask / Learn 两个页内锚点（左边一条细线）。窄屏（`md` 以下）左栏换成顶部一排 `LinkTabs`。两组：Account = Profile / Model & usage（Free answers → Your own model → This month：用量两栏，回答数用大号细字 `text-[1.75rem] font-light`，token 用 `font-mono text-xs`，`12.3K` 这种缩写）；Study = Preferences（Ask 段：回答长度 + 收起来的「高级」temperature、回答长度上限；Learn 段：题型四张卡片 + 每轮题数 5 / 10 / 15 / 20 + 追问开 / 关）/ Memory。
- 偏好**改了就存**，没有保存按钮（`features/settings/hooks/auto-save.ts`）：先改界面，再提交；滑块停下 400ms 才保存。卡片底部一行小字 `Saving…` / `Saved. Applies to your next question.` / 红字错误。
- 每个设置项一行（`SettingRow`）：左边标题 + 一句说明（说明跟着选中的值变，比如长度选 Detailed 就写 "Explains the reasoning and adds examples."），右边控件；手机上上下排。
- temperature：0–1 的原生滑块（`accent-brand`），没设过显示 `Model default`、滑块变淡；设过后右上角有 Reset。用到不收 temperature 的模型（Claude）时，下面一行小字点名是哪个模型。
- 回答长度上限：`Segmented`（Default / 1K / 2K / 4K / 8K / 16K），说明里写出免费回答的上限。

## 12. 完成前自检

1. 截图检查桌面（1280）和手机（375）宽度，没有横向滚动。
   无头 Chrome 截图时 CSS 动画可能停在中途，加 `--force-prefers-reduced-motion` 看最终状态；
   `--window-size` 小于约 500px 时会被浏览器撑宽，手机宽度要用 DevTools 协议的
   `Emulation.setDeviceMetricsOverride`，或者把页面放进 375px 宽的 iframe 里截。
2. `grep -rnE "(zinc|gray|slate|indigo|neutral)-[0-9]|shadow-|rounded-(lg|2xl|3xl)|font-(semibold|bold)|#[0-9a-fA-F]{6}" apps/web/app apps/web/components`
   应该只剩 `globals.css` 的 token 定义、`layout.tsx` 的字标和 `composer.tsx` 的 composer 外框。
3. 只加载了两种字体（`layout.tsx` 里只有两个 `next/font` 调用）。
4. 所有字号都能在第 3 节的表里找到。
5. `pnpm typecheck`、`pnpm lint`、`pnpm test` 都通过（看退出码，不要接 `| tail` —— 管道会吞掉失败）。

## 12.5 手机端（apps/mobile）和网页不同的地方

手机端和网页共用 token、文案、插画。视觉方向是「**彩色方块 + Folio 陪你学**」（2026-11-20 定稿，取代 11-19 的「学习笔记本」；过程见 `docs/product/design-log.md` 同一天）。共用零件在 `apps/mobile/src/ui/blocks.tsx`。

- **输入和键盘**（2026-11-27 定，所有输入的地方都一样，做在共用组件里，页面不用自己写）：点空白处收起键盘，往下拖内容也收。整页的滚动区靠 `Screen`（自己写 `ScrollView` 的页面铺上 `ui/screen.tsx` 的 `keyboardTaps`）；底部抽屉靠 `Sheet`：传了 `keyboard` 的抽屉，点内容区空白收键盘（不包顶部能拖的那一截，否则拖不动）。输入框用 `ui/field.tsx` 的 `Field`：**白底 `ui.card`**（2026-12-06 从纸色改成白色，纸色页面上才看得清哪里能输入）、细边框、聚焦时品牌紫边；高度至少 52、不写死，文字不会溢出边框；一段话的内容（知识库描述、记忆）加 `multiline`，跟着内容长高到 5 行，键盘的「完成」收键盘、不换行。
- **样式全部走 `theme.ts` 的档位，组件里不写数字**（2026-11-26 定；`src/ui/tokens.test.ts` 扫源码拦住写死的数字）：
  - **字号连行高 `typo`**：11 小标签 · 12 元信息 · 13 说明 · 15 正文 · 16 小标题 · 18 区块标题 · 22 卡片大字 / 等宽大数字 · 26 主卡大字 · 30 页面大标题 · 46 特大数字；读的正文 `typo.reading`（15 / 26，小一号 `readingSmall` 13 / 22，大一号 `readingLarge` 18 / 30）；整段等宽 `typo.code`（13 / 21）。`ui/text.tsx` 的几种文字也从这里取。用法 `style={{ ...typo[12] }}`，不单独写 lineHeight。以前 27 种字号、21 种行高，就近归档，一样近取大的。
  - **图标 `iconSize`**：10 角标里 · 12 小胶囊里 · 14 按钮里 · 16 列表行、抽屉里 · 20 单独的大图标（标签栏 / 头部图标自己有大小）。
  - **透明度 `alphas`**：底色 4 / 8 / 12 / 20，文字和线条 30 / 45 / 60 / 75 / 90；写 `alpha(ui.ink, alphas[60])`。
  - **按下**：整块按钮 `opacity: pressed ? pressedOpacity : 1`（0.7）；列表行改淡紫底，不变淡。
  - **边框 `border`**：`hair` 1 普通 · `strong` 1.5 虚线和强调 · `selected` 2 选中。
- **深色模式**：标签页头部扫码旁边一个月亮 / 太阳图标（`ui/theme-button.tsx`；月亮是墨色弯月 + 右上角紫色四角小星（和 Sparkle 同形），太阳是墨色圆 + 紫色光线），点了在浅色和深色之间切换，选的记在本机（`theme.ts` 的 `SCHEME_KEY`），没选过就跟着系统；颜色是打开 App 时定的，所以切换后重新加载一次 App。
- **间距只用 `theme.ts` 的 `space` 几档，组件里不写数字**（2026-11-25 定：以前各写各的 6、7、9、10、11、13、14、18、22…，排出来乱）：和网页 Tailwind 同一套，键就是 Tailwind 的档位 —— `space[0.5]` 2 发丝级 · `[1]` 4 图标和字、标题和说明 · `[1.5]` 6 列表行之间、小胶囊里 · `[2]` 8 一组小按钮之间 · `[3]` 12 卡片内边、组内间距、标题 → 内容 · `[4]` 16 大卡片内边、抽屉内容 · `[5]` 20 页面左右、彩色方块内边 · `[6]` 24 区块之间 · `[8]` 32 大区块之间 · `[10]` 40 页面顶部 / 底部留白。比 40 大的是「给插画 / 浮着的按钮让位」，可以写数字。**`src/ui/tokens.test.ts` 扫源码**：margin / padding / gap 里出现 1–40 的数字、圆角写数字或在档位上加减，测试就失败。选中卡片这类要加粗边框又不想让内容挪位的，用盖在上面的一层边框，不用「内边距减 1」补偿。
- **圆角只用 `theme.ts` 的 `radius` 几档，组件里不写数字**（整体比网页小一点：屏幕窄，圆角大了显得笨）：`xs` 3 很小的标记（状态小方点、气泡尖角）· `sm` 8 小块（图标底、原文引用块）· `md` 12 输入框、选项、验证码格 · `lg` 16 白卡片、列表、选择卡片 · `xl` 20 彩色方块、大题卡、底部抽屉的上两个角、对话气泡（靠说话人的那个角用 `xs` 做小尖角） · `pill` 胶囊和圆（按钮、标签、圆形图标底、进度条）。新零件先在这几档里挑，挑不出来就是设计有问题，不要加新的数。
- **底部抽屉**一律用 `ui/sheet.tsx` 的 `Sheet`：纸色底、只有上面两个角圆（`radius.xl`）、顶部小横条、标题行右边一行灰色小字；内容会变多的列表传 `tall`（占屏幕 88%），否则按内容高度、最多 75%。表单的底部按钮用 `footer`：主按钮和取消固定在抽屉底部，上面的内容滚动，抽屉最多 90%（2026-12-06，新建知识库的「创建」不再被挤到屏幕外）。换知识库、问答历史都用它，不要另写 Modal。
- **底色**：普通页面是暖白纸 `#f5f4f1`；**有对话的页面（提问、做题）是白底**：浅灰的气泡要放在白底上才看得出来（和网页的白色面板一样）。
- **彩色方块（`Tile`）**：骨架。插画色按透明度叠在纸上（紫 35%、黄 45%、绿 / 蓝 40%、蜜桃 38%，`tint()`），圆角 `radius.xl`，一块一件事，块里放网页的插画（`LearnArt`、`AskArt`、文件夹、上传）。方块上的字是墨色，说明是墨色 60%；大数字用等宽字体（`TileFigure`）。一页可以有几块不同颜色。
- **首页**（学习标签）：标题就是模块名「学习」（2026-11-26 起不再写「晚上好，名字」，和其他标签一样）；紫色大方块「接着做 / 下一节」（上面一行小字「接着做 · 3 / 10」或「下一节」，下面文档名（大字 26）+ 章节名（小一档：section 18 号、常规字重、淡一点），黑色胶囊按钮，右下角 `LearnArt`）；黄色「提问」、绿色「学习报告」（标题在上 + 右上角小圆箭头 `TileArrow` 说明能点 + 下面等宽大数字「已掌握几节 / 一共几节」；以数字为主的方块要能点进去时都这样加箭头）、蓝色「更多练法」（2026-11-26 代替「知识库」方块；功能还在打磨，现在不能点、不加小箭头，下面一行 12 号小字「即将推出」，推出时换成「换个方式，能帮你学得更扎实」，见 `docs/ideas/learn/mobile-more-ways.md`）；下面「可以问问」白色胶囊。
- **知识库标签（知识库标签）**：一次看一个知识库，右上角胶囊切换（底部弹出列表，选过的记在本机）；淡紫大方块（知识库名 + 掌握度条 + 文件夹插画，点了进详情）；文档是白色列表卡（`listCard`：白底、圆角 `radius.lg`、很淡的投影）+ 文件小图块（`FileTile`，网页 FileTileArt）+ 掌握状态胶囊；最下面虚线「上传文件」。
- **做题**：题目在**紫色大题卡**上（`#8a7be3`，网页闪卡正面同一种，圆角 `radius.xl`，右下角很淡的大问号）；选项是圆角 `radius.md` 的卡片，选中淡紫底（`brand-wash`）+ 2px 品牌紫边，判完后正确答案薄荷绿。批改是一段**对话**（见下）。闪卡背面是白卡，后面垫两张斜放的淡紫、淡蓝卡；自评是三块彩色方块（蜜桃 / 黄 / 绿 + 三种表情的 Folio）。
- **对话气泡**（`Say` / `Mine`，颜色照网页 `apps/web/src/features/ask/components/exchange.tsx`）：你的话靠右、淡紫 `#f0eefb`（`brand-wash-strong`）；Folio 的话靠左，前面 32px 淡紫圆底的 Folio 小头像。气泡大圆角（`radius.xl`），靠说话人的那个角是小尖角（`radius.xs`）。Folio 的气泡在纸色页面上是**白底 + 一圈细边框**（`ui.line`），在白色页面（做题）上是浅灰（`bubble`）、无边框；**都不用投影**（试过投影 + 光晕的方案，和其他页面不一致）。提问页的气泡上面加一行小字「Folio」（`Say` 的 `name`）。引用角标是品牌色小圆标（`CiteMark`），原文引用块左边一条品牌紫、被引用的那句高亮（`SourceQuote`）。试过黑色的「你的话」气泡，作者嫌丑。
- **深色模式**（见 design-log 2026-11-24）：打开 App 时按系统选浅色 / 深色（`theme.ts` 的 `scheme`，两套颜色都在 tokens）。深色是靛紫夜色（不是中性黑）。**彩色方块两种模式下是同一块明亮的粉彩**（`tint()` 混进浅色的纸，不叠在深色底上），**方块上的东西一律用浅色模式的颜色**：`Tile` 会自动给里面的 `T` / `Button` / `Art` 标上「在方块上」（`src/ui/on-tile.tsx`），它们自己换成 `onTile` 的颜色；页面里在方块上手写颜色时用 `onTile.ink` / `onTile.sub` / `onTile.fill`，**不要用 `ui.ink`**（深色下是浅色的字）。不是 `Tile` 但用 `tint()` 上色、里面有字或插画的块，自己包一层 `<OnTile>`。
- **粉色不铺底**：粉色（`art-peach`，「待巩固」的颜色）只用在小面积的东西上（进度条的一段、编号小方块、状态胶囊、插画点缀），**不拿它当卡片或方块的底色**：铺大了发红、不清新。要提示「出问题了」用白卡 + Folio 的表情；按状态上色的大方块，碰到待巩固时改用淡紫。
- **文档页**（`app/doc/[id].tsx`，知识库标签上点一份文档进来；规则和文案和网页 doc-view 同一套）：淡紫头部（知识库名 · 几个章节、文档名、进度一句话、分段进度条、斜放的大文件图块）→ 奶油黄「下一节」（继续 / 开始 + 「练习整份文档」，右下角开心的 Folio）→ 章节目录一张白卡：**编号放进状态色的小方块**（没开始是纸色），名字 + 一行状态，分隔线从编号方块下面开始（和卡片内容左右对齐，不留缺口）。点一节从底部升起**章节详情**（`features/learn/section-sheet.tsx`）：淡紫头部（编号 / 总数 · 文档名 + 状态胶囊、章节名、一句依据）、答过的题一张白卡细线分隔、底部墨黑「练习这一节」。
- **偏好页**（`app/preferences.tsx`）：「我的」页分两组（等宽小字组名 ACCOUNT / STUDY），STUDY 里一行 Preferences，点进去单独一页（和「模型和用量」一样，较重的设置都单开一页，以后加新的也放得下）：每段一张 `SettingCard`：Ask 段回答长度（`Segmented` 铺满），Learn 段四张题型卡片（`features/learn/question-types.tsx` 的 `QuestionTypeCards`：自动推荐 / 快速检查 / 用自己的话讲 / 闪卡）+ 每轮题数 5 / 10 / 15 / 20 + 追问开 / 关（说明跟着变）；最下面「Memory」一张可点的白卡片进记忆页（`app/memory.tsx`：开关 + 上次整理时间 +「现在整理」，按类别每类一张白卡，每条右边「Edit」「Forget」文字按钮，最下面红字「Forget everything」，删除都先确认）。点了先换界面再存，从下一轮开始生效。学习页紫色大方块右上角的小圆钮（滑杆）跳到这一页。
- **知识库设置**：知识库标签上当前知识库卡片右上角的「···」→ 底部抽屉里「编辑」（`app/edit-library.tsx`，和新建同一张表单 `features/libraries/library-form.tsx`）/「删除」（`ConfirmSheet`，说清楚里面几个文档、问答历史和学习记录会一起删）。以前的单独知识库详情页 `app/kb/[id].tsx` 2026-11-26 删了：拍照上传、分享进来传完都回到知识库标签并选中那个知识库。
- **知识库管资料、学习管练习**（2026-11-25 定）：知识库标签的标题和底部标签同名「知识库 / Library」（以前叫「书架」）。知识库标签里点一份文档 → **文档详情**（`app/document/[id].tsx`，和网页的文档抽屉同一套内容）：头部返回 + 文件图块 + 文件名，下面一行等宽小字「类型 · 大小 · 字数 · 添加于某天」（没处理好加状态胶囊）；一行：左边小号的浅灰底分段按钮「预览 / 索引文本」（`ui/segmented.tsx`：选中的白色小胶囊用弹簧滑过去，和 iOS 分段控件一样，按内容宽度不撑满；两个标签各自一个滚动区，看过就留着，切换是交叉淡入淡出，长文档切回来不卡），右边白底细边小按钮「练习」（图标用学习标签那叠题卡 `TabIcon name="learn"`，不用铅笔：铅笔是编辑；还没切好章节时不显示）；预览里 Markdown 标题不显示 #（原文查看页才留淡淡的 #），代码块等宽字 + 浅灰底 + 细边，写了语言的（```python / ```js）按语言上色（`features/source/code-block.tsx`，和网页同一个库 prism-react-renderer、同一套代码色 `ui.code`，词类和颜色的对应在 `@askfolio/core/code`，两端共用；原文查看页里被引用的那块代码不上色，好标深被引用的字）；预览：Markdown / Word / 纯文本按排版显示，PDF 在 iOS 上直接显示在页面里（`features/documents/pdf-view.tsx`，WebView 能翻页放大，不用再点一下），安卓的 WebView 不能显示 PDF，暂时还是一块「打开 PDF」交给系统预览（以后打了开发版换原生 PDF 组件，两端统一），拍照上传的是一页一页原照片；索引文本：上面一行灰字说明，下面原样的规范文本（等宽、可选中）。学习标签在方块下面放**「学习进度」**（`features/learn/documents-list.tsx`，和知识库里的文档列表样式不同）：一张白卡，每份一行、细线隔开：左边进度圆环里站着 Folio，**圆环和 Folio 的颜色、表情都跟着这份文档的状态**（没开始淡紫平静、在学天蓝开心、熟了薄荷绿开心、金星黄色惊喜；圆环不用品牌深紫，作者觉得太深）；中间标题 + 状态胶囊（没开始的不显示）+「下一节 · 某某」；右边等宽大数字「2/6」。按最该练的排（在学 → 没开始 → 熟了 → 金星），超过 5 份先显示 5 份 + 灰字「显示全部 n 份」原地展开；点进去是这份文档的学习页（`app/doc/[id].tsx`）。知识库标签**一次看一个知识库**（2026-11-26 定；横滑一排卡片、整体缩小、选中放大、上下两区都试过）：标题下面是和学习、提问页一样的小切换入口（`ui/library-picker.tsx`），**新建知识库放在切换抽屉最下面**（黑色大按钮「+ 新建知识库」，三个标签页都有；放标题行右边会撑开标题和切换入口的间距，和其他页不一致，作者选了方案 N2）；下面隔 `space[5]`（和学习页一样）是**一张当前知识库的长方形卡片**（`features/libraries/library-card.tsx`）：白卡 + 细边，右上角斜着的淡色色块 + 淡色大 Folio（`ui/pale-folio.tsx`，颜色按知识库顺序轮流，和切换入口的头像同一套 `ART_COLORS`：淡紫、天蓝、薄荷绿、蜜桃、奶油黄），左边知识库名（section）→ 灰色小字简介（有才显示，最多两行）→ 底部等宽大数字「3 份文档」+ 一行小字（处理中几份 / 共多大）；右上角半透明白底的「···」小圆钮，点了从底部抽屉里选「编辑」「删除」（`ui/menu-sheet.tsx`）。卡片下面「文档」小标题 + 文档列表。**当前知识库还是空的**（别的知识库有文档时）：学习页和提问页最上面都放同一条提示（`features/libraries/empty-prompt.tsx`，方案 E-b）：一条高 48 的淡紫长胶囊（品牌紫 9% 混进白），上传文件线条图标（文件轮廓右下角断开、一个向上箭头，作者给的参考；线条粗细和颜色同「编辑 / 删除」小胶囊的图标：石墨灰、约 1px，和文字隔 7）+「某某还是空的，**去上传资料**」（知识库名不加引号；后半句品牌紫，和前半句隔 5）+ 右箭头，整条可点；点了去知识库标签并直接弹出选文件（取消就停在知识库标签，那里有上传方块和拍照上传）。以前的大白卡（插画 + 两个大按钮）作者嫌大。提问页能不能问看**有没有已就绪的文档**（不看文档数）：没有时提问框照样在，只是禁用（变淡、不能输入、没有麦克风，提示字写「上传资料后就能提问」或「文档还在处理…」；作者要求页面结构不变）；一份都没有或都失败了放这条提示，还在处理放一行小转圈 +「文档还在处理，好了就能提问」，每 2 秒看一次，好了提问框自己出来。还在上手阶段（一份文档都没有）用的仍是三步引导。知识库标签的头部只有标题和扫码，不放知识库切换。学习页不放「可以问问」（作者要求去掉）。
- **拍照上传**（`app/photos.tsx`，盖满整屏、不能下拉关掉）：入口是上传方块下面一行白卡（`ui/empty.tsx` 的 `PhotoEntry`：薄荷绿淡底圆里一个相机 + 「拍照上传」+ 一行「课本、讲义、手写笔记」+ 小箭头），知识库标签和空知识库的上传方块下面都有。页面：还没有页时是一句说明 + 黑色「扫描页面」+ 白色「从相册选」（没有扫描模块时只有「从相册选」，是黑色，下面一行灰字说明）；有页以后是「名字」输入框 → 每页一张白卡（左边缩略图，右边「第 n 页」+ 正在认字的转圈 / 认出来的字的前两行 / 红字失败原因加「重试」「删掉这页」），点一页展开成大图 + 可以改的文字框 + 往前挪 / 往后挪 / 删掉 → 「再扫几页」「从相册选」两个白胶囊 → 整宽黑色「放进知识库（n 页）」（还有页在认字时不能点）。页面最下面一行灰色小字说明照片会发给 Google Gemini。关掉时如果已经有页，先弹确认（`ConfirmSheet`）。
- **分享进来的上传页**（`app/share.tsx`，从别的 App 分享 / 用其他应用打开）：从底部升起（`transition.sheet`），大标题「放进知识库」→ 文件一张白卡（格式图块 + 名字 + 「PDF · 1.2 MB」）→ 等宽小字「知识库」+ 和标签页同一个知识库切换（一行灰字 + ▾）→ 整宽黑色「上传」+ 灰字「取消」。格式不支持或超过 4 MB 时，白卡下面一行红字说明，不给上传按钮；还没有知识库时主按钮换成「新建知识库」。传完跳到那个知识库。
- **从底部弹出来的东西只有一种**（2026-11-25 统一）：都是 `ui/sheet.tsx` 的底部抽屉（纸色面板、上面两个圆角、顶部小横条、半透明深色背景、不过冲的弹簧、能往下拖关掉）。新建 / 编辑知识库也是（`features/libraries/library-form.tsx`，排版和删除确认一样：淡紫圆底插画 → 居中标题和一句说明 → 白色输入框 → 固定在底部的黑色主按钮和灰字「取消」，上面的内容比屏幕高时滚动；键盘弹起时抽屉往上顶）；以前它们是 iOS 系统的整页卡片式弹层，背景和删除确认对不上。
- **删除和失败**（文档列表，`features/libraries/doc-actions.tsx`）：每一行：文件图块 + 文件名 + 大小（等宽小字）+ 右边**上传和索引的状态胶囊**（`ui/doc-row.tsx` 的 `StatusPill`：排队中 / 处理中 / 已就绪 / 失败，样子和学习状态的胶囊一样，已就绪也显示）。**这里不显示学习状态**（在学 / 熟悉 / 金星）：知识库只关心文件传上去、能用了没有，学得怎么样是学习页的事（2026-11-25 作者要求）。**左滑一行**露出删除（`ui/swipe-row.tsx`）：和卡片同高、同圆角的**很淡的砖红底、没有边框**（`ui.remove` `#c4555d` 的 9%，按下 16%；比报错用的 `danger` 柔和），图标和字是砖红；不用大红色块，也不用白底红框（作者觉得突兀，2026-11-25 选了 S1）；点了弹确认（`ui/confirm-sheet.tsx`：淡紫圆底插画 + 一句话 + 墨黑「删除」+ 灰字「先不删」，确认里也不用红色）。**处理失败的文档不进列表**，在列表上方单独一块蜜桃色提示（为难的 Folio + 一句人话说原因 + 墨黑「再试一次」+ 灰字「删掉它」）。不做批量删除（文档不多，不是高频操作）。
- **问答历史**（`features/ask/history.tsx`）：提问页右上角时钟圆钮（知识库胶囊左边）打开 `Sheet`；按天分组，分隔线写完整日期（`formatDay`：2026年11月23日周一）；收起时每条一张白卡（问题 + 时间 + 回答第一行），点开就地变成提问时的两个气泡（`Mine` + `Say`）+ 出处胶囊 + 复制 / 就这个考考我 / 收起，一次只展开一条；最下面「显示更早的问题」。回答排版和出处胶囊和提问页共用 `features/ask/answer.tsx`。
- **提问页**（`app/(tabs)/ask.tsx`，2026-11-24 精修）：
  - **提问框**（2026-11-29 作者在三个方案里选了 C）：胶囊（两头圆、白底细边框、`shadow.composer` 浮起来）里只有输入和一个**不画圆的麦克风图标**（`MicButton look="plain"`：换中英文改成长按，听中文时右上角一个小「中」，英文什么都不加）；**发送是胶囊右边独立的圆钮**，和胶囊**一样高，都是 48**（作者在 40 / 42 / 44 / 48 里先选了 40：不等高看着怪；真机上用着觉得矮，同一天改成 48，也正好够 44 的点击高度）：空着时浅灰（`ui.track`），有字变紫（`ui.brand`），出字时是紫底白方块的停止。输入框本身上下不留内边距，胶囊高度由 `COMPOSER` 定，不会被撑高。以前是胶囊里塞「EN」+ 白边麦克风圆 + 紫色发送圆，三样挤在一起，作者嫌丑。提问框上面一截 24px 的渐隐（纸色从透明到不透明），回答滚到下面时不会被一刀切断。
  - **还没提问**：Folio 先打个招呼（「Hi Maya! Ask me anything about …」，手机号用户没有名字就不称呼），下面等宽小字「可以这样问」+ 几张整宽白色建议卡（左边轮流黄 / 蓝 / 绿的小图块 + 对话图标，右边小箭头）。**点建议卡只把问题填进输入框**（光标落进去，可以改一改再发），不直接提问。
  - **回答下面**：出处小胶囊（`SourceChips`：淡紫小圆里的编号 + 文件图标 + 不带扩展名的文件名，正文字体），再下面一排小胶囊按钮（`ActionPill`：复制 / 考考我 / 换一个；考考我是淡紫底品牌色，其余白底细框）。问答历史抽屉里同一套（复制 / 考考我 / 收起）。
- **开屏**：和介绍页同一套语言（平涂色块、冲出屏幕边缘的大图形，黄 / 蓝 / 紫），三张每次启动随机挑一张（`features/splash/splash.tsx`）：纸底加底部出血色块 / 整块淡紫加白卡 / 上色下纸加大 Folio。不用渐变柔光和水印。
- **欢迎页**：三页介绍（上传 / 提问 / 练习），只讲功能。左右滑翻页，底部圆点 + 一个按钮（前两页「跳过」，最后一页「开始使用」，不放「继续」），都进**单独的登录页**（`app/login.tsx`：上半淡紫加大 Folio，下面字标、一句话、登录按钮）。上半屏是整块颜色（黄 / 蓝 / 紫）的**出血大图**（`features/welcome/intro-art.tsx`）：东西少、画得大、冲出屏幕边缘；Folio 和网页插画是同一个形象（小眼睛、粉红脸蛋、微笑），不要另画简化版。**这套大图只给介绍页用**，别的地方用网页那套插画（`pnpm gen:art`）。介绍页文案不带句号，标题一行。
- **iPad**（`app.json` 的 `supportsTablet: true`，只竖屏、全屏）：**不做 iPad 专门的布局**，整个 App 在宽屏上是**居中的一栏**，最宽 640（`theme.ts` 的 `column` / `COLUMN_MAX`）。`Screen` 已经套好；自己写滚动容器、固定在顶部 / 底部的条（提问框、练习头部、标签栏里的四个标签）、底部抽屉、整页插画（介绍页、登录页、手机号页按一栏的宽度画）时都要套 `column`。浮在页面上的绝对定位条：外面一层铺满宽度，里面的东西套 `column`。
- **登录页按地区分两种**（`app/login.tsx`，看系统设置里的地区，不看语言）：中国大陆是黑色「手机号登录」+ 一排圆钮（Apple / GitHub / Google）；其他地区是黑色「通过 Apple 登录」（安卓上没有 Apple，Google 当黑色主按钮）+ 白色「通过 Google 登录」+ 最下面一行灰色小字「GitHub · 中国大陆手机号」。Google 一律用彩色的 G（`ui/google-logo.tsx`，Google 品牌规范要求），不用单色图标。
- **用 AI 前的同意页**（`app/ai-consent.tsx`，登录后第一次进 App）：和手机号登录页同一套，顶部淡紫头图（`PhoneArt`）、大标题 + 一句话、一张白卡三行（左边 `tint()` 小方块里一个图标：发出去什么 / 发给谁 / 用来做什么）、品牌色「查看隐私政策」，底部墨黑「同意并继续」+ 灰字「暂不同意」+ 一行浅灰说明。不用弹窗：这是进 App 前的一页，不是打断。
- **关于你**（`app/about-you.tsx`，2026-11-28 作者在三套稿子里定的：一页问完 A + 贴纸卡 R3 + 胶囊 P1）：同意页之后、还没回答就自动打开（也能从偏好页进来改）。大标题 + 一句说明；「你现在是」三张**微微歪着的贴纸卡**（天蓝 / 奶油黄 / 薄荷绿，和上手引导的贴纸同一种），卡上是按身份换装的 Folio（学生学士帽 / 工作领带 / 自学者眼镜和头顶小芽，2026-12-07 选定 C1，插画组件 `RoleFolioArt`），不再写 01 / 02 / 03；选中的深一档、浮起来，Folio 换成「哇」并轻轻歪一下，右上角盖黑色小对勾；选了身份，下面淡入「哪个阶段？」一排小胶囊（`selectable`）；「主要用来」是**用途胶囊**（`features/about-you/parts.tsx` 的 `PurposeChips`）：没选中白底细边 + 彩色圆形图标底（2026-12-07 选定 B1，圆套圆，不在胶囊里放方块），选中整颗变成这一项自己的粉彩色、图标圆底变白、轻轻浮起（不用统一的淡紫选中，几个选中后颜色各不相同）；新建 / 编辑知识库的「用来做什么」也用它（单选）。底部墨黑「好了，开始」+ 灰字「跳过，以后再说」。偏好页最上面「关于你」一张白卡：小贴纸（不写字，英文写不下）+ 身份 · 细分 + 主要用来，右箭头。网页 / 桌面是同一套内容的对话框（`apps/web/src/components/about-you/`）。
- **「我的」最下面**：设置卡下面一张白卡放「发送反馈」（写邮件到 `hello@askfolio.net`，信里预先带好 App 版本和系统；没有邮件账号时弹窗显示邮箱地址）和「隐私政策 / 用户协议 / 帮助与支持」（网页上的公开页面，用 App 里的浏览器打开）；再下面灰字「退出登录」，它下面一行 `ui.remove` 颜色的小字「注销账号」（App Store 要求能在 App 里注销），点了用 `ConfirmSheet` 确认，确认按钮照样是墨黑，不用红色。
- **标签栏**：白底 + 一条细线，图标（自己画的一套，`ui/tab-icons.tsx`）下面一行 11px 小字；当前这一个墨色 + 一处品牌紫，其余浅灰。
- **按钮**：主按钮还是墨黑胶囊，每块最多一个。按钮文字只显示一行，太长缩成省略号，不能折行撑出胶囊；并排按钮的文案要短（拍照页和「再扫几页」并排时用「From photos / 从相册选」，不用完整的「Choose from photos」）。
- **插画**：用网页组件原样，不重画。`apps/mobile/scripts/gen-art.mjs` 把网页插画渲染成数据（`src/art/web-art.json`），`src/art/art.tsx` 照着画；网页插画改了跑 `pnpm gen:art`。要新的插画，先在 `scripts/art-entry.tsx` 里登记。
- **空状态的淡紫大方块三个标签页一样高（300）、内容一样位置**：插画放在固定 140 高的一格里、底边对齐，字居中；提问页空状态标题下面不再放一行小字（和学习、知识库页头部一样高）。
- **上手引导**（`ui/empty.tsx` 的 `EmptyState` / `Steps`，规则在 `features/onboarding.ts`）：**只在还没有任何文档时出现**。淡紫大方块（插画 + 标题 + 说明）+ 三步进度（三张微微歪着的贴纸卡，固定奶油黄 / 天蓝 / 薄荷绿（第三张以前是淡紫，和上面的淡紫大方块重复），当前这一步深一档、浮起来（黄色那张的「深」就是奶油黄，浅的再淡一些，不用插画黄），卡上是网页的小插画；做完的角上一个开心的 Folio 小章，没到的写等宽序号；不用对勾、不用深紫和绿色）+ 整宽黑色按钮。有了文档以后任何页面都不再出引导：空知识库只放奶油黄上传方块（`UploadTile`），提问页选中空知识库只给一行提示。新建知识库不上传，建好跳到知识库标签。后端开了公共知识库时，黑色「新建知识库」下面放一张淡天蓝「浏览公共知识库」卡（2026-12-07 选定 A1，和切换抽屉共用 `BrowseCard`）；已建好但还没有文档的知识库，上传 / 拍照 / 网页入口下面也放这张卡。
- **动效只用 `ui/motion.tsx` 一套**（2026-11-25 定，页面里不写时长和曲线）：时长 `motion.fast 160 / base 260 / slow 420`，进场曲线 `motion.ease`（先快后慢），退场 `motion.exit`，弹起来的东西用 `motion.spring`（稍微过冲，不晃荡）。页面转场给 `Stack.Screen` 用 `transition` 的五种：往里走一层 `push`（iOS 原生推入，安卓 `ios_from_right`）、换场景 `fade`（介绍 / 登录 / 同意 / 标签页，登录状态一变整组换掉时也是淡入淡出）、`overlay`（新建 / 编辑知识库：页面本身透明，里面就是一个底部抽屉，和删除确认、问答历史同一种）、`cover`（做题、扫码）、`rise`（手机号登录）。**手感照 iOS 原生**（2026-11-25 作者在真机上看过两版后定的：「风格不像 iOS 原生」）：切底部标签**不做动画**，点了立刻换（系统 App 都这样）；页面进出只用系统自带的转场（推入、从底部升起），页面内容不再自己上浮（会和系统动作叠在一起）；内容出现、更换只**淡入淡出**（约 0.2 秒），不往上浮、列表不错开；列表增删时其他项用系统默认的 ease-in-out 平滑挪位（0.3 秒）；底部抽屉用**不过冲**的弹簧升起（临界阻尼，和系统一样），按住顶部那一截可以**往下拖着关掉**（拖过三分之一或往下甩就收起，不够就弹回）。**规则：页面上出现新内容、内容变了，都要有过渡，不能「啪」一下冒出来**，一律用 `ui/motion.tsx` 的几个零件（Reanimated 的布局动画）：`Appear` 一块内容第一次出现；`Swap` 同一块地方换成别的（切知识库、这一题 → 下一题、加载中 → 列表、闪卡翻面）；`Reveal` 有时有、有时没有的一块（出错提示、加载完才有的建议、展开的详情、答完才出现的按钮）；`Item` 列表里的一项（进来淡入、删掉淡出、其他项平滑挪位）；`Layout` 一块会变高变矮的区域。新写页面时逐个检查：哪些东西会出现 / 消失 / 换掉 / 增删，各套上对应的零件。开屏盖在页面上面，页面先在下面准备好，开屏再淡出 + 轻轻放大（`Fader`），不是一帧之内换掉。底部抽屉 `Sheet`：暗色背景淡入、抽屉用弹簧升上来，关的时候滑下去再卸掉（`usePresence`）。系统打开「减弱动态效果」时都直接出现。
- **全对通关**（`features/practice/celebrate.tsx`）：**竖版动图铺满整屏**（不是卡片）。动图从屏幕中间一个小圆冲出来、越撑越大直到铺满，同时彩纸从中间喷出去再往下落 → 上方天空里浮出「10 / 10 · 节名」「全对通关！」和这一段配的一句话 → 底部整宽胶囊「看看这一轮的收获」，点了整层淡出露出收获页。竖版动图（`assets/celebrate/*.gif`，和手机屏幕一样的比例）上面留一段只有天空的地方放字、下面一段地面放按钮，装饰放两边，不压字；和网页的横版是同一套场景（`scripts/celebrate/` 的 `renderPortrait`）。动图是固定的浅色场景，字和按钮用浅色模式的颜色（`OnTile`）；迪斯科是夜里，字和按钮用白色。RN 的 `Image` 直接放 GIF，不装 expo-image。
- **标签页头部**（学习 / 提问 / 知识库标签 / 我的）：一律用 `ui/tab-header.tsx`，规则是**左边「我在哪」、右边「我能做什么」**（2026-11-25 定）。左边：大标题 + 下面一行当前知识库（`ui/library-picker.tsx`，方案 T4：很淡的灰底胶囊、不加边框、高 28，白色小圆里一个淡色 Folio 当知识库的「头像」（颜色和知识库卡片同一套轮换 `ART_COLORS`）+ 墨色名字 + 小 ▾，点了弹出切换抽屉，抽屉最下面一个黑色大按钮「+ 新建知识库」；「我的」不放，没有知识库时放一行灰色小字）。右边：一排**只有图标**的按钮（`ui/header-button.tsx`，不垫白底圆），最右边固定是扫码（每页都有，进 `/scan`），提问页在它左边多一个问答历史。图标和底部标签栏同一套画法（`tab-icons.tsx` 的 `HeaderIcon`：扫码 = 四个角 + 一道紫色扫描线，历史 = 往回转的时钟、分针紫色）。学习页是首页，标题直接是「晚上好，名字」。右上角不放知识库胶囊（以前胶囊 + 历史 + 扫码会挤在一起）。四页都是纸色底；不要在单个页面里另写头部或另写知识库切换。
- **卡片里的分隔线用 `ui/divider.tsx`**：线的左右两头都和内容对齐（inset = 这一行的左右内边距），不从文字处才开始（左边缺一块），也不贯穿到卡片边。
- **共用零件，不要在页面里另写**（2026-11-22 / 11-23 清理时定的）：一整页的外壳用 `ui/screen.tsx` 的 `Screen`（纸色底、可滚动、安全区、左右 20）；文字字号用 `ui/text.tsx` 的几档（display 30 / section 18 / heading 16 / body / small / eyebrow），不在页面里另写字号；「选中」用 `blocks.tsx` 的 `selectable(on)`；方块里的大数字用 `TileStat`（说明在上）或 `TileFigure`（说明在下）；文档列表的一行用 `ui/doc-row.tsx`；三个标签页取当前知识库用 `features/libraries/use-current.ts`；返回 / 关闭的圆形按钮用 `ui/round-button.tsx`；设置项（标题 + 一句说明 + 控件，几项之间细线隔开的白卡片）用 `ui/setting-card.tsx` 的 `SettingCard` / `SettingItem`，选项用撑满的 `ui/segmented.tsx`（`fill`），「模型和用量」和「偏好」两页都是它；投影只用 `theme.ts` 的 `shadow` 几档（hairline / button / badge / composer / lifted / float），不写死；出错文案用 `api/error-text.ts` 的 `errorText()`；知识库和文件用 `features/libraries/store.ts`，学习总览用 `features/learn/store.ts` 的 `useLearnLibrary`（两份分开：知识库模块不引用学习模块，`features/libraries/boundaries.test.ts` 守着；不在页面里自己取）；页面自己取的一份数据（报告、个人资料、模型设置、文档）用 `api/use-load.ts` 的 `useLoad`，几个页面共用、按知识库存的用 `api/keyed-store.ts`；数据还没到时用 `ui/load-state.tsx` 的 `LoadState`（转圈 / 没取到 +「再试一次」），不写 `.catch(() => null)` 让页面空着；Folio 只用网页插画生成的那份（拼进大图用 `ArtGroup`，不另画）。
- **当前知识库**：学习、提问、知识库标签共用一个（`features/libraries/current.ts`），切换只在胶囊里做；只有知识库标签的列表带「新建知识库」。
- **Folio 的对话气泡**：`Say` 的 `on` 说明它放在什么底色上：纸色页面用白气泡（默认），白色页面（做题）用浅灰气泡。
- **手机号登录**：顶部一截淡紫色块（和登录页同一套），号码是白色大胶囊（+86 | 号码 | 右边小黑胶囊「获取验证码」），验证码是 6 个格子（下面压着一个看不见的输入框）。
- **模型和用量**：免费回答是奶油黄大方块（大数字 / 进度条 / 模型名胶囊），本月用量两块并排（淡紫 = 免费，天蓝 = 你的 key）；服务商是一排**胶囊**（小色块字母 + 名字，选中淡紫底 + 勾），不用大方块（太重）。最下面「模型参数」一张白卡：temperature 是**一排撑满的分段按钮**（`ui/segmented.tsx` 的 `fill`：默认 · 0 · 0.3 · 0.5 · 0.7 · 1，点一下就选；2026-11-26 以前是只能停在几个位置的滑块，不好拖、横着拖还会触发 iOS 右滑返回，作者要求换掉）；回答的最大长度也是同一种（默认 · 1K · 2K · 4K · 8K · 16K），回答长度上限是等宽的六格（默认 · 1K … 16K）。
- **提问页的回答**：匀速打字（`features/ask/use-typewriter.ts`，速度规则和网页共用 `@askfolio/core/playback`；系统开了减弱动态效果也照样打字）；还没出字时「正在想」+ 三个依次亮起的小点（`ui/typing-dots.tsx`，只变亮暗不位移）；回答变长时页面跟着往下滚，用户往上翻了就不跟，翻回底部附近再跟；复制 / 考考我这排按钮等字打完才出来。出处角标是文字右上角的淡紫小圆块（`blocks.tsx` 的 `CiteMark`，嵌在文字里的小块，不是带底色的文字：后者底色会撑满行高、换行时被拆开）。列表的缩进层级保留（每 2 个空格一层，子项缩进一档、空心圆点）。行内 `代码`（回答、文档预览共用 `ui/inline-code.tsx`）：不超过 24 个字的做成嵌在文字里的灰底小块（高 20、`radius.xs`，灰底只有字那么高）；更长的不加底色，只换等宽字 + 稍淡的墨色。两种都只设字号、不设行高，行高跟着正文走（以前用字号档位自带的行高，整行代码那一行会变矮；文字的灰底又会撑满行高）。
- **从出处看原文**（2026-11-27 改）：从回答 / 讲解的出处点进文档详情 `app/document/[id].tsx`（带 from / to / n），引用的那几段**完整地**框进淡紫卡片（句子不被拆开），上面一行「① 回答引用了这一段」，真正被引用的字再深一档；打开时滚到卡片；底部浮一条黑色胶囊「出处在某某这一节 ↑」（`features/source/cited-indexed.tsx`）。
  - **Markdown / Word / 纯文本**：默认停在「预览」，卡片框在排版好的正文里（标题不显示 #；预览显示的本来就是排好版的规范文本，所以能找回位置）。
  - **PDF / 拍照上传**：预览是原件，找不回位置，默认停在「索引文本」（原样等宽显示，记号都在）；PDF 在上方多一行「高亮的段落在第 N 页 · 在 PDF 里查看」，点了切到预览并试着翻到那页（`#page=N`，iOS 的 WebView 不一定认）。
  - 「索引文本」标签里两种文档都框出来。不要把 PDF / 拍照的预览换成规范文本（作者以前指出过不对）。
  - 网页（`apps/web` 的文档抽屉，`viewers/cited-preview.tsx`）同一套：Markdown / 纯文本默认打开 Preview 并框出卡片；Word 的 Preview 是模仿原文件的排版（docx-preview），找不回位置，和 PDF 一样默认打开 Indexed。切分规则两端共用 `@askfolio/core/source-blocks`。

## 13. 试过又放弃的方案（不要再往这些方向改）

每条：试过什么 → 为什么放弃。

**工作区布局**
- 侧栏固定高度 + 吸顶 → 长回答时侧栏下面空一大块，列表被截断。
- 在标题带里再加一小段竖线区分两个标题 → 不好看。
- 文档数放在侧栏标题旁 → 挪进了页面头部的概况。
- 侧栏底部放汇总行 → 挪进了数量的悬停提示。

**左右两栏工作区**（文档侧栏 + 问答，侧栏可收起、⌘B）→ 换成三个标签：学习链路加了 Learn，一个知识库是「上传 → 提问 → 学习」一条链；侧栏只装得下两样。
- 步骤式标签（01/02/03 编号 + 每项下面一行状态小字 + › 箭头）→ 太花，和设置页不统一，换回普通标签。
- 标签栏放进卡片当头部、后面垫光晕（aura-band，问答 Thinking 时流动）→ 不要渐变头部，标签放在卡片外面，卡片纯白。

**侧栏收起**
- 收起按钮 « 在侧栏标题里、展开按钮在 Ask 标题栏右边 → 开关一会儿在左一会儿在右，很怪。
- 收起成一条 `w-12` 窄栏（展开按钮 + 文档数 / 数字徽标 / 文档插画 / 灰色线条图标 / 紫色上传圆）→ 怎么摆都不好看。
- 用 `grid-template-columns` 做收起 / 展开过渡 → 实测展开时几乎没有动画。

**标题带光晕**（后来整个去掉了，卡片纯白）
- 直接用 `aura` → 长条上只露出中间的紫。
- 四团颜色挂在顶边往下渐隐 → 每块都上深下浅，像几条竖条，没有层次。
- 一条线性渐变 → 太平。
- Thinking 时叠一条彩色光带从左往右扫 → 颜色太深、太花。
- Thinking 时整层一起左右平移 → 颜色之间位置不变，像整块在晃。

**上传按钮**（文档列表搜索框右边的圆形图标按钮）
- 实心黑圆 → 整页最重的一块，压过了提问，和白底细边的搜索框也不像一组。
- 淡紫底紫图标（10% / 18%）、丁香紫实心、柔和渐变底 + 深色图标 → 都换掉了，定为品牌紫实心。

**文档行**
- 紧凑行每个文档只占一行、只给不正常的状态写字 → 太素，看不出每个文档的状态，换回状态胶囊。

**提示气泡**
- 用 focus-within 控制显示 → 鼠标点完焦点留在按钮上，鼠标移开了气泡还挂着。

**其他**
- 知识库卡片底色：柔光、两色光晕、顶部色带（彩色 / 灰色）、整卡淡染、点阵、横格纸纹 → 都不如插画水印。
- 空网格里放「新建」卡 → 首屏已有主按钮，重复同一个入口。
- 回答打字「欠得越多吐得越快」→ 原样复现了网络的忽快忽慢：没字时卡住，一大段到了猛吐。
- 在 `className` 里写 `px-2.5` 覆盖按钮内边距（History 按钮）→ 一直没生效，实测才发现；改为加一档尺寸。
