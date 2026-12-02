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

const light = {
  // - 中性色: 浅色是带一点暖意的米白 (参考纸张), 不是冷灰 -
  canvas: "#f5f4f1", // 页面底色
  surface: "#ffffff", // 卡片, 输入框, 列表
  ink: "#2e2c45", // 标题, 强调文字: 偏蓝紫的墨色 (纯黑太硬)
  graphite: "#74718c", // 正文, 说明文字: 跟着 ink 往蓝紫偏
  line: "#e9e7e2", // 边框, 分隔线
  lineStrong: "#dad7d0", // 输入框, 次按钮的边框
  /** 回答气泡: 白色面板上略深一点. 深色模式不能直接用 canvas (比面板还暗, 像一个洞), 要比面板亮一点 */
  bubble: "#f5f4f1",
  /** 比 graphite 更浅的灰: 输入框里的提示字, 次要的小字 */
  soft: "#a3a0aa",
  /** 没选中的图标 (手机的标签栏) */
  off: "#c4c1c9",
  /** 进度条 / 滑块没走到的那一段 */
  track: "#e6e3dd",

  // - 品牌和填充 -
  /** 品牌色: 柔和的紫. 用在链接, 强调词, 焦点, 选中态 */
  brand: "#6a5ad6",
  /** 主按钮的填充色: 浅色模式是墨黑胶囊 (带一丝冷调, 不用文字的墨色: 大面积会发闷), 深色模式是淡紫胶囊 */
  primary: "#1d1b26",
  /** 任何实色填充 (primary / brand / danger / flashcard) 上的文字 */
  onFill: "#ffffff",
  /** 桌面 App 的顶栏: 一整条品牌紫; 上面的字和图标用 onTitlebar */
  titlebar: "#6a5ad6",
  onTitlebar: "#ffffff",
  /** 闪卡正面: 比品牌紫浅一档的薰衣草紫 (品牌紫整块铺开太重), 上面的字用 onFill */
  flashcard: "#8a7be3",

  // - 状态色 -
  ok: "#1e8e5a",
  warn: "#b7791f",
  danger: "#d93d44",
  /** 删除这类「要小心」的操作 (白底 + 这个颜色的细框): 比 danger 柔和, 删除不是报错 */
  remove: "#c4555d",
  /** 通知 (Toast) 的四种颜色: 比状态色更亮, 在页面角落要一眼看到. info 是蓝色, 不用品牌紫 (紫色在全站是「能点 / 被选中」) */
  noticeError: "#e5484d",
  noticeSuccess: "#2fa36b",
  noticeInfo: "#3b82f6",
  noticeWarning: "#facc15",

  // - 学习: 一节的掌握程度 -
  /** 状态胶囊的字色: 正在学 = 天蓝, 待巩固 = 橙, 已掌握 = 金色 (熟悉用 ok 的绿, 没开始用 graphite) */
  stateLearning: "#2f6fb3",
  stateReview: "#c4501b",
  stateMastered: "#b37800",
  /** 已掌握胶囊: 很浅的柠檬黄底 + 明黄描边 (金色感在边框和字上) */
  stateMasteredWash: "#f9e8b2",
  stateMasteredLine: "#f5c842",
  /** 进度条 / 分段条上每一档的颜色 (用插画色, 两端同一套): 已掌握 → 熟悉 → 在学 → 待巩固 → 没开始 */
  progressMastered: "#ffd966",
  progressFamiliar: "#86dcae",
  progressLearning: "#94c3f5",
  progressReview: "#ffb39a",
  progressNew: "#e6e3dd",

  // - 光晕和色块 -
  /** 光晕色: 四种柔和的颜色混在一起 (奶油黄, 丁香紫, 蜜桃粉, 天空蓝), 只用于网页的 aura / gradient-soft 装饰 */
  butter: "#f9e8b2",
  /** 奶油黄: 所有「当底色 / 色块」用的黄 (黄色方块, 黄色图块, 答错的小图块, 已掌握胶囊底, 光晕里的黄); 插画里的黄 (artButter) 保持鲜亮 */
  cream: "#f9e8b2",
  lilac: "#cdbdf9",
  peach: "#fbc4b0",
  sky: "#bbd8f8",

  // - 插画色: 一组明快的粉彩, 两种模式下不变 (插画在深色底上也一样好看) -
  artLilac: "#ab9ff2",
  artLilacDeep: "#8a7be3",
  artButter: "#ffd966",
  artPeach: "#ffb39a",
  artCoral: "#ff8466",
  artMint: "#86dcae",
  artSky: "#94c3f5",
  /** 星星 (额度, docs/ideas/platform/stars.md) 的插画色: 胖圆角五角星左亮右暗两面 (平涂), 小号外面一圈深黄. 两种模式不变 */
  artStar: "#ffd966",
  artStarShade: "#f5c33b",
  artStarEdge: "#e0a422",
  /** 星星快用完时右上角的小胶囊 (定稿 N2b): 暖白底 + 淡金边 (stateMasteredLine) + 深金色字 */
  starChip: "#fffbf0",
  starChipText: "#8a5a00",
  /** 眼睛, 描线: 画在粉彩色块上, 两种模式都是深色 */
  artInk: "#1d1b26",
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
  pageLine: "#e9e7e2",
  pageLink: "#6a5ad6",
  /** 单独看文档的页面周围的深色, 和上面的小字: 两种模式都一样 (像浏览器的 PDF 阅读器) */
  viewerBackdrop: "#2a2930",
  viewerText: "#b9b6c4",

  /** 字标 askfolio 里三个彩色字母 (紫, 黄, 蓝): 浅色底上粉彩太淡看不清, 浅色模式用深一档的同色 */
  markLilac: "#7b68e0",
  markButter: "#e0a422",
  markSky: "#4a90e2",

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
  canvas: "#1b1a2c",
  surface: "#252338",
  ink: "#f5f4fb",
  graphite: "#aca8c6",
  line: "#34314c",
  lineStrong: "#423e5e",
  bubble: "#2e2b45",
  soft: "#7d7998",
  off: "#57536f",
  track: "#34314c",
  // 主按钮换成淡紫胶囊, 上面的字是深色
  brand: "#b3a7f7",
  primary: "#ab9ff2",
  onFill: "#15131c",
  // 顶栏: 深一档的紫, 整条亮紫在暗背景上太刺眼
  titlebar: "#3a2f78",
  onTitlebar: "#f3f2f7",
  flashcard: "#a597f0",
  ok: "#4fc48e",
  warn: "#e7b65a",
  danger: "#f0767c",
  remove: "#e0848b",
  noticeError: "#f2777b",
  noticeSuccess: "#4cc38a",
  noticeInfo: "#6ea8fe",
  noticeWarning: "#fde047",
  stateLearning: "#8cc0f5",
  stateReview: "#f59a6b",
  stateMastered: "#f0c75e",
  stateMasteredWash: "#3a3115",
  stateMasteredLine: "#8f7224",
  starChip: "#3a3115",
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
  markLilac: "#ab9ff2",
  markButter: "#ffd966",
  markSky: "#94c3f5",
  codeKeyword: "#b3a7f7",
  codeString: "#79d4a3",
  codeFunction: "#f2a774",
  codeNumber: "#e7b65a",
  codeType: "#82b6f2",
  codeComment: "#7a778a",
  codePunctuation: "#9c99a8",
};

const dark: Palette = { ...light, ...darkChanges };

export const colors: { light: Palette; dark: Palette } = { light, dark };
