---
name: atlas-ui-style
description: Atlas 前端界面样式规范（浅灰底、品牌蓝、两种字体、小圆角）。在 apps/web 里新建或修改任何页面、组件、Tailwind 类名、颜色、字体、间距、动效之前必须先读；用户说「改界面」「调样式」「页面太丑」「加个组件」时也使用。
---

# Atlas UI Style

Atlas 是一个**工具型应用**：清爽、精确、克制，带一点编辑类网站的排版感。
它不应该看起来像一个通用 SaaS 模板（到处阴影、渐变按钮、大圆角气泡卡片）。

**四条总原则**

1. **排版做主角。** 层次靠字号、字重、留白和发丝线建立，不靠阴影和渐变。
2. **一个品牌色。** 浅灰底 + 白色内容面 + 深蓝墨色文字，品牌蓝负责「可以点」和「重点在这」。
3. **小圆角。** 控件 6px、卡片 8px，干净利落；只有状态胶囊和圆点是全圆。
4. **结构有规矩。** 字号、间距、圆角、内边距只能从本文件的固定档位里选，不临时发明。

**文案默认英文。** 按钮、标题、提示、空状态、错误信息、日期格式（`Oct 23, 12:11`）都用英文，
`<html lang="en">`。代码注释仍然用中文。只有用户明确要求时才写中文界面文案。

---

## 1. Token（唯一的颜色来源）

定义在 `apps/web/app/globals.css` 的 `@theme` 里。**组件里只能用这些 token**，
禁止使用 Tailwind 默认色板（`zinc-*`、`gray-*`、`indigo-*`、`slate-*` 等）和写死的十六进制颜色。

```css
@theme {
  --color-canvas:     #F0F2F5;  /* 页面底色：中性浅灰，只带一丝冷调 */
  --color-surface:    #FFFFFF;  /* 卡片、输入框、列表等内容面 */
  --color-ink:        #0F1B2D;  /* 标题：带蓝调的近黑 */
  --color-graphite:   #475467;  /* 正文 */
  --color-brand:      #307BD3;  /* 品牌色 */
  --color-brand-deep: #2563AE;  /* 品牌色的按下 / 悬停态 */
  --color-ok:         #1E8E5A;  /* 已就绪 */
  --color-warn:       #B7791F;  /* 排队中 */
  --color-danger:     #DB353C;  /* 失败、错误 */
}
```

| 用途 | 写法 |
|---|---|
| 页面底色 | `bg-canvas` |
| 内容面 | `bg-surface` |
| 标题 | `text-ink` |
| 正文 | `text-graphite` |
| 次要文字 / 元信息 | `text-graphite/70` |
| 占位符、禁用 | `text-graphite/50` |
| 发丝线、卡片描边 | `bg-ink/10`、`ring-ink/8` |
| 浅品牌底（图标底、状态底） | `bg-brand/10` |

**品牌色怎么用**

| 场景 | 写法 |
|---|---|
| 主按钮 | `bg-brand text-white hover:bg-brand-deep` —— **每个区块最多一个** |
| Eyebrow 小标签 | `text-brand` |
| 标题里的强调词 | `text-brand`（每个标题最多一处） |
| 卡片编号、悬停描边、悬停箭头 | `text-brand`、`hover:ring-brand/50` |
| 图标底块 | `bg-brand/10 text-brand` |
| 链接 / 文字按钮悬停、焦点环 | `hover:text-brand`、`focus-visible:ring-brand/40` |

- 不要用品牌色铺大面积背景（整块 banner、整张卡片底色）。
- `danger`（红）只表示错误和失败，不做装饰。

---

## 2. 字体（只有两种）

| 字体 | Tailwind | 用在哪 |
|---|---|---|
| **Plus Jakarta Sans** | `font-sans`（默认） | 所有标题、正文、按钮、标签 |
| **JetBrains Mono** | `font-mono` | 只用于数字型元信息：编号 `01`、文件大小、时间、计数 |

- 不用衬线体、不用斜体做强调；强调靠字重和品牌色。
- 中文回落到苹方 / 微软雅黑（不加载中文字体文件）。
- 如果某处必须出现中文（用户的中文文件名、知识库名）：中文标题字距最紧到 `tracking-[-0.02em]`。

---

## 3. 字号阶梯（只能从这里选）

字号只有 6 档：**12 / 14 / 16 / 18 / 30 / Display**，字重只用 **400 / 500 / 600**。

| 档位 | 用在哪 | 类名 |
|---|---|---|
| Display | 首页主标题，**全站只有一处** | `text-[clamp(2.25rem,4.4vw,3.25rem)] font-semibold leading-[1.1] tracking-[-0.03em] text-ink text-balance` |
| Page title | 详情页标题 | `text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink` |
| Section title | 区块标题 | `text-lg font-semibold tracking-[-0.01em] text-ink` |
| Card title | 卡片标题、列表主文字 | `text-base font-semibold text-ink` |
| Body | 说明文字 | `text-base leading-relaxed text-graphite` |
| Small | 次要说明、按钮文字 | `text-sm text-graphite/70` |
| Eyebrow | 区块标签 | `text-xs font-semibold uppercase tracking-[0.12em] text-brand` |
| Meta | 文件大小、时间、编号 | `font-mono text-xs text-graphite/70` |

**标题强调**：挑**一个**关键词用 `text-brand`。

```tsx
<h1 className="...Display...">
  Turn your documents into <span className="text-brand">answers</span>.
</h1>
```

---

## 4. 圆角（只有三档）

| 档位 | 用在哪 |
|---|---|
| `rounded-md`（6px） | 按钮、输入框、图标底块 |
| `rounded-lg`（8px） | 卡片、列表容器、上传区、提示框 |
| `rounded-full` | 只用于状态胶囊和小圆点 |

不用 `rounded-xl` 及以上。

---

## 5. 布局与间距

- 页面容器：`mx-auto max-w-5xl px-6 md:px-10`
- 区块间距：`mt-16 md:mt-20`；区块标题和它的内容之间 `mt-6`。
- **文字主导的区块头**用 4/8 栅格：左边 Eyebrow，右边标题。

  ```tsx
  <div className="grid gap-4 md:grid-cols-12">
    <Eyebrow className="md:col-span-4">Library</Eyebrow>
    <h2 className="md:col-span-8 ...Section title...">Your knowledge bases</h2>
  </div>
  ```

  卡片网格、列表、上传区这类非文字模块不需要遵守这个对齐。

- 卡片组间距统一：`gap-4 md:gap-5`。

---

## 6. 线条（代替阴影）

- 区块之间用**发丝线**分隔：`h-px bg-ink/10`，出现时从左向右画出（`<Hairline />`）。
- 列表行之间：`divide-y divide-ink/8`。
- 线条必须属于某个内容组（区块头上方、列表行之间），不能悬空。

---

## 7. 卡片与列表

- 内容卡片：`rounded-lg bg-surface p-5 md:p-6 ring-1 ring-ink/8`
- **不加阴影**（`shadow-*` 一律不用）。悬停：`hover:ring-brand/50`，箭头变品牌色并右移 2px。
- 卡片内部：编号（`font-mono text-xs text-brand`）+ 标题 + 一行元信息，就够了。
- 同级的项目视觉权重相同。
- 上传区是唯一用虚线边框的地方：`rounded-lg border border-dashed border-ink/20 hover:border-brand`。
- 行内的次要操作（如失败后的 Retry）用文字按钮，跟在相关信息后面，不单独占一列。

---

## 8. 控件

| 控件 | 类名 |
|---|---|
| 主按钮 | `h-10 rounded-md bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-deep disabled:opacity-50` |
| 次按钮 | `h-10 rounded-md bg-surface px-4 text-sm font-semibold text-ink ring-1 ring-ink/12 hover:ring-brand/50` |
| 文字按钮 | `text-sm font-medium text-graphite/70 hover:text-brand` |
| 输入框 | `h-10 rounded-md bg-surface px-3.5 text-sm text-ink ring-1 ring-ink/12 outline-none placeholder:text-graphite/50 focus:ring-2 focus:ring-brand/50` |
| 焦点 | 所有可交互元素 `focus-visible:ring-2 focus-visible:ring-brand/40` |

**状态胶囊**（文档状态）：前置圆点，进行中的状态圆点呼吸。

| 状态 | 颜色 |
|---|---|
| pending 排队中 | `text-warn bg-warn/10` |
| processing 处理中 | `text-brand bg-brand/10`，圆点 `animate-pulse` |
| ready 已就绪 | `text-ok bg-ok/10` |
| failed 失败 | `text-danger bg-danger/10` |

---

## 9. 动效

- 只用 CSS（`@keyframes` + Tailwind 的 `animate-*`），不引入动画库。
- 进入动画：`opacity 0 → 1` + `translateY(8px) → 0`，约 0.5s。
- 发丝线：`scaleX(0) → 1`，`origin-left`。
- 不要让一屏里所有东西依次出现（模板感很重）。
- 必须尊重 `prefers-reduced-motion`。

---

## 10. 禁止清单

- ❌ Tailwind 默认色板、任意十六进制颜色，只能用 token
- ❌ `shadow-*`、渐变、彩色光斑、玻璃拟态
- ❌ 第三种字体、衬线体、斜体强调
- ❌ `rounded-xl` 及以上的圆角
- ❌ 一个区块里出现多个品牌色主按钮
- ❌ emoji 做图标
- ❌ 发明新字号、新圆角、新内边距
- ❌ `dark:` 变体（目前只做浅色）

---

## 11. 组件约定

共用的样式原语放在 `apps/web/components/ui/`，页面里**用原语，不手写同样的类名**：

| 原语 | 职责 |
|---|---|
| `Eyebrow` | 品牌色小标签 |
| `Hairline` | 会画出的发丝线 |
| `Button` | 主按钮 / 次按钮（`variant`） |
| `StatusPill` | 文档状态胶囊 |
| `Card` | 内容卡片外壳；传 `href` 时渲染为可点击的 `Link` |

新加原语前先确认现有原语满足不了需求。

---

## 12. 完成前自检

1. 截图检查桌面宽度（1280）和手机宽度（375），没有横向滚动。
   无头 Chrome 截图时 CSS 动画可能停在中途，加 `--force-prefers-reduced-motion` 看最终状态。
2. `grep -rnE "(zinc|gray|slate|indigo|neutral)-[0-9]|shadow-|rounded-(xl|2xl|3xl)|#[0-9a-fA-F]{6}" apps/web/app apps/web/components`
   应该没有结果（`globals.css` 的 token 定义除外）。
3. 只加载了两种字体（`layout.tsx` 里只有两个 `next/font` 调用）。
4. 所有字号都能在第 3 节的表里找到。
5. `pnpm typecheck` 通过。
