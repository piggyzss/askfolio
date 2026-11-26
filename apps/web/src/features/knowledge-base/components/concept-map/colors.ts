/**
 * 图谱的配色: 用插画色 (art-* token, 和手机端方块同一套), 浅色 / 深色模式跟着 token 变.
 */

const ART = ["lilac", "sky", "mint", "peach", "butter", "coral"];
const art = (i: number) => ART[((i % ART.length) + ART.length) % ART.length];

/** 第 i 个领域的卡片底色: 插画色混进白底 (和手机端方块的 tint 一样淡) */
export const areaTint = (i: number) => `color-mix(in srgb, var(--color-art-${art(i)}) 24%, var(--color-surface))`;
/** 第 i 个领域的圆点 / 星团里的点 */
export const areaDot = (i: number) => `var(--color-art-${art(i)})`;

/** 第 i 份文档的小色块: 插画色加深一点 (和领域的浅底色区分开) */
const DOC_ART = ["lilac", "peach", "sky", "mint", "coral", "butter"];
export const docColor = (i: number) => `color-mix(in srgb, var(--color-art-${DOC_ART[i % DOC_ART.length]}) 70%, var(--color-ink))`;

/** 第一版 (整理失败、退回时) 的图: 每组一种插画色 */
export const legacyColor = (i: number) => `var(--color-art-${["lilac", "sky", "peach", "mint", "butter", "coral"][i % 6]})`;
