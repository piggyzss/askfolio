/**
 * 一个知识库的学习概况 (纯函数, 有单元测试 summary.test.ts): 后端的学习总览 → 掌握了几节, 一共几节,
 * 知识库这一层的状态, 没做完的一轮. 规则用 @askfolio/core/learn (和网页同一套).
 * 学习模块自己的数据 (features/learn/store.ts) 取到学习总览后用它算.
 */

import type { KnowledgeBase, LearnOverview } from "@askfolio/core/api";
import { documentState, fromOverview, isKnown, type LearnDocument, type SectionState, type TypePreference, type Unfinished } from "@askfolio/core/learn";

export type Library = {
  kb: KnowledgeBase;
  documents: LearnDocument[];
  unfinished: Unfinished;
  known: number;
  total: number;
  state: SectionState;
  /** 题型设置 (自动 / 总是某一种), 每个人一份, 所有知识库通用 */
  preference: TypePreference;
};

export function summarize(kb: KnowledgeBase, overview: LearnOverview): Library {
  // 没做完的一轮也包括从学习报告开的自适应的一轮
  const { documents, unfinished, preference } = fromOverview(overview);
  const sections = documents.flatMap((d) => d.sections);
  const known = sections.filter((s) => isKnown(s.state)).length;
  // 知识库这一层的状态: 和网页的文档状态同一条规则, 把所有节合成一份 "文档" 来算
  const state = sections.length ? documentState({ id: kb.id, title: kb.name, contentType: "", sections }) : "new";
  return { kb, documents, unfinished, known, total: sections.length, state, preference };
}
