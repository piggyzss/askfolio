/** Learn 里几处共用的文字规则: 章节编号, 按钮文字, 出处原文的清洗 */

import type { Dictionary } from "@askfolio/core/locales";
import { isDone, ROUND_LENGTH, type SectionState } from "@askfolio/core/learn";

/** 章节编号: 01, 02... 目录, Next up, 抽屉里都用它, 才对得上是哪一节 */
export const sectionNumber = (index: number) => String(index + 1).padStart(2, "0");

/** 回到没做完的那一轮的按钮文字: Continue · 2/10 */
export const continueLabel = (t: Dictionary["learn"], answered: number) => t.continueAt(answered + 1, ROUND_LENGTH);

/** 练一节的按钮文字: 做完过一轮的节是 "Try again", 没做过的用调用处给的 (Practice / Start) */
export const againLabel = (t: Dictionary["learn"], state: SectionState, otherwise: string) => (isDone(state) ? t.tryAgain : otherwise);

// 引用转纯文字 (去掉 #、**、`): 规则在共享包, 知识点图谱的出处也用
export { plainQuote } from "@askfolio/core/citations";
