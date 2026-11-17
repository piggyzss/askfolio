/**
 * Learn 的数据形状和规则 (纯函数, 不依赖假数据): 章节的软状态, Next up, 自动选题型, 没做完的一轮.
 * 换成真数据 (LangGraph + 接口) 时这里不变, 只换 mock.ts; 规则有单元测试 (model.test.ts).
 * 产品上为什么这样定, 见 docs/ideas/learning-loop.md 和 docs/product/design-log.md.
 */

/**
 * 章节的软状态, 四档, 不打分 (规则只看最近一两次, 不算比例):
 *   new       一次都没练过                                  灰
 *   learning  练过, 但最近一次没全对                          天蓝
 *   familiar  最近一次全对                                    绿
 *   star      最近两次都全对 (而且不在同一天) - "Gold star"     金色 + 小星星
 */
export type SectionState = "new" | "learning" | "familiar" | "star";

/** 算 "熟了" 的两档: Next up 和混合练习都跳过它们 */
export const isKnown = (state: SectionState) => state === "familiar" || state === "star";

/**
 * 学习单位: 文档 → 章节 (见 docs/ideas/learning-loop.md 第三节).
 * 章节: Markdown / Word 直接用前一两级标题; PDF / 纯文本没有标题时由模型切节起名 (对应原文的一段, 连续不重叠).
 * 每份文档 5–12 节; 太短的文档不分节, 整份算一节.
 */
export type Section = {
  id: string;
  title: string;
  state: SectionState;
  /** 这一节的原文 (按段; 抽屉里默认只露第一段 - 直接截原文, 不是模型写的). 假数据; 以后按这一节的字符区间从文档里取 */
  text: string[];
  /** 这一节特有的词 (零成本: 关键词分词 + 这一节里多、别的节里少) */
  keywords: string[];
  /** 大概几分钟读完 (PDF 以后可以换成 "pages 3–5") */
  minutes: number;
};

/** 章节抽屉 "Your past questions" 的一条: 答过的题, 对不对, 哪天, 什么题型 */
export type PastQuestion = { prompt: string; right: boolean; date: string; mode: Mode };
export type LearnDocument = {
  id: string;
  /** 文档里的第一个大标题, 没有才用文件名 */
  title: string;
  contentType: string;
  sections: Section[];
};

/** 一份文档的软状态: 每节都是金星 → 金星; 都熟了 → 很熟了; 有练过的 → 还在学; 一节都没练过 → 没看过 */
export function documentState(doc: LearnDocument): SectionState {
  if (doc.sections.every((s) => s.state === "star")) return "star";
  if (doc.sections.every((s) => isKnown(s.state))) return "familiar";
  if (doc.sections.some((s) => s.state !== "new")) return "learning";
  return "new";
}

/** 讲解的出处: 文件名 + 原文里的一句 (highlight 是这句里要标亮的那一段) */
export type Source = { name: string; before: string; highlight: string; after: string };

type Base = {
  id: string;
  /** 答对后的收获 (一轮结束时列出来) */
  takeaway: string;
  /** 讲解: 带 [n] 角标, n 对应 sources 的序号 (从 1 开始) */
  explanation: string;
  sources: Source[];
  /** 这道题出自哪份文档的哪一节 (混合练习时每道题上标出来) */
  from: { doc: string; section: string };
};

/** 快速检查: 选择题. 出题时就带着答案, 判对错不用调模型 */
export type ChoiceQuestion = Base & { kind: "choice"; prompt: string; choices: string[]; answer: number };

/** 用自己的话讲: 模型对照原文批改; 漏了要点就追问一次 */
export type ExplainQuestion = Base & {
  kind: "explain";
  prompt: string;
  /** 假批改的结果: 讲到了什么, 漏了什么, 追问 */
  covered: string;
  missing: string;
  followUp: string;
};

/** 闪卡: 正面一个问题 / 概念, 翻过来是答案; 自己说记得怎么样, 不判对错 */
export type FlashCard = Base & { kind: "card"; front: string; back: string };

export type Question = ChoiceQuestion | ExplainQuestion | FlashCard;
export type Mode = "quick" | "explain" | "cards";

/** 一轮的题数: 10 题 (够练出一点感觉, 又不会太累; 假数据的题库每种只有 3 道, 循环出). 以后由出题节点决定 */
export const ROUND_LENGTH = 10;

/**
 * 题型由系统按这一节的掌握程度安排 (先认出来, 再说出来, 最后快速巩固), 一轮开始前就定好、一轮里不能换:
 *   New → 快速检查 (选择题, 门槛最低)   Learning → 用自己的话讲 (从认得到说得出)   熟了 → 闪卡 (巩固)
 * 用户也可以在 Learn 首页角落固定一种 (TypePreference)
 */
export function autoMode(state: SectionState | undefined): Mode {
  if (state === "learning") return "explain";
  if (state === "familiar" || state === "star") return "cards";
  return "quick";
}

/** 首页角落的设置: 自动 (默认) 或者总是用某一种 */
export type TypePreference = "auto" | Mode;

export type Unfinished = { docId: string; sectionId: string; answered: number; when: string } | null;

/** 没做完的那一轮是不是就在这一节 (是就返回它: Continue 要知道答到第几题) */
export function unfinishedAt(unfinished: Unfinished, docId: string, sectionId: string): Unfinished {
  return unfinished && unfinished.docId === docId && unfinished.sectionId === sectionId ? unfinished : null;
}

/**
 * 一份文档里 "下一节" (Next up 的规则, 简单两条, 见 docs/ideas/learning-loop.md):
 *   1. 这份文档里有没做完的一轮 → 那一节 (Continue)
 *   2. 否则按文档顺序第一个还没熟的节 (New 或 Learning)
 * 都熟了就没有 (undefined). 不看答对比例, 不看时间: 练薄弱处交给混合练习
 */
export function nextSection(doc: LearnDocument, unfinished: Unfinished): { section: Section; resume: boolean } | undefined {
  if (unfinished && unfinished.docId === doc.id) {
    const section = doc.sections.find((s) => s.id === unfinished.sectionId);
    if (section) return { section, resume: true };
  }
  const section = doc.sections.find((s) => !isKnown(s.state));
  return section && { section, resume: false };
}

/**
 * 首页的 Next up: 同一条规则, 范围是整个知识库. 先还在学的文档, 再没看过的;
 * 跳过没做完的那一轮 (它在 Continue 里, 有它时首页的主角就是 Continue)
 */
export function nextUp(docs: LearnDocument[], unfinished: Unfinished): { doc: LearnDocument; section: Section } | undefined {
  const order: SectionState[] = ["learning", "new"];
  for (const doc of [...docs].sort((a, b) => order.indexOf(documentState(a)) - order.indexOf(documentState(b)))) {
    const next = nextSection(doc, unfinished);
    if (next && !next.resume) return { doc, section: next.section };
  }
  return undefined;
}

/** 进度那句话的文案 (从 locales 的 learn.progress 传进来, 这里不依赖语言) */
export type ProgressCopy = {
  all: (n: number) => string;
  notStarted: (n: number) => string;
  some: (known: number, n: number, learning: number) => string;
};

/** 进度写成一句话: Not started · 9 sections / 5 of 12 sections known · 3 learning / All 6 sections known */
export function progressText(sections: Section[], copy: ProgressCopy): string {
  const known = sections.filter((s) => isKnown(s.state)).length;
  const learning = sections.filter((s) => s.state === "learning").length;
  const n = sections.length;
  if (known === n) return copy.all(n);
  if (known === 0 && learning === 0) return copy.notStarted(n);
  return copy.some(known, n, learning);
}
