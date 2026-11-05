---
name: askfolio-ui-style
description: Askfolio 前端界面样式规范（近白中性底、品牌蓝、常规字重大标题、1px 实线边框、灰色正文 + 墨色强调）。在 apps/web 里新建或修改任何页面、组件、Tailwind 类名、颜色、字体、间距、动效之前必须先读；用户说「改界面」「调样式」「页面太丑」「加个组件」时也使用。
---

# Askfolio UI Style

Askfolio 是一个**开发者工具风格**的应用：干净、克制、留白充足，靠排版和细边框建立层次。
设计语言参考了现代开发者产品官网的通用做法（近白底、中性灰阶、细线框、常规字重的大标题），
但品牌是我们自己的：**品牌蓝 `#307BD3`、askfolio 字标、我们自己的文案和图标**。不照搬任何其他产品的 logo、插画或文案。

**五条总原则**

1. **中性为底，颜色稀缺。** 页面是近白 + 纯灰阶。品牌蓝只出现在「主操作」和「这里是重点」两种地方；状态色只表达状态。
2. **大字不加粗。** 标题靠字号和紧字距撑起来，用常规字重（400）或中等（500），不用 600+。
3. **灰色正文，墨色强调。** 说明文字是灰色；需要强调的短语直接换成墨色，而不是加粗或换品牌色。
4. **线框代替阴影。** 一切容器用 1px 实线浅灰边框划分，不用阴影、不用渐变。唯一例外是聊天输入框：它是页面上最主要的交互入口，用一层柔和投影让它浮起来。
5. **结构有规矩。** 字号、间距、圆角只能从本文件的固定档位里选，不临时发明。

**文案默认英文。** 按钮、标题、提示、空状态、错误信息、日期格式（`Oct 23, 12:11`）都用英文，
`<html lang="en">`。代码注释仍然用中文。只有用户明确要求时才写中文界面文案。

---

## 1. Token（唯一的颜色来源）

定义在 `apps/web/src/app/globals.css` 的 `@theme` 里。**组件里只能用这些 token**，
禁止使用 Tailwind 默认色板（`zinc-*`、`gray-*`、`neutral-*`、`slate-*` 等）和写死的十六进制颜色。

```css
@theme {
  --color-canvas:      #FAFAFA;  /* 页面底色：近白 */
  --color-surface:     #FFFFFF;  /* 卡片、输入框、列表 */
  --color-ink:         #171717;  /* 标题、强调短语 */
  --color-graphite:    #707070;  /* 正文、说明、元信息 */
  --color-line:        #E5E5E5;  /* 卡片边框、分隔线 */
  --color-line-strong: #D4D4D4;  /* 输入框、次按钮边框；卡片悬停 */
  --color-brand:       #307BD3;  /* 品牌色（不改） */
  --color-brand-deep:  #2563AE;  /* 品牌色悬停 / 主按钮描边 */
  --color-ok:          #1E8E5A;
  --color-warn:        #B7791F;
  --color-danger:      #DB353C;
}
```

| 用途 | 写法 |
|---|---|
| 页面底色 | `bg-canvas` |
| 内容面 | `bg-surface` |
| 标题、强调短语 | `text-ink` |
| 正文、说明、元信息 | `text-graphite` |
| 占位符 | `placeholder:text-graphite/60` |
| 卡片边框、列表分隔 | `border-line`、`divide-line` |
| 输入框 / 次按钮边框、卡片悬停 | `border-line-strong` |

**品牌色只用在这些地方**

| 场景 | 写法 |
|---|---|
| 主按钮 | `Button variant="primary"` —— **每个区块最多一个** |
| 大标题的第二行 / 一个强调词 | `text-brand`（每个标题最多一处） |
| Eyebrow 小标签 | `Eyebrow` 原语 |
| 输入框聚焦 | `focus:border-brand focus:ring-3 focus:ring-brand/15` |
| 焦点环 | `focus-visible:ring-2 focus-visible:ring-brand/40` |
| 卡片悬停时的小图标 / 箭头 | `group-hover:text-brand` |

- 卡片悬停**只加深边框**（`hover:border-line-strong`），不变成品牌色。
- 不要用品牌色铺大面积背景。`danger` 只表示错误和失败。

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

## 4. 圆角（只有三档）

| 档位 | 用在哪 |
|---|---|
| `rounded-md`（6px） | 按钮、输入框、文件类型徽章 |
| `rounded-xl`（12px） | 卡片、列表容器、提问框（composer）、回答框、提示框 |
| `rounded-2xl`（16px） | **只用于**聊天输入框（composer）的外框和首页的产品预览卡片 —— 多行输入区需要更圆润的轮廓，和 LLM 聊天产品的习惯一致 |
| `rounded-full` | 状态胶囊、小圆点、composer 里的圆形图标按钮（发送 / 停止） |

不用 `rounded-lg`、`rounded-3xl` 及以上；`rounded-2xl` 不用于其他地方。

---

## 5. 布局与间距

- 页面容器：`mx-auto max-w-5xl px-6 md:px-10`；`main` 自带 `pt-10 md:pt-12`。
- 顶栏和页脚：**通栏** `border-b` / `border-t border-line`，内容放在容器里。
- 页脚（`layout.tsx` 的 `SiteFooter`）：上面三栏 —— 字标 + 一句介绍（`md:col-span-6`）· Contact（邮箱 `mailto:` 链接）· Built with（技术栈）；栏标题用等宽小写大写字 `font-mono text-xs uppercase text-graphite/80`。下面一条 `border-t border-line` + 版权和一句 Meta。**只放真实存在的东西**，不放没有对应页面的假链接。字标用 `Wordmark`，顶栏和页脚共用。
- 首页主视觉：**左右两栏**（`md:grid-cols-12`，`items-center`），每栏一个明确的任务：
  - 左栏 `md:col-span-7` = 文案 + 操作：Eyebrow → Display 标题（两行）→ Lead 说明（`max-w-md`，紧跟标题下方，**`font-light`**）→ 创建框（`max-w-md`），左边缘对齐。创建框下面不加说明小字。
  - 右栏 `md:col-span-5` = 产品预览卡片（一问一答 + 引用角标 + 来源文档），`hidden md:block`，手机上只显示左栏。
    **卡片和左栏上下对齐**：上边缘对齐大标题字形顶部（`md:pt-11`），下边缘对齐创建框底部（`md:items-stretch` + 卡片 `h-full`）。
  - 创建框和知识库页的提问框同一套样式：输入框和按钮装在一个 `rounded-xl` 外框里（`p-1`，输入框和按钮都是 `h-9`），`shadow-composer`，聚焦时 `shadow-composer-focus`。
- 区块之间**只用留白分隔，不用分隔线**。唯一的例外：首页主视觉和「Your knowledge bases」之间一条 `border-t border-line`（容器宽，`pt-12 md:pt-14`）—— 上面是介绍，下面是你自己的工作区：

| 关系 | 间距 |
|---|---|
| 首页主视觉 → 下一区块 | `mt-20 md:mt-24` |
| 详情页区块之间 | `mt-14` |
| 返回链接 → 页面标题 | `mt-8` |
| 区块标题 → 内容 | `mt-5`（列表）/ `mt-6`（卡片网格） |
| 标题 → 元信息 | `mt-1`（区块）/ `mt-2`（页面） |
| 元信息 → 主操作 | `mt-8` |

- 区块头：左边标题（下面一行 Meta），右边该区块的次要操作（如 Upload）。
- 卡片网格：`grid gap-4 sm:grid-cols-2 lg:grid-cols-3`。

---

## 6. 卡片与列表

- 卡片：`Card` 原语（`rounded-xl border border-line bg-surface p-5 md:p-6`），**不加阴影**。
- 可点击卡片（`Card` 传 `href`，或外层是按钮时用 `cardClasses` + `interactiveCardClasses`）悬停：边框变成半透明品牌蓝、底色铺一层很淡的蓝（`hover:border-brand/50 hover:bg-brand/[0.04]`），**不上浮、不加阴影**，和上传拖放区同一种反馈。
- 知识库卡片（`src/features/knowledge-base/card.tsx`）：**只有一个视觉落点 —— 文档数**，尺寸紧凑（`min-h-36`）。真实知识库和示例想法共用同一个 `KnowledgeBaseCard`：传 `title`、`badge`、`description`、`footer`（左下）、`meta`（右下日期），再传 `href`（渲染成链接）或 `onClick`（渲染成按钮）；外壳样式在组件内部，调用方不拼类名。
  - 顶部：名称（`text-base font-medium`）+ 右上角 `VisibilityBadge`；下面描述最多两行，没有描述就不显示
  - 底部左：文档数 `text-[1.75rem] leading-none font-light` + 一行小字 documents；底部右：日期（`font-mono text-xs`）
  - 悬停：日期左移，品牌色箭头从右侧滑入（箭头绝对定位，隐藏时不占位，静止时日期贴右边缘）
  - 不加图标块、首字母块、分隔线：元素越少，数字越醒目
- 列表：`divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface`，行内边距 `px-5 py-4`。
- 文件类型徽章：`size-9 rounded-md border border-line bg-canvas font-mono text-xs text-graphite uppercase` —— 中性色，颜色留给状态胶囊。
- 行内次要操作（Retry）：墨色文字 + 浅色下划线，`underline decoration-line-strong underline-offset-4 hover:decoration-ink`。
- 空状态：用 `EmptyState` 原语（白底虚线框，虚线只用在空状态和上传拖放区）：`icon`（品牌色圆底）+ `title` + 一句说明，可选 `action`；区块头的数量为 0 时不显示。
- **卡片网格为空时不放一个大空框**，而是在网格的位置直接放卡片（首页「Your knowledge bases」的 `StarterGrid`）：三张「示例想法」卡（点开新建弹窗并预填名称、描述）。不再放「新建」卡 —— 首屏已有主按钮，空状态只提供不同的东西（现成的想法），不重复同一个入口；示例卡和知识库卡片是**同一个组件**（`KnowledgeBaseCard`）：右上角是 `Badge`（星形 + Idea）而不是可见性，左下角是示例文件名而不是文档数，不加图标块；尺寸和 `KnowledgeBaseCard` 一致，有内容之后网格不会跳。

---

## 7. 控件

| 控件 | 用法 |
|---|---|
| 主按钮 | `<Button>` —— 品牌色填充 + `border-brand-deep` 描边，`font-medium` |
| 次按钮 | `<Button variant="secondary">` —— 白底 + `border-line-strong`，悬停 `bg-canvas` |
| 尺寸 | `size="md"`（h-10，和输入框配对）/ `size="sm"`（h-8，区块头里的行内操作） |
| 输入框 | `<Input>` 或 `INPUT` 常量 —— 白底、`border-line-strong`，聚焦时品牌色边框 + 浅色光晕 |
| 聊天输入框（composer） | 见下方「Composer」 |
| 文字链接（返回） | `text-sm text-graphite hover:text-ink`，前置 3.5 号 chevron，悬停左移 2px |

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
  生成中变成停止 = `bg-ink` + 白色小方块。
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

## 8.5 首页背景图

- 文件：`apps/web/public/patterns/wallpaper.svg`，由用户提供的 PNG 壁纸矢量化而来（vtracer：灰度阈值 238、放大 2 倍描边），放大不糊；
  并去掉了原图边缘被切断的图标和碎片，所以可以无缝平铺。
  线条颜色是 `#171717`（= ink）× 11% 不透明度。SVG 当背景图读不到 CSS 变量，这是允许写死色值的例外之一。
- 用法：只在首页，最外层一个 `fixed inset-0 -z-10` 的 `aria-hidden` 层，平铺：
  `bg-[length:400px_auto] md:bg-[length:560px_auto] bg-top`。图标大小只靠这两个宽度调。
- 径向遮罩让主视觉文字区域淡出，背景只在四周露出（参数见 `src/app/page.tsx`）。**线条不能从文字底下穿过**，改首页布局后要在桌面和手机宽度截图确认。
- 顶栏、页脚是实色 `bg-canvas`，背景不会从字标和页脚文字底下穿过。

## 9. 动效

- 只用 CSS（`animate-rise`：`opacity 0 → 1` + `translateY(8px) → 0`，0.5s），每页最多一处进入动画。
- 交互过渡用 `transition`（颜色、边框、2px 位移），不做弹跳和缩放。
- 必须尊重 `prefers-reduced-motion`（globals.css 已全局处理）。

---

## 10. 禁止清单

- ❌ Tailwind 默认色板、任意十六进制颜色 —— 只能用 token（例外：登录按钮上 GitHub / Google 的官方标志按品牌规范用原色；首页背景图，见 8.5）
- ❌ `shadow-*`（例外：提问框、首页预览卡片、`Toast` 浮层，以及可点击卡片悬停时的 `shadow-composer` / `shadow-composer-focus`）、渐变、彩色光斑、玻璃拟态
- ❌ `font-semibold` / `font-bold`（字标除外）、斜体
- ❌ `rounded-lg`、`rounded-3xl` 及以上；`rounded-2xl` 只给 composer
- ❌ 用分隔线划分页面区块（顶栏 / 页脚的通栏边框、首页主视觉下方那一条除外）
- ❌ 一个区块里出现多个主按钮
- ❌ 卡片悬停变品牌色边框
- ❌ emoji 做图标、`dark:` 变体（目前只做浅色）

---

## 11. 组件约定

共用的样式原语放在 `apps/web/src/components/ui/`，页面里**用原语，不手写同样的类名、不重复造轮子**：

| 原语 | 职责 |
|---|---|
| `Button` | 四种外观：`primary`（主操作，每区块最多一个）、`secondary`、`danger`（**只出现在确认弹窗里**）、`ghost`（页面上低调的入口，如 Settings / Delete）；两种尺寸 `sm` / `md` |
| `IconButton` | 只有图标的按钮（关闭、删除），必须传 `label`；`tone="danger"` 悬停变红 |
| `icons.tsx` | 全站线性图标集中在这里，页面里不手写 SVG 路径（第三方品牌 logo 除外，如登录按钮的 GitHub / Google） |
| `Input` / `Textarea` / `Field` | 输入框、多行输入框；`Field` = 标签（选填项标 `optional`）+ 控件 + 提示 / 错误 |
| `RadioCards` | 单选卡片：每个选项写清楚「选了会怎样」，用于可见性这类有后果的选择。原生 radio + `has-checked:`，不需要 JS |
| `Dialog` / `DialogActions` | 弹窗：包装原生 `<dialog>`（遮罩、Esc、焦点锁定都是原生的）。受控 `open` / `onClose`；打开时聚焦 `data-autofocus` 元素，没有则聚焦面板 |
| `ConfirmDialog` | 确认弹窗：**每处只给 `title` 和 `description`**，按钮固定 —— `tone="confirm"` 蓝色 Confirm，`tone="danger"` 红色 Delete，不允许自定义按钮文案和颜色。没有右上角关闭按钮（有「取消」；Esc、点遮罩照样能关）。接收一个 Server Action，处理中状态、错误显示都内置；**默认聚焦「取消」**，误按回车不会执行 |
| `Toast` | 弹出提示：右下角（手机底部居中）浮层，几秒后自动消失，不占版面。用于「需要知道、但不值得在页面上留位置」的结果（上传失败、重复文件）。传 `id` 让同一条提示能再次出现 |
| `Badge` / `VisibilityBadge` | 中性小胶囊；`mono` 变体用于数字（区块标题旁的数量）。可见性：锁 = Private、地球 = Public |
| `Tag` | 等宽方角小标签：文件名、文件格式（`specs.md`、`MD`） |
| `SectionHeader` | 区块标题：`title` + 旁边的 `badges`（数量）+ 下一行 `description`，右边 `actions`。首页列表和知识库页的 Documents 共用，**不手写 h2** |
| `CardGrid` | 卡片网格（1 / 2 / 3 列），子元素是 `<li>` |
| `Tour` / `TourStep` | 分步引导：`Tour` 包住页面（`id`、`total`、`enabled`），`TourStep` 包住要指向的元素，轮到时在下方弹出品牌蓝小气泡（标题 + 一句说明 + `1 / 3` + Next / Got it + ×）。叉掉或走完记在 localStorage，不再出现。`side`：`bottom`（默认，目标下方）/ `bottom-center` / `top`（目标上方，下面是会变化的内容时用）/ `right`（目标右侧、顶部对齐，手机上回到下方）。目前只用在「新知识库」：Choose file 按钮右侧 → Documents 标题上方 → 提问框下方；指向组件内部的元素时，由页面把这一步的内容作为 `guide` 传给组件（如 `UploadForm`） |
| `PageHeader` | 页面头部：`eyebrow` → `title`（右侧 `actions`）→ `description` → `meta`；知识库页、文档页、登录页、错误页、404 页共用。首页主视觉不用它。**不手写页面 h1** |
| `Skeleton` / `PageSkeleton` | 加载占位。路由的 `loading.tsx` 只引用这里的组件，不在路由里手写骨架 |
| `focus-ring`（`globals.css` 里的工具类） | 键盘焦点环。所有可交互元素写 `focus-ring`，**不手写** `focus-visible:ring-2 …` 那三个类 |
| `Card` / `panelClasses` | 白色内容面。`Card` = 带内边距的卡片，传 `href` 时渲染为可点击的 `Link`；元素不同或不要内边距时（列表 `ul`、带标题栏的内容区）用 `panelClasses`，**不手写** `rounded-xl border border-line bg-surface` |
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

上传格式和大小的说明文字只从 `src/features/documents/upload-rules.ts` 取（`UPLOAD_RULES`、`UPLOAD_HINT`），不在页面里写死。

**删除入口的约定**：
- 知识库：只在详情页标题旁（`ghost` 按钮），首页卡片上不放，避免在列表里误删。
- 文档：行末 `IconButton`，桌面上悬停整行才出现（`md:opacity-0 md:group-hover:opacity-100`），触屏设备一直显示。

**文档区块**（知识库详情页）：
- 区块头：「Documents」+ 数量小胶囊（索引中时旁边加脉动的品牌色圆点 + Indexing），下面一行格式说明；右边是**主按钮**「Upload files」—— 上传是这个区块的主操作，不用次按钮。
- 空状态：上传入口变成整块的拖放区（`UploadForm variant="dropzone"`），点击或拖入文件都能上传；此时右上角不再放按钮、区块头不重复格式说明。拖放区自上而下：两张错开的文件卡片插图（标着支持的格式）→ 标题 + 一句说明 → 格式小标签（`Tag`）+ 大小上限 → `Choose file` 主按钮（整块区域都可点）。「上传之后会发生什么」由新知识库的分步引导（`Tour`）讲，不写在拖放区里。悬停时和可点击卡片同一种反馈（边框、底色变半透明品牌蓝）；文件拖到上方时再深一档（实线品牌色边框），卡片散开、标题变成 Release to upload。格式和上限都取自 `src/features/documents/upload-rules.ts`。
- 列表**不用表格**（表头 + 固定列显得死板）。`divide-y divide-line` 分隔线撑满整行，悬停整行 `bg-canvas/60`。每行：
  - 左：`size-10` 文件类型图标块 —— Markdown 浅品牌色（`border-brand/15 bg-brand/8 text-brand`），纯文本中性色；颜色只区分类型，不和状态抢
  - 中：文件名（链接到查看页，悬停变品牌色）+ 一行小字「类型 · 大小 · 字符数 · 时间」，失败时换成错误原因 + Retry；`truncate`，手机上去掉字符数
  - 右：状态胶囊 · `View`（ghost 按钮，手机上隐藏 —— 文件名本身就是链接）· 删除（悬停才出现）
- **文档查看页** `/kb/{id}/documents/{docId}`：返回链接是知识库名；标题 + 状态 + 元信息；内容放在卡片里（顶部浅灰条：字符数 + Copy 按钮），
  原始文本 `font-mono text-sm leading-6 whitespace-pre-wrap`（Markdown 不渲染：所见即所索引）；超过 20 万字符只显示前面部分并说明。
- 让 `<Link>` 长得像按钮：用 `buttonClasses(variant, size)`，不要复制按钮的类名。要在某个断点隐藏它，**把 `hidden` 放在外层元素上** —— `buttonClasses` 自带 `inline-flex`，同一个元素上写 `hidden` 会打架。
- **上传结果不在按钮旁边显示文字**（会挤动整个区块）：成功不提示 —— 新文档立刻以 Queued 出现在列表里；重复文件、失败用 `Toast`。
- 手机上，标题旁的 Settings / Delete 只显示图标，避免挤压标题把单词折断。
- 都必须经过 `ConfirmDialog`，文案写清楚删的是什么、连带删什么。

新加原语前先确认现有原语满足不了需求。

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
