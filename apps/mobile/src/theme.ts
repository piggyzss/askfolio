/**
 * 手机端的视觉基础. 颜色全部来自 @askfolio/tokens (三端只有那一份, 网页的 CSS 也由它生成); 这里只有手机自己的圆角、字体、阴影.
 * 风格是「彩色方块 + Folio 陪你学」(src/ui/blocks.tsx), 规则见样式规范的 12.5.
 */

import { colors } from "@askfolio/tokens";
import * as SecureStore from "expo-secure-store";
import { Appearance, Platform } from "react-native";

/**
 * 浅色还是深色 (两套颜色都在 @askfolio/tokens, 和网页的深色模式同一套值):
 *   用户在标签页头部点过「浅色 / 深色」(ui/theme-button.tsx) → 用记下的那个; 没点过 → 跟着系统.
 * 打开 App 时定下来: 下面的 ui 是一个普通对象, 各页面直接读它. 所以切换时记下来再重新加载一次 App.
 * 记在本机 (安全存储有同步读的接口, 这里在 import 时就要知道); 网页预览退回 localStorage.
 */
export const SCHEME_KEY = "askfolio.scheme";

function savedScheme(): "light" | "dark" | null {
  try {
    const v = Platform.OS === "web" ? (globalThis.localStorage?.getItem(SCHEME_KEY) ?? null) : SecureStore.getItem(SCHEME_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

const saved = savedScheme();
// 系统控件 (状态栏、键盘、原生弹窗) 也跟着用户选的
if (saved && Platform.OS !== "web") Appearance.setColorScheme(saved);
export const scheme: "light" | "dark" = saved ?? (Appearance.getColorScheme() === "dark" ? "dark" : "light");
const L = colors[scheme];

/** 两种颜色按比例混 (和 CSS 的 color-mix(in srgb, a p%, b) 一样): 网页的 brand-wash 就是这样混出来的 */
export function mix(a: string, b: string, p: number) {
  const hex = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [x, y] = [hex(a), hex(b)];
  return "#" + x.map((v, k) => Math.round(v * p + y[k] * (1 - p)).toString(16).padStart(2, "0")).join("");
}

/** 一个颜色加透明度 (和网页的 text-ink/60 一样): alpha(ui.ink, 0.6) */
export function alpha(color: string, a: number) {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * 手机端用的颜色: 全部来自 @askfolio/tokens, 这里不写颜色值; 只有按比例混出来的 (brandWash) 在这里算.
 * 只有 soft / off / track 三个是手机独有的灰 (网页用透明度做同样的事, React Native 里写成实色更省事).
 */
export const ui = {
  paper: L.canvas, // 页面底色 (暖白纸)
  card: L.surface, // 卡片, 有对话的页面的底色
  line: L.line, // 卡片边框, 分隔线
  lineStrong: L.lineStrong, // 输入框边框, 虚线框
  ink: L.ink, // 标题, 正文 (偏蓝紫的墨色)
  fill: L.primary, // 实心的黑: 黑色按钮, 黑色胶囊, 开关, 进度条, 翻页圆点 (带一丝冷调的黑, 不用文字的墨色: 大面积会发闷)
  graphite: L.graphite, // 说明
  onFill: L.onFill, // 实色 (黑色按钮, 品牌紫, 题卡) 上的字
  soft: L.soft, // 灰色副标题, 输入框里的提示字
  off: L.off, // 没选中的标签栏图标
  track: L.track, // 进度条没走到的部分
  brand: L.brand,
  brandWash: mix(L.brand, L.surface, 0.05), // 网页 bg-brand-wash: 选中的选项, 追问块
  brandWashStrong: mix(L.brand, L.surface, 0.1), // 网页 bg-brand-wash-strong: 你的话 (对话气泡)
  bubble: L.bubble, // Folio 的话 (对话气泡)
  flashcard: L.flashcard, // 紫色题卡
  cream: L.cream, // 奶油黄: 所有当底色 / 色块用的黄 (黄色方块, 答错的小图块)
  // 星星快用完时右上角的小胶囊 (features/stars/top-chip.tsx): 暖白底 + 淡金边 + 深金色字
  starChip: { bg: L.starChip, line: L.stateMasteredLine, text: L.starChipText },
  ok: L.ok,
  warn: L.warn,
  danger: L.danger,
  // 删除这类「要小心」的操作: 灰调砖红, 比 danger (报错的字) 柔和, 和淡紫 / 蜜桃 / 墨色放一起不跳. 只用在白底红框的删除上
  remove: L.remove,
  // 插画色 (实心): 方块按透明度叠在纸上用它 (blocks.tsx 的 tint), 黄色方块例外, 用奶油黄
  // paper / rule: 插画里的「纸」和纸上的横线, 跟着主题变 (art.tsx 画的时候换掉)
  art: { paper: L.artPaper, rule: L.artRule, lilac: L.artLilac, butter: L.artButter, peach: L.artPeach, mint: L.artMint, sky: L.artSky, coral: L.artCoral, lilacDeep: L.artLilacDeep, ink: L.artInk, star: L.artStar, starShade: L.artStarShade, starEdge: L.artStarEdge },
  // 每节的掌握度 (网页 Learn 同一套: 进度条用插画色): 金 = 掌握, 绿 = 熟悉, 蓝 = 在学, 橙 = 待巩固, 灰 = 没开始
  state: { star: L.progressMastered, familiar: L.progressFamiliar, learning: L.progressLearning, review: L.progressReview, new: L.progressNew },
  // 状态胶囊的字色 (网页 state-*)
  stateText: { new: L.graphite, learning: L.stateLearning, review: L.stateReview, familiar: L.ok, star: L.stateMastered },
  // 字标的三个彩色字母 (网页 mark-*)
  mark: { lilac: L.markLilac, butter: L.markButter, sky: L.markSky },
  // 代码块的语法高亮 (网页 --color-code-*; 哪些词用哪种颜色见 @askfolio/core/code)
  code: { keyword: L.codeKeyword, string: L.codeString, function: L.codeFunction, number: L.codeNumber, type: L.codeType, comment: L.codeComment, punctuation: L.codePunctuation },
  // 没上传照片时的默认头像 (ui/marks.tsx 的 DefaultAvatar, 和网页同一个)
  avatar: { bg: L.avatarBg, paper: L.avatarPaper, fold: L.avatarFold, face: L.avatarFace },
} as const;

/** 和网页同一套字体: 英文和数字 Figtree, 等宽 Source Code Pro (expo-google-fonts 打包进 App); 中文落到系统字体 */
export const font = {
  regular: "Figtree_400Regular",
  medium: "Figtree_500Medium",
  mono: "SourceCodePro_500Medium",
} as const;

/**
 * 圆角: 手机端只用这几档, 组件里不写数字 (规则见样式规范的 12.5). 整体比网页小一点: 屏幕窄, 圆角大了显得笨.
 *   xs    3  很小的标记: 状态小方点, 停止键里的方块, 对话气泡的尖角
 *   sm    8  小块: 图标底, 原文引用块, 对 / 再看看的小图块
 *   md   12  输入框, 选项, 验证码格, 卡片里的小块
 *   lg   16  白卡片, 列表, 选择卡片
 *   xl   20  彩色方块, 大题卡, 底部抽屉的上两个角, 对话气泡 (靠说话人的那个角是 xs 的小尖角)
 *   pill     胶囊和圆: 按钮, 标签, 圆形图标底, 进度条 (React Native 里大数就是 "高度的一半")
 */
export const radius = { xs: 3, sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;

/**
 * 间距 (margin / padding / gap): 手机端只用这几档, 组件里不写数字 (规则见样式规范的 12.5; 测试 src/ui/tokens.test.ts 会拦).
 * 和网页 Tailwind 的间距同一套 (键就是 Tailwind 的档位: space[1.5] = 6px = 网页的 space-y-1.5), 两端节奏一样:
 *   0.5   2  发丝级: 分段按钮的内边, 文字和紧贴它的小字
 *   1     4  图标和字之间 (很紧的), 标题和下面一行说明
 *   1.5   6  列表行之间, 小胶囊里的图标和字
 *   2     8  一组小按钮之间, 卡片里的小块之间
 *   3    12  卡片的内边, 组内的间距, 标题 → 内容
 *   4    16  大一点的卡片内边, 抽屉里的内容
 *   5    20  页面左右, 彩色方块的内边
 *   6    24  区块之间
 *   8    32  大区块之间
 *   10   40  页面顶部 / 底部留白
 * 比 40 大的是「给别的东西让位」(绕开右下角的插画、底部浮着的按钮), 不是节奏, 可以写数字.
 */
export const space = { 0.5: 2, 1: 4, 1.5: 6, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const;

/**
 * 字号 (连着行高): 手机端只用这几档, 组件里不写数字 (测试 src/ui/tokens.test.ts 会拦). 文字组件 ui/text.tsx 的几种也是从这里取的.
 *   11  小标签、角标数字、等宽的 eyebrow       12  元信息 (日期、大小、几份文档)      13  说明文字
 *   15  正文                                    16  小标题、列表行的标题              18  区块标题
 *   22  卡片里的大字、等宽大数字                26  主卡片的大字 (下一节的文档名)       30  页面大标题
 *   46  学习报告那种特大数字
 *   reading  读的正文 (回答、讲解、文档预览): 15 号, 行高放宽到 26, 长段落读着不累; readingSmall 13 / 22、readingLarge 18 / 30 是它的小一号和大一号
 *   code     等宽的整段文字 (索引文本、代码块): 13 号, 行高 21
 * 2026-11-26 定 (以前用了 27 种字号、21 种行高); 就近取档, 一样近取大的 (字宁可大一点好读).
 */
export const typo = {
  11: { fontSize: 11, lineHeight: 15 },
  12: { fontSize: 12, lineHeight: 16 },
  13: { fontSize: 13, lineHeight: 18 },
  15: { fontSize: 15, lineHeight: 22 },
  16: { fontSize: 16, lineHeight: 22 },
  18: { fontSize: 18, lineHeight: 24 },
  22: { fontSize: 22, lineHeight: 28 },
  26: { fontSize: 26, lineHeight: 31 },
  30: { fontSize: 30, lineHeight: 36 },
  46: { fontSize: 46, lineHeight: 52 },
  reading: { fontSize: 15, lineHeight: 26 },
  readingSmall: { fontSize: 13, lineHeight: 22 },
  readingLarge: { fontSize: 18, lineHeight: 30 },
  code: { fontSize: 13, lineHeight: 21 },
} as const;

/** 线条图标 (Feather) 的大小: 10 角标里的小符号 · 12 小胶囊里 · 14 按钮里 · 16 列表行、抽屉里 · 20 大一点的单独图标. 标签栏 / 头部图标另有自己的大小 */
export const iconSize = { 10: 10, 12: 12, 14: 14, 16: 16, 20: 20 } as const;

/**
 * 透明度只用这几档 (alpha(颜色, alphas[60]) 这样用):
 *   4 / 8 / 12 / 20  底色: 很淡的灰底、按下的底、淡紫的框
 *   30 / 45 / 60 / 75 / 90  文字和线条: 很淡 / 次要 / 说明 / 稍淡 / 几乎不透明
 */
export const alphas = { 4: 0.04, 8: 0.08, 12: 0.12, 20: 0.2, 30: 0.3, 45: 0.45, 60: 0.6, 75: 0.75, 90: 0.9 } as const;

/** 按下时: 整块按钮变淡到这个透明度 (列表行改用淡紫底, 不变淡) */
export const pressedOpacity = 0.7;

/** 边框粗细: 1 普通的卡片和分隔 · 1.5 虚线框、强调的边 · 2 选中 */
export const border = { hair: 1, strong: 1.5, selected: 2 } as const;

/**
 * 宽屏 (iPad) 上的一栏: 内容最宽 640, 居中. 手机屏幕本来就比它窄, 不起作用.
 * 不做 iPad 专门的布局 (两栏, 侧栏): 一栏居中, 和手机看到的是同一个 App, 只是两边留白.
 * 用在每一页滚动内容的容器、固定在顶部 / 底部的条 (提问框, 练习的头部, 标签栏) 和底部抽屉上.
 */
export const COLUMN_MAX = 640;
export const column = { width: "100%", maxWidth: COLUMN_MAX, alignSelf: "center" } as const;

/**
 * 投影 (React Native 0.76+ 的 boxShadow, iOS 和安卓都支持), 全部用墨色, 只分这几档:
 *   hairline  白卡片 / 胶囊: 几乎看不出来, 只是让白色和纸色分开
 *   button    浮在色块上的圆形按钮 (返回 / 关闭)
 *   badge     小角标 (三步进度里做完的 Folio 小章)
 *   composer  提问框
 *   lifted    被抬起来的卡片 (三步进度里当前那一步, 题卡背面)
 *   float     浮在页面上的黑色胶囊 (原文页底部「出处在某某这一节」)
 */
export const shadow = {
  hairline: "0 1px 3px rgba(22, 21, 26, 0.06)",
  button: "0 4px 12px -6px rgba(22, 21, 26, 0.25)",
  badge: "0 2px 6px rgba(22, 21, 26, 0.15)",
  composer: "0 8px 24px rgba(22, 21, 26, 0.10), 0 1px 3px rgba(22, 21, 26, 0.05)",
  lifted: "0 14px 22px -14px rgba(22, 21, 26, 0.45)",
  float: "0 12px 24px -12px rgba(22, 21, 26, 0.5)",
} as const;

