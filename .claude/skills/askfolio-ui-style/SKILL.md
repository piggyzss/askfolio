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

定义在 `apps/web/src/app/globals.css`：`@theme` 里是浅色值，`.dark { … }` 里覆盖同名变量。
**组件里只能用这些 token**，禁止 Tailwind 默认色板（`zinc-*`、`gray-*` 等）和写死的十六进制颜色。

| Token | 浅色 | 深色 | 用途 |
|---|---|---|---|
| `canvas` | `#F5F4F1` | `#131218` | 页面底色 |
| `surface` | `#FFFFFF` | `#1C1B22` | 卡片、输入框、列表 |
| `ink` | `#16151A` | `#F3F2F7` | 标题、强调短语 |
| `graphite` | `#6E6C75` | `#9C99A8` | 正文、说明、元信息 |
| `line` / `line-strong` | `#E9E7E2` / `#DAD7D0` | `#2A2931` / `#393742` | 边框、分隔线 / 输入框、次按钮边框 |
| `bubble` | `#F5F4F1` | `#26252D` | 回答气泡：浅色比面板深一点，深色比面板亮一点（深色不能用 canvas，比面板暗像一个洞） |
| `brand` | `#6A5AD6` | `#B3A7F7` | 品牌紫：强调词、Eyebrow、链接悬停、焦点、选中态 |
| `primary` | `#16151A` | `#AB9FF2` | 主按钮、发送按钮、引导气泡的填充 |
| `on-fill` | `#FFFFFF` | `#15131C` | **任何实色填充**（primary / brand / danger）上的文字。不写 `text-white` |
| `ok` / `warn` / `danger` | 深绿 / 琥珀 / 红 | 提亮的同色 | 只表达状态 |
| `butter` `lilac` `peach` `sky` | 柔和浅色 | 深而饱和的同色 | **只给** `aura` / `gradient-soft` 两个装饰工具类用 |

- 半透明叠加用 token + 透明度：悬停 `hover:bg-ink/5`（两种模式下都是「稍微变深 / 变亮」）。
- 遮罩层（弹窗背后）用 `backdrop:bg-black/40`，这是唯一允许的 `black`。
- 阴影 token：`shadow-card`（卡片，深色模式为无）、`shadow-composer` / `shadow-composer-focus`（输入框、浮层）。深色模式在 `.dark` 里换成黑色投影。

**装饰工具类**（globals.css）

| 类名 | 是什么 | 用在哪 |
|---|---|---|
| `aura` | 四色径向渐变 + 48px 模糊的一团彩雾 | 首页主视觉预览卡片后面。**不放在文字正下方**，每页最多一处 |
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
- 中文回落到苹方 / 微软雅黑（不加载中文字体文件）。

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
  Create a knowledge base and <span className="text-ink">upload your files</span>. ...
</p>
```

---

## 4. 圆角

| 档位 | 用在哪 |
|---|---|
| `rounded-full` | **所有按钮**（Button、IconButton、发送键、引导气泡里的 Next）、胶囊标签、状态胶囊、标签页 |
| `rounded-lg`（8px） | 很小的图标块（size-6）、上传插图里的文件卡片 |
| `rounded-xl`（12px） | 输入框、文件类型图标块（size-10） |
| `rounded-xl`（12px） | 内容容器**里面**的块：紧凑文档行、上传行、面板里的拖放区 |
| `rounded-2xl`（16px） | **卡片和对话**：面板（`panelClasses`）、知识库卡片、首页预览卡片、空状态、提问框（composer）、对话气泡（问题右下角 / 回答左上角 `rounded-md`）、单选卡片、Alert、Toast、引导气泡 |
| `rounded-3xl`（24px） | 只剩浮层：弹窗 `Dialog`、桌面上的抽屉 `Drawer` |

`Tag`（等宽方角小标签）保留 `rounded`，和胶囊区分。

## 5. 布局与间距

- 页面容器：`mx-auto max-w-5xl px-6 md:px-10`；`main` 自带 `pt-6 pb-14 md:pt-12 md:pb-24` 和 `overflow-x-clip`（装饰故意伸出页面边缘时不出横向滚动条；用 clip 不用 hidden，hidden 会让 sticky 失效）。顶栏高 `h-14 md:h-16`。
- **手机上纵向尽量紧凑**：上下留白都比桌面小一档（只在手机上改，`md:` 保持桌面不变），目标是第一屏放下首页的文案 + 预览卡片（390×844 实测卡片底边在 738px）。首页手机端：标题 `text-[clamp(1.75rem,7.4vw,2.25rem)]`（「Turn your documents」一行，标题两行，又不顶到右边缘），Lead `text-[15px] leading-[1.7] max-w-[19.5rem] text-balance`（比标题窄、字小一号，和标题拉开层次；各行一样长，不留孤零零的尾词），间距有节奏：标题→段落 `mt-4`（一组），段落→按钮 `mt-7`（下一步动作），卡片 `p-5`、高度跟着内容走（不预留最高那组的高度：换下一组时卡片是淡出的，高度变化只挪动第一屏之外的内容），Folio 小人缩小。
- 顶栏和页脚：**通栏** `border-b` / `border-t border-line`，内容放在容器里。顶栏 `sticky top-0 z-40`，往下滚时固定；右侧是主题切换 + 设置入口（`/settings`，登录后才显示）。知识库的「编辑」入口用 `EditIcon`，`SettingsIcon` 只给用户设置。
- 页脚（`layout.tsx` 的 `SiteFooter`）：上面三栏 —— 字标 + 一句介绍 · Contact（邮箱 `mailto:` 链接）· Built with（技术栈），桌面上 `md:flex md:justify-between` 横排，栏间空隙自动相等（不用 12 栏栅格，否则左宽右挤）；栏标题用等宽小写大写字 `font-mono text-xs uppercase text-graphite/80`。下面一条 `border-t border-line` + 版权和一句 Meta。**只放真实存在的东西**，不放没有对应页面的假链接。字标用 `Wordmark`，顶栏和页脚共用：`askfolio.` 里 a / f / 最后一个 o 三个字母分别是 `text-mark-lilac` / `text-mark-butter` / `text-mark-sky`，句点是 `text-brand`。`mark-*` 只给字标用（浅色模式是深一档的同色，深色模式是粉彩）。
- 首页主视觉：**左右两栏**（`md:grid-cols-12`，`items-center`），每栏一个明确的任务：
  - 左栏 `md:col-span-7` = 文案 + 操作：Eyebrow → Display 标题（两行）→ Lead 说明（`max-w-md`，紧跟标题下方，**`font-light`**）→ 创建框（`max-w-md`），左边缘对齐。创建框下面不加说明小字。
  - 右栏 `md:col-span-5` = 产品预览卡片（一问一答 + 引用角标 + 来源文档），`hidden md:block`，手机上只显示左栏。
    **卡片和左栏上下对齐**：上边缘对齐大标题字形顶部（`md:pt-11`），下边缘对齐创建框底部（`md:items-stretch` + 卡片 `h-full`）。
  - 创建框和知识库页的提问框同一套样式：输入框和按钮装在一个 `rounded-xl` 外框里（`p-1`，输入框和按钮都是 `h-9`），`shadow-composer`，聚焦时 `shadow-composer-focus`。
- 首页「How it works」（`features/home/how-it-works.tsx`，只给没登录或还没有知识库的人看）：**不用卡片**。三栏，每栏：插画（`w-44`，`h-36` 区域）→ 编号小圆点（`size-8`，白底 + 淡紫细圈，等宽字体 01/02/03）→ 标题 → 一句说明，全部居中；三个编号之间一条淡紫虚线（`border-dashed border-brand/25`，只在三栏并排时显示）。后面垫一层往四周渐隐的页面底色，文字不直接压在背景纹理上。悬停某一步：插画上浮 6px，编号变实心品牌紫白字，标题变品牌色；第一步的纸往上升，第二步的放大镜轻轻往上一抬
- 区块之间**只用留白分隔，不用分隔线**。唯一的例外：首页主视觉和「Your knowledge bases」之间一条 `border-t border-line`（容器宽，`pt-12 md:pt-14`）—— 上面是介绍，下面是你自己的工作区：

| 关系 | 间距 |
|---|---|
| 首页主视觉 → 下一区块 | `mt-16 md:mt-24` |
| 详情页区块之间 | `mt-14` |
| 返回链接 → 页面标题 | `mt-8` |
| 区块标题 → 内容 | `mt-5`（列表）/ `mt-6`（卡片网格） |
| 标题 → 元信息 | `mt-1`（区块）/ `mt-2`（页面） |
| 元信息 → 主操作 | `mt-8` |

- 区块头：左边标题（下面一行 Meta），右边该区块的操作（如 Upload），和左边整块**垂直居中**（说明在手机上折成两行时按钮也不会沉到底部）。
- 卡片网格：`grid gap-4 sm:grid-cols-2 lg:grid-cols-3`。

---

## 6. 卡片与列表

- 卡片：`Card` 原语（`panelClasses` + `p-5 md:p-6`），静态白色容器。
- 可点击卡片（目前只有知识库卡片，外壳写在 `features/knowledge-base/card.tsx`）悬停：边框变成半透明品牌紫、底色铺一层很淡的紫（`hover:border-brand/50 hover:bg-brand-wash`），**不上浮、不加阴影**，和上传行同一种反馈。
- 知识库卡片（`src/features/knowledge-base/card.tsx`）：真实知识库和示例想法共用 `KnowledgeBaseCard`：传 `title`、`badges`、`description`、`footer`（底部左边）、`meta`（底部右边的日期）、`docs`（文档数），再传 `href` 或 `onClick`；外壳样式在组件内部。尽量矮，从上到下：
  - 顶部：左边 `size-14 rounded-2xl` 的浅色图块（底色 = 文件夹的颜色）+ `FolderArt`（文件夹插着几张纸，张数 = 文档数，最多 3；0 张时是探头的 Folio）；图块右侧名称 `text-lg font-medium` + 描述最多两行（没有描述时名称和图块垂直居中）
  - 图块下面一排小标签 `badges`（可见性 / Idea；以后的 tags 也放这里）
  - 底部：一条横贯整张卡片的分隔线（上半段 `-mx-5 -mt-5` 撑满卡片宽度，用它的 `border-b`）分开，左边 footer（文档数：数字 `text-xl font-medium text-ink/70` + 灰色小字 documents；示例想法是示例文件名 `Tag`），右边日期 `font-mono text-xs`；底部永远贴着卡片底边，同一行卡片对齐
  - **插画水印**：同一张 `FolderArt` 放大（`w-40`）、调淡（`opacity-[0.16]`，深色模式 `0.08`）、倾斜 -16°（更有趣），放在上半段的右下角，下半截被分隔线截断（上半段 `overflow-hidden`）—— 像盒子藏在分隔线后面；不压日期；悬停时水印里的纸也往上抽
  - **卡片底色只用白色，颜色只来自插画**：试过柔光、两色光晕、顶部色带（彩色 / 灰色）、整卡淡染、点阵、横格纸纹，都不如水印
  - 配色（`card.tsx` 的 `paletteOf`）：**有文档固定紫色**；**空的知识库两种颜色搭配**（文件夹 + 探头的 Folio），按名字哈希从六组里挑：紫黄、紫粉、紫蓝、粉蓝、粉绿、蓝绿；同一个知识库永远同一组，不用随机数（服务端和浏览器要渲染得一样）
  - 卡片本身轻微透明：`bg-surface-soft`（surface 80%，不加模糊），首页背景纹理隐约透出来；悬停 `bg-brand-wash-soft`（同样 80%）。这是全站唯一的半透明卡片
  - 悬停：边框半透明品牌紫，纸往上抽出，日期左移、品牌色箭头从右侧滑入
- 悬停底色一律用 `bg-brand-wash` / `bg-brand-wash-strong`（不透明），不写 `bg-brand/[0.04]` —— 半透明会让背景纹理从卡片里透出来。
- 列表：`divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface`，行内边距 `px-5 py-4`。
- 文件类型徽章：`size-9 rounded-xl border border-line bg-canvas font-mono text-xs text-graphite uppercase` —— 中性色，颜色留给状态胶囊。
- 句子里的文字链接 / 文字按钮（Retry、Open Settings、Get a key）：用 `textLinkClasses`（`button.tsx`），不手写下划线那串类名。
- 空状态：用 `EmptyState` 原语（白底虚线框，虚线只用在空状态和上传行）：`icon`（品牌色圆底）+ `title` + 一句说明，可选 `action`；区块头的数量为 0 时不显示。
- **卡片网格为空时不放一个大空框**，而是在网格的位置直接放卡片（首页「Your knowledge bases」的 `StarterGrid`）：三张「示例想法」卡（点开新建弹窗并预填名称、描述）。不再放「新建」卡 —— 首屏已有主按钮，空状态只提供不同的东西（现成的想法），不重复同一个入口；示例卡和知识库卡片是**同一个组件**（`KnowledgeBaseCard`）：右上角是 `Badge`（星形 + Idea）而不是可见性，左下角是示例文件名而不是文档数，不加图标块；尺寸和 `KnowledgeBaseCard` 一致，有内容之后网格不会跳。

---

## 7. 控件

| 控件 | 用法 |
|---|---|
| 主按钮 | `<Button>` —— `primary` 实色胶囊（浅色墨黑 / 深色淡紫）+ `text-on-fill`，`font-medium` |
| 次按钮 | `<Button variant="secondary">` —— 白底 + `border-line-strong`，悬停 `bg-canvas` |
| 尺寸 | `size="md"`（h-10，和输入框配对）/ `size="sm"`（h-8，区块头里的行内操作）/ `size="lg"`（h-11，只给登录页的第三方登录按钮） |
| 输入框 | `<Input>` 或 `INPUT` 常量 —— 白底、`border-line-strong`，聚焦时品牌色边框 + 浅色光晕 |
| 聊天输入框（composer） | 见下方「Composer」 |
| 文字链接（返回） | `text-sm text-graphite hover:text-ink`，前置 3.5 号 chevron，悬停左移 2px |
| 鼠标指针 | 可以点的东西悬停都是小手：`globals.css` 的 base 层统一给 `button`（未禁用）、`[role=button]`、`summary`、`select` 设了 `cursor: pointer`，组件里**不用**再写 `cursor-pointer`；禁用的按钮保持箭头 |

**Composer**（聊天输入框，参考主流 LLM 聊天产品的通用做法）

- 外框：`rounded-2xl border border-line-strong bg-surface shadow-composer`，点外框任意位置聚焦输入区。
- 状态：悬停 `hover:border-graphite/40`；聚焦 `focus-within:border-brand/50 focus-within:shadow-composer-focus`；
  过渡 `transition-[border-color,box-shadow] duration-200`。
  聚焦阴影 = 3px 极浅品牌色光晕 + 向下扩散的柔和投影 + 贴边细投影，让输入框「轻轻浮起」，而不是只套一圈硬的蓝框。
  两个阴影定义在 `globals.css` 的 `--shadow-composer` / `--shadow-composer-focus`，颜色用 `color-mix` 从 ink / brand 混出来。
- 输入区：`<textarea rows={1}>`，无边框、`text-base leading-relaxed`，随内容长高（`useLayoutEffect` 按 `scrollHeight` 设高度），`max-h-52` 后内部滚动。
- 键盘：Enter 发送，Shift+Enter 换行；**`e.nativeEvent.isComposing` 为真时不发送**（中文输入法确认候选词）。
- 底部工具栏：左边 `font-mono text-xs` 的快捷键提示（手机上隐藏），右边 `size-8 rounded-full` 的图标按钮：
  发送 = 品牌色 + 向上箭头，没有内容时 `disabled:bg-line disabled:text-graphite/60`；
  生成中变成停止 = 淡紫底 `bg-brand/12` + 品牌色小方块（不用实心黑，不抢正在出字的回答）。
- 补充说明放在外框下方 `mt-2.5 text-sm text-graphite`，左边缘和外框对齐。

**状态胶囊**（`StatusPill`）：浅底 + 同色细边框 + 前置圆点，进行中的圆点呼吸。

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
- `scenes.tsx`：成品场景，由零件拼成：`UploadArt` `IndexArt` `AskArt`（首页 How it works）、`SignInArt`（登录）、`LostArt`（404）、`OopsArt`（出错）、`EmptyBoxArt`（访客看到的空知识库）、`FolioMark` / `SparkleMark`（单个元素，首页预览卡片四周的点缀）。

规则：
- 颜色只用 `art-*` token（globals.css）：粉彩色（lilac / butter / peach / coral / mint / sky）两种模式**不变**；`art-ink` 只画在粉彩色块上（眼睛、箭头）；纸用 `art-paper` / `art-rule`，跟着主题变。直接画在页面背景上的描线用 `ink`（否则深色模式看不见）。
- 构图：一团很淡的圆形色块（Halo）把元素聚在一起，主体 1–2 个，周围 2–4 个星星 / 圆点。不加描边阴影、不用渐变。
- 一律 `aria-hidden`，宽度由调用方的 `w-*` 决定。新场景先在 `parts.tsx` 里找零件，**不手写一套新画风**。
- 放在哪：页面头部上方（登录、404、出错）、空状态（`EmptyState` 的 `art`）、首页。列表、表单、内容区里不放。

## 8.7 主题切换

- 主题 = `<html>` 上有没有 `.dark`；用户的选择存在 localStorage（`askfolio.theme`）。
- `src/lib/theme.ts` 的 `THEME_SCRIPT` 以内联脚本放在 `<head>`，绘制前执行：选过用选过的，没选过跟系统。`<html>` 带 `suppressHydrationWarning`。
- `src/components/layout/theme-toggle.tsx`：顶栏右侧，浅色显示月亮、深色显示太阳；两个图标都渲染，靠 `dark:` 显隐，不存 React 状态。

## 8.6 滚动条

- **竖向**：原生的隐藏（宽度 0，不占位置），由 `components/layout/overlay-scrollbar.tsx` 画一个浮在内容上的细滑块（`w-1.5 rounded-full bg-line-strong`，悬停 `graphite/55`），**滚动时才出现**，停下 1 秒后淡出；鼠标在滑块上时不隐藏，可以拖。
  - 为什么不给原生滚动条写样式：Chrome 里改了样式的原生滚动条一定占位，透明了也会在容器右边空出 12px，搜索框不居中、抽屉顶栏右边缺一块。
  - 一个组件管全站（`layout.tsx` 里挂一次）：document 上捕获阶段监听 scroll，哪个元素在滚就画在它右边缘；元素在 `<dialog>`（弹窗 / 抽屉）里时，滑块渲染进那个 dialog，否则会被浏览器顶层盖住。
  - `html.overlay-scrollbar` 由组件加上，CSS 才隐藏原生的：JS 没加载时还是原生滚动条，不会出现「滚得动却看不出来」。
- **横向**（很宽的代码块、表格）：还是原生的，`globals.css` 里写成细、圆头、没有轨道底色。
- **Firefox** 不认 `::-webkit-scrollbar`，组件不启用，用它自己的细滚动条（`scrollbar-width: thin`）。
- 无头 Chrome 截图默认隐藏滚动条，要检查时用 `--headless=new` 并去掉默认参数 `--hide-scrollbars`。

## 9. 动效

- 只用 CSS（`animate-rise`：`opacity 0 → 1` + `translateY(8px) → 0`，0.5s），每页最多一处进入动画。
- 交互过渡用 `transition`（颜色、边框、2px 位移），不做弹跳和缩放。
- 必须尊重 `prefers-reduced-motion`（globals.css 已全局处理）。
- **唯一的循环动画**：首页预览卡片（`features/home/answer-preview.tsx`）循环演示流式回答 —— 问题出现 → 「正在思考」三个点（`animate-typing`）→ 回答按小段流出（光标跟随、引用角标流到才出现）→ 来源依次出现 → 停留 → 淡出重来。
  首屏和服务端渲染是完整状态，挂载几秒后才开始循环；未流出的文字透明占位，卡片高度不跳；`prefers-reduced-motion` 时不播。别的地方不加循环动画。
- 无头 Chrome 截图默认带 `--force-prefers-reduced-motion`，看到的是这个动画的完整状态；要截中间帧得去掉这个参数。

---

## 10. 禁止清单

- ❌ Tailwind 默认色板、任意十六进制颜色、`text-white` / `bg-white` —— 只能用 token（例外：登录按钮上 Google 的官方标志；遮罩层 `bg-black/40`）
- ❌ 组件里写 `dark:` 变体（主题切换按钮除外）—— 需要两种模式不同的颜色，就加一个 token
- ❌ 插画不用 `components/illustrations` 的零件和 `art-*` 色，另起一种画风
- ❌ 自己写渐变、彩色光斑 —— 只用 `aura` / `gradient-soft`；`aura` 每页最多一处，不压在文字下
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
| `IconButton` | 只有图标的按钮（关闭、删除），必须传 `label`；`tone="danger"` 悬停变红。链接要长成图标按钮时用 `iconButtonClasses()`（顶栏的设置入口） |
| `icons.tsx` | 全站线性图标集中在这里，页面里不手写 SVG 路径（第三方品牌 logo 除外，如登录按钮的 GitHub / Google） |
| `Input` / `Textarea` / `Field` / `FormError` | 输入框、多行输入框；`Field` = 标签（选填项标 `optional`）+ 控件 + 提示 / 错误；`FormError` = 表单整体提交失败的报错（`role="alert"`）；`fieldShellClasses` 是三种输入控件共用的外框（Select 也用它） |
| `Select` | 下拉选择（`components/ui/select.tsx`）：自绘的 listbox，不用原生 `<select>`（系统菜单改不了样式）。受控 `value` / `onChange` + `options`；传 `name` 时带一个隐藏 input，表单里和原生 select 一样提交。键盘 ↑↓ / Home / End / Enter / Esc 齐全 |
| `LinkTabs` / `TabPanel` | 页面级标签页：一排链接，当前项下面 2px 品牌色线（一整条，换标签时滑过去，300ms；点下去就开始滑，不等服务端），整排下面一条 `border-line` 底线；`TabPanel` 包住当前标签的内容，换标签时淡入（`animate-tab-in`，0.25s，上移 4px）。当前标签记在地址里（刷新、分享、后退都停在同一个标签），服务端只渲染那一块；`replace` + `scroll={false}`。和 `Segmented` 的区别：这个是导航（去另一块内容），`Segmented` 是表单控件（选一个值） |
| `Segmented` | 分段选择：白底胶囊里排几个选项，选中的铺 `bg-ink/[0.06]`，选了立刻生效。`size`：`sm`（设置项，手机上内边距收窄，保持一行）/ `xs`（工具栏，如文档抽屉的 Preview / Source）。选项多或每个都要解释时用 `RadioCards` |
| `RadioCards` | 单选卡片：每个选项写清楚「选了会怎样」，用于可见性这类有后果的选择。原生 radio + `has-checked:`，不需要 JS |
| `Dialog` / `DialogActions` | 弹窗：包装原生 `<dialog>`（遮罩、Esc、焦点锁定都是原生的）。受控 `open` / `onClose`；所有弹窗打开、关闭都有过渡（面板略小略低 ↔ 原样、遮罩淡入淡出；CSS `@starting-style` + `transition-discrete`，内容在关闭动画播完前不卸载，每次打开换 key 重新挂载）；打开时聚焦 `data-autofocus` 元素，没有则聚焦面板。头部三种：`art`（插画）—— 新建（`NewFolderArt`）、登录（`SignInArt`）这种「欢迎」弹窗；`icon`（小图标块，`iconTone` 为 `soft` 渐变底 / `danger` 淡红底）—— 设置、删除确认这种办事的弹窗，**不放插画（太重）**，只有一块打开时左右摇一摇再立正（`animate-wiggle`）的圆角图标块 + 两颗小星星；都不传就是普通左对齐弹窗。传了 `art` 或 `icon`：顶部一团柔和光晕，图、标题、说明居中，关闭按钮在面板右上角。`DialogActions stretch`：按钮等宽并排 |
| `Drawer` | 抽屉：从右侧滑出的面板，用来**不离开当前页看详情**（文档）。和 `Dialog` 共用 `use-native-dialog.ts`（原生 `<dialog>`、受控 `open` / `onClose`、遮罩淡入淡出、内容在关闭动画播完前不卸载）。桌面上是浮在右侧的 `rounded-3xl` 面板（四周留 12px，最宽 44rem），手机上铺满全屏不圆角；滑入滑出 `translate` 300ms。头部固定（标题 + 一行 `meta` + 右上角关闭），只有内容区滚动。`Dialog` 是「做一件事」，`Drawer` 是「看」 |
| `ConfirmDialog` | 确认弹窗：**每处只给 `title` 和 `description`**，按钮固定 —— `tone="confirm"` 主按钮色 Confirm，`tone="danger"` 红色 Delete（淡红垃圾桶图标块，两个按钮等宽并排；描述里的对象名用 `ConfirmSubject` 包成小标签），不允许自定义按钮文案和颜色。没有右上角关闭按钮（有「取消」；Esc、点遮罩照样能关）。接收一个 Server Action，处理中状态、错误显示都内置；**默认聚焦「取消」**，误按回车不会执行 |
| `Toast` | 弹出提示：右下角（手机底部居中）浮层，几秒后自动消失，不占版面。用于「需要知道、但不值得在页面上留位置」的结果（上传失败、重复文件）。传 `id` 让同一条提示能再次出现 |
| `PanelHeader` | 面板里面的一行标题栏：标题（旁边可贴小标签 / ⓘ）+ 右侧辅助信息或操作，下面一条细线。和 `SectionHeader` 的区别：那个在面板外面、带说明行、更高；这个用在需要省高度的地方（知识库工作区的两块面板） |
| `InfoTip` | 标题旁边的 ⓘ：悬停或键盘聚焦时弹出一小段说明（白底圆角气泡，`text-xs`，宽 `w-64`，在图标下方：桌面左对齐，手机右对齐 —— 往右会伸出屏幕，隐藏时也会撑出横向滚动）。纯 CSS 显示隐藏；**只放纯文字**，鼠标移开就消失，放链接点不到。目前用在提问框左下角（免费额度、用谁的模型） |
| `Chip` | 可点的小胶囊（按钮）：点一下把值填进别处，如设置页的模型建议、提问的建议问题。传 `selected` 就是可选中的（带 `aria-pressed`，选中时淡品牌色高亮），不传就是普通按钮；`mono`（默认）用等宽字体，普通短句传 `mono={false}`。和 `Badge` / `Tag` 的区别：那两个只展示、不能点 |
| `Badge` / `VisibilityBadge` / `CountBadge` | `Badge`：中性小胶囊（可带图标）。可见性：锁 = Private、地球 = Public。`CountBadge`：区块标题旁的数量，半浅的品牌紫底（品牌色混 22% 进 surface，不透明）+ 品牌色数字（`h-6 min-w-6 text-xs`，`tabular-nums`），看得到但不抢标题；不用实心（太显眼） |
| `Tag` | 等宽方角小标签：文件名、文件格式（`specs.md`、`MD`） |
| `SectionHeader` | 区块标题：`title` + 旁边的 `badges`（数量）+ 下一行 `description`，右边 `actions`。首页列表和知识库页的 Documents 共用，**不手写 h2** |
| `CardGrid` | 卡片网格（1 / 2 / 3 列），子元素是 `<li>` |
| `Tour` / `TourStep` | 分步引导：`Tour` 包住页面（`id`、`total`、`enabled`），`TourStep` 包住要指向的元素，轮到时在下方弹出 `primary` 色小气泡（标题 + 一句说明 + `1 / 3` + Next / Got it + ×）。叉掉或走完记在 localStorage，不再出现。`side`：`bottom`（默认，目标下方）/ `bottom-center` / `top`（目标上方，下面是会变化的内容时用）/ `right`（目标右侧、顶部对齐，手机上回到下方）/ `bottom-end`（目标在右边缘时，气泡往左展开）。同一步可以有两个目标（宽屏一个、窄屏一个，另一个被 CSS 隐藏）。目前只用在「新知识库」，见下方知识库页 |
| `PageHeader` | 页面头部：`eyebrow` → `title`（右侧 `actions`）→ `description` → `meta`；知识库页、文档页、登录页、错误页、404 页共用。首页主视觉不用它。**不手写页面 h1** |
| `Skeleton` / `PageSkeleton` | 加载占位。路由的 `loading.tsx` 只引用这里的组件，不在路由里手写骨架 |
| `focus-ring`（`globals.css` 里的工具类） | 键盘焦点环。所有可交互元素写 `focus-ring`，**不手写** `focus-visible:ring-2 …` 那三个类 |
| `Card` / `panelClasses` | 白色内容面。`Card` = 带内边距的静态卡片；元素不同或不要内边距时（列表 `ul`、带标题栏的内容区）用 `panelClasses`，**不手写** `rounded-xl border border-line bg-surface` |
| `Alert` | 留在版面上的提示框：`danger`（加载失败、登录失败、弹窗里的操作失败）/ `info`（中性说明）；可带 `title` |
| `EmptyState` | 空状态：白底虚线框；可选 `icon`、`title`、`action` |
| `BackLink` | 返回上一级的文字链接（左箭头 + 文字，过长截断） |
| `Eyebrow` | 等宽品牌色小标签 |
| `StatusPill` | 文档状态胶囊 |

出错和找不到：`src/app/error.tsx`（友好提示 + 重试；开发环境才显示错误原文，线上只显示错误编号）和 `src/app/not-found.tsx`。
页面上就地显示的加载失败（比如首页列表）同样：用户只看到一句话，排查信息只在开发环境显示。

组件放哪（目录规则见 `docs/codemap.md`，依赖方向由 ESLint 检查）：
- `src/components/ui/`：基础组件，和业务无关。
- `src/components/layout/`、`src/components/auth/`：跨功能共享的组件（顶栏、页脚、字标、登录弹窗）。
- `src/features/<功能>/`：某个功能自己的组件，如 `knowledge-base/`（`KnowledgeBaseCard`、`KnowledgeBaseForm` —— 新建和设置共用）、`documents/`（`DocumentList`、`UploadForm`）、`ask/`（`AskPanel`）。
- `src/app/` 只放路由文件，不放组件。
- 静态资源（logo、apple-touch-icon、背景纹理）统一放在 `public/assets/`，按 `/assets/…` 引用；不用 `src/app/icon.png` 这类文件约定。logo 是 `public/assets/logo.svg`（Folio 折角纸 + 一颗黄色星星），在 `layout.tsx` 的 `metadata.icons` 里登记。

上传格式和大小的说明文字只从 `src/features/documents/upload-rules.ts` 取（`UPLOAD_RULES`、`UPLOAD_HINT`），不在页面里写死。

**删除入口的约定**：
- 知识库：只在详情页标题旁（`ghost` 按钮），首页卡片上不放，避免在列表里误删。
- 文档：行末 `IconButton`，桌面上悬停整行才出现（`md:opacity-0 md:group-hover:opacity-100`），触屏设备一直显示。

**文档区块**（知识库详情页）：
- **知识库页的工作区布局**（主人，并且已经有文档）。核心是**上传和提问框都在各自面板的最上面**，第一屏一定看得到，不靠计算面板高度：
  - 页面头部用 `PageHeader compact`：不要小标签，标题小一号，描述 + 可见性 + 创建时间并成一行，右侧 Settings / Delete
  - 宽屏（`lg` 以上）左右两栏 `lg:grid-cols-[18rem_minmax(0,1fr)] gap-6`，两块白色面板，标题都在面板里面的一行标题栏（`PanelHeader`）
  - 两块面板宽屏下**高度固定**（`lg:h-[max(32rem,calc(100dvh_-_18rem))]` + `lg:grid-rows-[minmax(0,1fr)]`，后者防止长回答把行撑高）：提问前后、回答长短都不变，内容在各自面板里滚动。回答生成时，用户停在底部就跟着新字往下滚，往上翻了就不打扰
  - 左面板（列表长了在面板里滚动）：标题栏「Documents」（有文档在处理时标题旁是 Indexing）+ 右侧**上传按钮**（`UploadForm variant="button"`：深紫色实心小胶囊 `bg-brand text-on-fill` 的 Upload；悬停或键盘聚焦时按钮下方直接弹出格式说明，往左展开，不另放 ⓘ）。文件拖到整个左栏都能上传（`PanelDrop`：页面上拖着文件时才在面板上盖一层虚线遮罩 "Drop files here"，文件交给标题栏的表单提交；文件落在页面别处被拦下，浏览器不会打开它）→ 紧凑文档列表（行没有边框，悬停才有底色；文件名常规字重、`text-ink/80`）。**整行可点**（文件名链接的 `after:absolute after:inset-0` 铺满整行，Retry / 删除抬到 `relative z-10`），正在抽屉里看的那一行 `bg-brand-wash` 高亮。列表上方一直有吸顶的搜索框（白底、`border-line-strong`、`rounded-full` 两边半圆，悬停和聚焦和提问框一样：`hover:border-graphite/40`，聚焦 `border-brand/50` + `shadow-composer-focus`，按文件名过滤，没有文档时整块是拖放区所以不出现）。每行小字：状态胶囊 + 大小；失败时：Failed 胶囊紧挨着重试图标（`RetryDocumentButton`，`size-6` 图标按钮，提交中图标转圈，只有主人有），不写失败原因，悬停胶囊看→ 面板底部固定一行汇总（`border-t`，`font-mono text-xs`：`3 documents · 5 KB · 4 chunks`，有没就绪的时第一段是 `2 of 3 ready`），文档少时把面板底部收住。窄屏文档抽屉顶上一行：左边汇总、右边同样的 Upload 按钮，下面是同样带搜索框的列表。文档行的小字那一行用 `div`（里面有重试的 `<form>`，放在 `<p>` 里不合法）
  - 右面板（随内容变高，整页滚动）：标题栏「Ask」+ 右侧「History」按钮 → **提问框** → 还没问时：紧跟着三个建议问题 `Chip`，下面是开场白（`AskArt` + "Answers about 知识库名 show up here" + 一句说明）；问了之后：当前这一问一答（`Exchange`）。再问就替换，**主区域只放当前这一问**，不像聊天产品那样一直往下堆
  - Thinking（发出问题、第一个字还没到）："Thinking" 后面是三个 3px 的小点依次跳起，贴着文字基线（`TypingDots`，大小由调用方给，`components/ui/typing-dots.tsx`，首页预览卡片也用它）。面板本身不加渐变和动效
  - 提问框：占位文字 "Ask anything about this knowledge base…"；左下角是快捷键提示（`font-mono text-xs`，手机上隐藏）+ `InfoTip`（额度和模型的说明，`features/ask/quota.ts`）。不放在标题栏（会乱）
  - **History 抽屉**：`Drawer` 里按对话的样子列出以前的问答（和主区域同一个 `Exchange` 组件），按时间倒序：最新的在最上面，打开就停在顶部；更早的在最下面点「Show earlier questions」接在后面。按天分组：每天开头一条日期分隔线（两边 `h-px bg-line`，中间直接写日期 `text-xs font-medium text-graphite`，不加胶囊，写完整日期 `Tue, Nov 10, 2026`，`formatDay`）；每条回答气泡下面是时间（`17:56`），被中途停止的接着写 "· Stopped before the answer finished."。没有「Open」：历史只是看，不放回主区域；以后有了引用，气泡下面放来源 `SourceChip`，点开文档抽屉。只给主人看。每次打开现取最新一页（取的时候显示 Loading…），更早的在最下面点「Show earlier questions」加载
  - 窄屏只有右面板：标题栏里依次是 Ask、History、「N documents」按钮（`DocumentsSheet`，抽屉里是上传行 + 紧凑列表）
  - 一问一答（`features/ask/exchange.tsx`）：问题是右侧的淡紫气泡（`bg-brand-wash-strong`，右下角小圆角）；回答是左侧的浅灰气泡（`bg-bubble`，左上角小圆角，宽度跟内容走）。回答匀速打字（`use-typewriter.ts`：每帧露出几个字，欠得越多吐得越快，减少动态效果时直接显示）；写完后气泡下面是 `CopyButton subtle`（灰色小字 Copy，复制后变对勾），历史里每条时间后面也有，前面是 Folio 小头像，正文 `text-[15px] leading-7`，块之间 `space-y-3`。**回答按 Markdown 渲染**（`components/markdown/markdown.tsx`，回答和文档预览共用，`variant` 分 `answer` / `document`，`react-markdown` + `remark-gfm`，不渲染原始 HTML，模型给的图片不显示）：
    - 标题：比正文大一点（`text-[17px] font-medium`），不用大标题；粗体只换成 `font-medium text-ink`，斜体换成 `text-ink`（不用粗体斜体）
    - 列表 `pl-5`，序号 / 圆点 `graphite/70`；引用块左边一条 `border-line-strong` 竖线，灰字
    - 行内代码：`rounded-md bg-ink/[0.06] font-mono text-[0.85em]`
    - 代码块：白底圆角卡片（`rounded-xl border-line bg-surface`），顶栏左边语言名、右边 `CopyButton subtle`，代码 `font-mono text-[13px]`，不折行，横向滚动；**语法高亮**用 `prism-react-renderer`（`code-highlight.tsx`，`React.lazy` 按需下载，回答里出现代码块才取，没到之前先显示无色代码）。配色是 globals.css `:root` / `.dark` 里的 `--color-code-*`（关键字品牌紫，字符串绿，函数橙，数字黄，类型 / 标签蓝，注释和标点灰），不用库自带主题。这几个变量不能放进 `@theme`：没有工具类用到它们，Tailwind 会把它们删掉。bash / java 从 `prismjs` 补（`prism-setup.ts` 先把 Prism 挂到全局），prisma 是自己写的简单语法。代码块按原文显示，原文里的空行、缺失的缩进都不改（比如笔记软件导出时每行后面多一个空行，也照原样显示）
    - 链接：只有完整网址（http / mailto）是链接；相对链接（`./other.md#x`）打不开，只显示成墨色文字
    - 表格：外面一层 `rounded-xl border` 的横向滚动容器，行之间细线，表头 `bg-surface`
    - 链接：`textLinkClasses`，新标签页打开
    - 流式光标：CSS 伪元素 `.answer-caret`（globals.css）跟在最后一个段落 / 标题 / 列表项后面，不往 Markdown 里插字符。Thinking 也在回答气泡里。气泡下面的 `footer` 一行放说明（出错、被停止、时间、来源），和气泡左对齐
  - 来源文档胶囊（`SourceChip`，`components/ui/source-chip.tsx`）：`rounded-full border-line bg-canvas font-mono text-xs`，前面品牌色序号 + 文件名（`1 embed-eval.md`）。传 `href` 是链接（点开文档抽屉），不传只展示（首页预览卡片）；文档已删除传 `deleted`：变灰、划线、点不开，悬停提示 "This document was deleted"
  - 空知识库也是同一个工作区：左面板标题栏下面直接是整块拖放区（代替上传行和列表），标题栏右侧不放就绪数；右面板的提问框不可用，开场白说明原因。窄屏这时**把文档面板放在问答上面**（上传是第一件事，不藏进按钮），标题栏里也不放「0 documents」
  - 新知识库的分步引导（`Tour`）：拖放区 Choose file 按钮右侧「Start here」→ Documents 标题右侧「Indexing runs in the background」（窄屏上传完之后指向「N documents」按钮，气泡 `bottom-end`）→ 问答面板上方「Then ask away」。左面板 `relative z-10`：sticky 会单独成一层，不抬高的话向右伸出的气泡会被问答面板盖住
  - 访客：只读，上下堆叠的 Documents 区块（`SectionHeader` + 列表，空时 `EmptyState` + `EmptyBoxArt`）
- **紧凑文档行**（`compact`）：`size-9` 图块 + 文件名 + 一行「状态胶囊 + 大小」（和完整列表同一个 `StatusPill`），行本身没有边框和阴影（放在面板里），不放 View 按钮，删除悬停才出现
- 访客看到的是 `Alert` 提示，没有提问区块
- 访客的 Documents 区块头：「Documents」+ 数量 `CountBadge`（索引中时旁边加脉动的品牌色圆点 + Indexing），下面一行「N of M documents ready.」
- 上传入口两种形态（`UploadForm`）：有文档时是深紫色 Upload 小胶囊按钮（`variant="button"`，默认，宽屏在左栏标题栏，窄屏在文档抽屉顶上）；还没有文档时是面板里的整块拖放区（`variant="dropzone"`）：`UploadArt`（`w-32`）→ 标题 + 一句说明 → 格式小标签（`Tag`）+ 大小上限 → `Choose file` 按钮（和标题栏 Upload 同一个深紫色小胶囊 `UPLOAD_PILL`），整块都可点，圆角 `rounded-2xl`（比面板小一档）。两种都能拖入文件；拖到上方时实线品牌色边框 + 标题变成 Release to upload，拖放区插画里的纸升得更高。file input 带空 `title`，避免浏览器弹出原生的「未选择任何文件」提示。格式和上限都取自 `src/features/documents/upload-rules.ts`。
- 列表**不用表格**（表头 + 固定列显得死板）。每个文档一张独立的圆角小卡片（`rounded-2xl border shadow-card`，行间 `space-y-1.5`，不用分隔线），悬停边框淡紫 + `bg-brand-wash`。每行：
  - 左：`size-11 rounded-xl` 的浅色图块（Markdown 淡紫、纯文本天蓝，和知识库卡片同一种图块），里面是 `FileTileArt` 小文件（折角纸片，写着 MD / TXT，用调浅的颜色 `TINT`，一列排在一起不抢眼），平时放正、悬停整行时朝左歪一下（`group-hover:-rotate-6`）；行高紧凑（`py-2.5`）
  - 中：文件名（点开文档抽屉，悬停变品牌色）+ 一行小字「类型 · 大小 · 字符数 · 时间」（不显示切分的块数：那是内部细节），失败时换成错误原因 + Retry；`truncate`，手机上去掉字符数
  - 右：状态胶囊 · `View`（ghost 按钮，手机上隐藏 —— 文件名本身就是链接）· 删除（悬停才出现）
- **文档抽屉**（`View` 和文件名都打开它，不跳页）：地址是知识库页加 `?doc={docId}`，刷新、分享都还停在打开状态；旧地址 `/kb/{id}/documents/{docId}` 只做跳转。抽屉头部：文件名 + 状态 + 元信息；内容区顶部一条吸顶的浅灰条（右边 Copy 按钮；左边：Markdown 文档是 `Preview / Source` 分段切换（白底胶囊，选中项 `bg-ink/[0.06]`），纯文本是 `Content` 字样）。
  Preview（Markdown 默认）用 `Markdown variant="document"`（一级标题 `text-2xl`，二级 `text-xl`，块间 `space-y-4`）；Source 和纯文本是原始文本 `font-mono text-sm leading-6 whitespace-pre-wrap`（正是被切分、检索的内容）（`features/documents/document-content.tsx`）；超过 20 万字符只显示前面部分并说明。
  **不显示切分结果（父块 / 子块）**：那是内部实现，不给用户看。
- 让 `<Link>` 长得像按钮：用 `buttonClasses(variant, size)`，不要复制按钮的类名。要在某个断点隐藏它，**把 `hidden` 放在外层元素上** —— `buttonClasses` 自带 `inline-flex`，同一个元素上写 `hidden` 会打架。
- 区块头的上传按钮：手机上文案是「Upload」，`sm` 以上是「Upload files」。按钮一律不折行（`buttonClasses` 自带 `whitespace-nowrap`）。
- **上传过程不加「上传中」的临时行**：上传通常很快，临时行一闪就被真实的一行替换，状态跳变反而突兀。
  上传中只由按钮自己显示 Uploading…；传完后新文档以 Queued 出现，之后的状态由 `AutoRefresh` 轮询更新。
- **上传结果不在按钮旁边显示文字**（会挤动整个区块）：成功不提示 —— 新文档立刻以 Queued 出现在列表里；重复文件、失败用 `Toast`。
- 手机上，标题旁的 Settings / Delete 只显示图标，避免挤压标题把单词折断。
- 都必须经过 `ConfirmDialog`，文案写清楚删的是什么、连带删什么。

新加原语前先确认现有原语满足不了需求。

## 11.5 设置页

**三个标签**（`LinkTabs`，当前标签记在地址里 `?tab=`，不带就是第一个）：Model & usage（Free answers → Your own model → This month）/ Answers / Parameters。每个标签里：Free answers → Your own model → This month（用量：免费回答 / 自己的 key 两栏，回答数用大号细字 `text-[1.75rem] font-light`，token 用 `font-mono text-xs`，`12.3K` 这种缩写）→ Answers（语言、长度）→ Model parameters（temperature、回答长度上限）。
- 后两组**改了就存**，没有保存按钮（`features/settings/auto-save.ts`）：先改界面，再提交；滑块停下 400ms 才保存。卡片底部一行小字 `Saving…` / `Saved. Applies to your next question.` / 红字错误。
- 每个设置项一行（`SettingRow`）：左边标题 + 一句说明（说明跟着选中的值变，比如长度选 Detailed 就写 "Explains the reasoning and adds examples."），右边控件；手机上上下排。
- temperature：0–1 的原生滑块（`accent-brand`），没设过显示 `Model default`、滑块变淡；设过后右上角有 Reset。用到不收 temperature 的模型（Claude）时，下面一行小字点名是哪个模型。
- 回答长度上限：`Segmented`（Default / 1K / 2K / 4K / 8K / 16K），说明里写出免费回答的上限。

## 12. 完成前自检

1. 截图检查桌面（1280）和手机（375）宽度，没有横向滚动。
   无头 Chrome 截图时 CSS 动画可能停在中途，加 `--force-prefers-reduced-motion` 看最终状态；
   `--window-size` 小于约 500px 时会被浏览器撑宽，手机宽度要用 DevTools 协议的
   `Emulation.setDeviceMetricsOverride`，或者把页面放进 375px 宽的 iframe 里截。
2. `grep -rnE "(zinc|gray|slate|indigo|neutral)-[0-9]|shadow-|rounded-(lg|2xl|3xl)|font-(semibold|bold)|#[0-9a-fA-F]{6}" apps/web/app apps/web/components`
   应该只剩 `globals.css` 的 token 定义、`layout.tsx` 的字标和 `ask-panel.tsx` 的 composer 外框。
3. 只加载了两种字体（`layout.tsx` 里只有两个 `next/font` 调用）。
4. 所有字号都能在第 3 节的表里找到。
5. `pnpm typecheck` 和 `pnpm lint` 都通过（看退出码，不要接 `| tail` —— 管道会吞掉失败）。
