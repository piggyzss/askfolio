/**
 * 学习首页的规则 (纯函数, 有单元测试 home-model.test.ts): 用 @askfolio/core/learn 的规则 (和网页同一套) 算出
 *   next        下一节: 先看还在学的知识库, 规则同网页的 Next up
 *   unfinished  没做完的一轮 (最近的那个)
 *   libraries   每个知识库熟悉了多少 (熟悉 + 金星的节数 / 总节数)
 *   counts      顶部那句状态: 几节没做完, 几节待巩固, 几节还没开始
 */

import type { KnowledgeBase, LearnOverview } from "@askfolio/core/api";
import { documentState, fromOverview, isKnown, type LearnDocument, nextUp, type Section, type SectionState, type Unfinished } from "@askfolio/core/learn";

export type Library = { kb: KnowledgeBase; documents: LearnDocument[]; unfinished: Unfinished; known: number; total: number; state: SectionState };

export type LearnHome = {
  libraries: Library[];
  next: { library: Library; doc: LearnDocument; section: Section } | null;
  unfinished: { library: Library; doc: LearnDocument | undefined; section: Section | undefined; unfinished: NonNullable<Unfinished> } | null;
  counts: { unfinished: number; review: number; fresh: number };
};

export function summarize(kb: KnowledgeBase, overview: LearnOverview): Library {
  const { documents, unfinished } = fromOverview(overview);
  const sections = documents.flatMap((d) => d.sections);
  const known = sections.filter((s) => isKnown(s.state)).length;
  // 知识库这一层的状态: 和网页的文档状态同一条规则, 把所有节合成一份 "文档" 来算
  const state = sections.length ? documentState({ id: kb.id, title: kb.name, contentType: "", sections }) : "new";
  return { kb, documents, unfinished, known, total: sections.length, state };
}

export function buildHome(libraries: Library[]): LearnHome {
  const ordered = [...libraries].sort((a, b) => (a.state === "learning" ? -1 : 0) - (b.state === "learning" ? -1 : 0));
  let next: LearnHome["next"] = null;
  for (const library of ordered) {
    const found = nextUp(library.documents, library.unfinished);
    if (found) {
      next = { library, ...found };
      break;
    }
  }
  const withUnfinished = libraries
    .filter((l) => l.unfinished)
    .sort((a, b) => (b.unfinished!.when > a.unfinished!.when ? 1 : -1));
  const latest = withUnfinished[0];
  const unfinished = latest
    ? (() => {
        const u = latest.unfinished!;
        const doc = latest.documents.find((d) => d.id === u.docId);
        return { library: latest, doc, section: doc?.sections.find((s) => s.id === u.sectionId), unfinished: u };
      })()
    : null;
  const sections = libraries.flatMap((l) => l.documents.flatMap((d) => d.sections));
  const review = sections.filter((s) => s.state === "review").length;
  const fresh = sections.filter((s) => s.state === "new").length;
  return { libraries, next, unfinished, counts: { unfinished: withUnfinished.length, review, fresh } };
}

