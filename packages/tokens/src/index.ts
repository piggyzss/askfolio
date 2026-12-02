/**
 * 设计变量: 颜色 (浅色 / 深色), 三端共用, **只有这一份**.
 *
 *   手机 App   直接 import (React Native 没有 CSS 变量)
 *   网页       由 css.ts 生成 apps/web/src/app/tokens.css (Tailwind 的 @theme 和 .dark), globals.css 引入它;
 *              改了这里要跑 `pnpm gen:tokens` (在 apps/web), 生成的文件没更新单元测试会失败
 *   桌面 App   窗口里就是网页, 跟着网页
 * 名字和 CSS 一一对应: lineStrong ↔ --color-line-strong (Tailwind 类名 border-line-strong).
 *
 * 不在这里的: 圆角、阴影、字号. 两端的档位本来就不一样 (手机屏幕窄, 圆角整体小一档, 见 apps/mobile/src/theme.ts),
 * 各自写在自己那边, 不假装共用.
 */

/**
 * 色板: 两层 token 的第一层 (2026-12-02 定, 设计稿在作者本机 design-drafts/out/v17/palette.png).
 * 每种颜色一组 50–950 十一档, 按亮度排 (50 最浅). 现有的颜色原值放进亮度最接近的一档 (锚点), 其余档位在 OKLCH 里按同一色相补出来.
 * 第二层 (用途 token, index.ts 的 light / dark) 尽量指到这里的某一档; 放不进的 (和别的颜色挤同一档, 深色模式的光晕) 在那边单独写原值.
 * 页面里: 网页是 bg-lilac-100 这样的类名 (tokens.css 的 @theme), 手机是 palette.lilac[100]. 两种模式下色板不变 (只有用途 token 分深浅).
 */

const ramp = <T extends Record<Step, string>>(r: T) => r;
export type Step = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;

export const palette = {
  /** 紫: 品牌紫在 600, 插画紫 400, 闪卡的薰衣草紫 500 */
  lilac: ramp({ 50: "#f8f3ff", 100: "#f1e4ff", 200: "#dfd2ff", 300: "#cdbdf9", 400: "#ab9ff2", 500: "#8a7be3", 600: "#6a5ad6", 700: "#5648aa", 800: "#3a2f78", 900: "#29254d", 950: "#19133a" }),
  /** 黄: 星星 / 插画黄 200, 奶油黄 100, 已掌握的金色 500 */
  butter: ramp({ 50: "#fffbf0", 100: "#f9e8b2", 200: "#ffd966", 300: "#f5c33b", 400: "#e0a422", 500: "#b37800", 600: "#8f7224", 700: "#8a5a00", 800: "#514002", 900: "#3a3115", 950: "#1f1a0b" }),
  /** 绿: 插画绿 300, ok 600 */
  mint: ramp({ 50: "#e2ffee", 100: "#bbffd9", 200: "#a9edc7", 300: "#86dcae", 400: "#4fc48e", 500: "#2fa36b", 600: "#1e8e5a", 700: "#186b44", 800: "#00522c", 900: "#00361c", 950: "#00240b" }),
  /** 蓝: 插画蓝 300, 正在学 600 */
  sky: ramp({ 50: "#eef8ff", 100: "#d8f0ff", 200: "#bbd8f8", 300: "#94c3f5", 400: "#77aef2", 500: "#4a90e2", 600: "#2f6fb3", 700: "#2d5d91", 800: "#114376", 900: "#092c4f", 950: "#001a3c" }),
  /** 蜜桃: 插画蜜桃 300, 待巩固 600 */
  peach: ramp({ 50: "#fff2eb", 100: "#ffe1d1", 200: "#fbc4b0", 300: "#ffb39a", 400: "#f59a6b", 500: "#d66d44", 600: "#c4501b", 700: "#943c14", 800: "#772000", 900: "#501400", 950: "#3b0000" }),
  /** 珊瑚红: 插画珊瑚 400, danger 600 */
  coral: ramp({ 50: "#ffebde", 100: "#ffceb4", 200: "#ffbca2", 300: "#ffa68d", 400: "#ff8466", 500: "#e5484d", 600: "#d93d44", 700: "#9f292f", 800: "#810016", 900: "#57010c", 950: "#420000" }),
  /** 纸 (暖米白): 页面底色 50, 线 100 / 200 */
  paper: ramp({ 50: "#f5f4f1", 100: "#e9e7e2", 200: "#dad7d0", 300: "#c6c4be", 400: "#adaba5", 500: "#918f8a", 600: "#76746f", 700: "#5d5b56", 800: "#44423e", 900: "#2d2b28", 950: "#1c1a17" }),
  /** 墨 (蓝紫灰): 文字 900, 主按钮 950, 正文 600 */
  ink: ramp({ 50: "#f7f6f9", 100: "#eeebf2", 200: "#dcd9e0", 300: "#c4c1c9", 400: "#a3a0aa", 500: "#8f8c99", 600: "#74718c", 700: "#5a5771", 800: "#413f59", 900: "#2e2c45", 950: "#1d1b26" }),
  /** 夜: 深色模式的底和字 (canvas 950, surface 900, 字 50) */
  night: ramp({ 50: "#f5f4fb", 100: "#edebf8", 200: "#dad8eb", 300: "#c4c1d9", 400: "#aca8c6", 500: "#8f8ba9", 600: "#7d7998", 700: "#57536f", 800: "#423e5e", 900: "#252338", 950: "#1b1a2c" }),
} as const;


export type PaletteFamily = keyof typeof palette;

const light = {
  // - 中性色: 浅色是带一点暖意的米白 (参考纸张), 不是冷灰 -
  canvas: palette.paper[50], // 页面底色
  surface: "#ffffff", // 卡片, 输入框, 列表
  ink: palette.ink[900], // 标题, 强调文字: 偏蓝紫的墨色 (纯黑太硬)
  graphite: palette.ink[600], // 正文, 说明文字: 跟着 ink 往蓝紫偏
  line: palette.paper[100], // 边框, 分隔线
  lineStrong: palette.paper[200], // 输入框, 次按钮的边框
  /** 回答气泡: 白色面板上略深一点. 深色模式不能直接用 canvas (比面板还暗, 像一个洞), 要比面板亮一点 */
  bubble: palette.paper[50],
  /** 比 graphite 更浅的灰: 输入框里的提示字, 次要的小字 */
  soft: palette.ink[400],
  /** 没选中的图标 (手机的标签栏) */
  off: palette.ink[300],
  /** 进度条 / 滑块没走到的那一段 */
  track: "#e6e3dd",

  // - 品牌和填充 -
  /** 品牌色: 柔和的紫. 用在链接, 强调词, 焦点, 选中态 */
  brand: palette.lilac[600],
  /** 主按钮的填充色: 浅色模式是墨黑胶囊 (带一丝冷调, 不用文字的墨色: 大面积会发闷), 深色模式是淡紫胶囊 */
  primary: palette.ink[950],
  /** 任何实色填充 (primary / brand / danger / flashcard) 上的文字 */
  onFill: "#ffffff",
  /** 桌面 App 的顶栏: 一整条品牌紫; 上面的字和图标用 onTitlebar */
  titlebar: palette.lilac[600],
  onTitlebar: "#ffffff",
  /** 闪卡正面: 比品牌紫浅一档的薰衣草紫 (品牌紫整块铺开太重), 上面的字用 onFill */
  flashcard: palette.lilac[500],

  // - 状态色 -
  ok: palette.mint[600],
  warn: "#b7791f",
  danger: palette.coral[600],
  /** 删除这类「要小心」的操作 (白底 + 这个颜色的细框): 比 danger 柔和, 删除不是报错 */
  remove: "#c4555d",
  /** 通知 (Toast) 的四种颜色: 比状态色更亮, 在页面角落要一眼看到. info 是蓝色, 不用品牌紫 (紫色在全站是「能点 / 被选中」) */
  noticeError: palette.coral[500],
  noticeSuccess: palette.mint[500],
  noticeInfo: "#3b82f6",
  noticeWarning: "#facc15",

  // - 学习: 一节的掌握程度 -
  /** 状态胶囊的字色: 正在学 = 天蓝, 待巩固 = 橙, 已掌握 = 金色 (熟悉用 ok 的绿, 没开始用 graphite) */
  stateLearning: palette.sky[600],
  stateReview: palette.peach[600],
  stateMastered: palette.butter[500],
  /** 已掌握胶囊: 很浅的柠檬黄底 + 明黄描边 (金色感在边框和字上) */
  stateMasteredWash: palette.butter[100],
  stateMasteredLine: "#f5c842",
  /** 进度条 / 分段条上每一档的颜色 (用插画色, 两端同一套): 已掌握 → 熟悉 → 在学 → 待巩固 → 没开始 */
  progressMastered: palette.butter[200],
  progressFamiliar: palette.mint[300],
  progressLearning: palette.sky[300],
  progressReview: palette.peach[300],
  progressNew: "#e6e3dd",

  // - 光晕和色块 -
  /** 光晕色: 四种柔和的颜色混在一起 (奶油黄, 丁香紫, 蜜桃粉, 天空蓝), 只用于网页的 aura / gradient-soft 装饰 */
  butter: palette.butter[100],
  /** 奶油黄: 所有「当底色 / 色块」用的黄 (黄色方块, 黄色图块, 答错的小图块, 已掌握胶囊底, 光晕里的黄); 插画里的黄 (artButter) 保持鲜亮 */
  cream: palette.butter[100],
  lilac: palette.lilac[300],
  peach: palette.peach[200],
  sky: palette.sky[200],

  // - 彩色方块的底色 (2026-12-02): 插画色按比例混进浅色的纸里得到的实色, 和手机 ui/blocks.tsx 的 tint() 一样
  //   (紫 35%, 绿 / 蓝 40%, 蜜桃 38%; 黄色当底色一律用奶油黄). 两种模式都是这一块明亮的粉彩, 上面的字用 artInk (深色)
  tileLilac: "#dbd6f1",
  tileButter: palette.butter[100],
  tileMint: "#c9ead6",
  tileSky: "#cee0f3",
  tilePeach: "#f9dbd0",

  // - 插画色: 一组明快的粉彩, 两种模式下不变 (插画在深色底上也一样好看) -
  artLilac: palette.lilac[400],
  artLilacDeep: palette.lilac[500],
  artButter: palette.butter[200],
  artPeach: palette.peach[300],
  artCoral: palette.coral[400],
  artMint: palette.mint[300],
  artSky: palette.sky[300],
  /** 星星 (额度, docs/ideas/platform/stars.md) 的插画色: 胖圆角五角星左亮右暗两面 (平涂), 小号外面一圈深黄. 两种模式不变 */
  artStar: palette.butter[200],
  artStarShade: palette.butter[300],
  artStarEdge: palette.butter[400],
  /** 星星快用完时右上角的小胶囊 (定稿 N2b): 暖白底 + 淡金边 (stateMasteredLine) + 深金色字 */
  starChip: palette.butter[50],
  starChipText: palette.butter[700],
  /** 眼睛, 描线: 画在粉彩色块上, 两种模式都是深色 */
  artInk: palette.ink[950],
  /** 插画里的「纸」和纸上的横线: 跟着主题变, 深色模式下纸是深灰 */
  artPaper: "#ffffff",
  artRule: "#e6e2ee",

  // - 默认头像 (没有照片时): 浅灰圆底上一个浅紫色的 Folio, 两种模式都一样 -
  avatarBg: "#e8e6e1",
  avatarPaper: "#c9c1f6",
  avatarFold: "#b3a8ef",
  avatarFace: "#7f73d9",

  // - 文档原件的纸张 (Word 原件视图): 两种模式都是白的 (原件就是白纸黑字) -
  page: "#ffffff",
  pageInk: "#16151a",
  pageLine: palette.paper[100],
  pageLink: palette.lilac[600],
  /** 单独看文档的页面周围的深色, 和上面的小字: 两种模式都一样 (像浏览器的 PDF 阅读器) */
  viewerBackdrop: "#2a2930",
  viewerText: "#b9b6c4",

  /** 字标 askfolio 里三个彩色字母 (紫, 黄, 蓝): 浅色底上粉彩太淡看不清, 浅色模式用深一档的同色 */
  markLilac: "#7b68e0",
  markButter: palette.butter[400],
  markSky: palette.sky[500],

  // - 代码高亮: 关键字用品牌紫, 其余几种饱和度压低, 和全站的柔和配色一致 -
  codeKeyword: "#6a5ad6",
  codeString: "#1f7a4f",
  codeFunction: "#b4541c",
  codeNumber: "#a76a12",
  codeType: "#2f6db0",
  codeComment: "#8f8c99",
  codePunctuation: "#6e6c75",
} as const;

export type ColorName = keyof typeof light;
export type Palette = Record<ColorName, string>;

/** 深色模式只写和浅色不一样的; 没写的 (插画色, 头像, 原件纸张...) 两种模式一样 */
const darkChanges: Partial<Palette> = {
  // 靛紫色的夜: 底色和卡片都带一点靛紫 (不是近乎中性的黑, 那样整体发灰发闷), 卡片比底色亮一档, 字更白
  canvas: palette.night[950],
  surface: palette.night[900],
  ink: palette.night[50],
  graphite: palette.night[400],
  line: "#34314c",
  lineStrong: palette.night[800],
  bubble: "#2e2b45",
  soft: palette.night[600],
  off: palette.night[700],
  track: "#34314c",
  // 主按钮换成淡紫胶囊, 上面的字是深色
  brand: "#b3a7f7",
  primary: palette.lilac[400],
  onFill: "#15131c",
  // 顶栏: 深一档的紫, 整条亮紫在暗背景上太刺眼
  titlebar: palette.lilac[800],
  onTitlebar: "#f3f2f7",
  flashcard: "#a597f0",
  ok: palette.mint[400],
  warn: "#e7b65a",
  danger: "#f0767c",
  remove: "#e0848b",
  noticeError: "#f2777b",
  noticeSuccess: "#4cc38a",
  noticeInfo: "#6ea8fe",
  noticeWarning: "#fde047",
  stateLearning: "#8cc0f5",
  stateReview: palette.peach[400],
  stateMastered: "#f0c75e",
  stateMasteredWash: palette.butter[900],
  stateMasteredLine: palette.butter[600],
  starChip: palette.butter[900],
  starChipText: "#f0c75e",
  progressNew: "#34314c",
  // 深色底上光晕要用更深, 更饱和的同色系, 否则会发灰发白
  butter: "#6b5a24",
  cream: "#5a4e2f",
  lilac: "#4a3d96",
  peach: "#6e3a3f",
  sky: "#24476f",
  artPaper: "#2c2a36",
  artRule: "#423f50",
  // 深色底上粉彩本身就看得清, 字标直接用插画色
  markLilac: palette.lilac[400],
  markButter: palette.butter[200],
  markSky: palette.sky[300],
  codeKeyword: "#b3a7f7",
  codeString: "#79d4a3",
  codeFunction: "#f2a774",
  codeNumber: "#e7b65a",
  codeType: "#82b6f2",
  codeComment: "#7a778a",
  codePunctuation: "#9c99a8",
};

const dark: Palette = { ...light, ...darkChanges };

/** palette: 色板 (第一层); light / dark: 用途 token (第二层) */
export const colors: { light: Palette; dark: Palette; palette: typeof palette } = { light, dark, palette };
