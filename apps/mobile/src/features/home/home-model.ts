/**
 * 学习首页紫色大方块的规则 (纯函数, 有单元测试 home-model.test.ts): 当前知识库下一步做什么
 * (学习页只看当前这一个知识库).
 *   unfinished  没做完的一轮: 有就「继续」
 *   next        否则下一节: 规则同网页的 Next up (@askfolio/core/learn 的 nextUp)
 */

import { type LearnDocument, nextUp, type Section, type Unfinished } from "@askfolio/core/learn";
import type { Library } from "@/features/libraries/summary";

export type HomeHero =
  | { kind: "continue"; library: Library; doc: LearnDocument | undefined; section: Section | undefined; unfinished: NonNullable<Unfinished> }
  | { kind: "next"; library: Library; doc: LearnDocument; section: Section }
  | null;

export function heroFor(library: Library): HomeHero {
  const u = library.unfinished;
  if (u) {
    const doc = library.documents.find((d) => d.id === u.docId);
    return { kind: "continue", library, doc, section: doc?.sections.find((s) => s.id === u.sectionId), unfinished: u };
  }
  const found = nextUp(library.documents, null);
  return found ? { kind: "next", library, ...found } : null;
}
