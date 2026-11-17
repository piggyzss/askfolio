import { describe, expect, it } from "vitest";
import { learn } from "@/locales/en/learn";
import {
  autoMode,
  documentState,
  isKnown,
  type LearnDocument,
  nextSection,
  nextUp,
  progressText,
  type Section,
  type SectionState,
  unfinishedAt,
} from "./model";

const section = (id: string, state: SectionState): Section => ({ id, title: `S${id}`, state, text: [], keywords: [], minutes: 1 });
const doc = (id: string, states: SectionState[]): LearnDocument =>
  ({ id, title: id, sections: states.map((s, i) => section(String(i), s)) }) as LearnDocument;

describe("软状态", () => {
  it("熟了 = Familiar 或 Gold star", () => {
    expect([isKnown("new"), isKnown("learning"), isKnown("familiar"), isKnown("star")]).toEqual([false, false, true, true]);
  });

  it("一份文档的状态: 全金星 → 金星; 全熟 → 熟了; 练过一些 → 在学; 一节没练 → 新", () => {
    expect(documentState(doc("a", ["star", "star"]))).toBe("star");
    expect(documentState(doc("a", ["star", "familiar"]))).toBe("familiar");
    expect(documentState(doc("a", ["new", "familiar"]))).toBe("learning");
    expect(documentState(doc("a", ["new", "new"]))).toBe("new");
  });

  it("进度写成一句话", () => {
    expect(progressText(doc("a", ["new", "new"]).sections, learn.progress)).toBe("Not started · 2 sections");
    expect(progressText(doc("a", ["star", "familiar", "learning", "new"]).sections, learn.progress)).toBe("2 of 4 sections known · 1 learning");
    expect(progressText(doc("a", ["star", "familiar"]).sections, learn.progress)).toBe("All 2 sections known");
  });
});

describe("自动选题型", () => {
  it("New → 快速检查, Learning → 用自己的话讲, 熟了 → 闪卡; 不知道状态时从最简单的开始", () => {
    expect(autoMode("new")).toBe("quick");
    expect(autoMode("learning")).toBe("explain");
    expect(autoMode("familiar")).toBe("cards");
    expect(autoMode("star")).toBe("cards");
    expect(autoMode(undefined)).toBe("quick");
  });
});

describe("Next up", () => {
  const unfinished = { docId: "a", sectionId: "2", answered: 1, when: "today" };

  it("没做完的那一轮只属于它那一节", () => {
    expect(unfinishedAt(unfinished, "a", "2")).toBe(unfinished);
    expect(unfinishedAt(unfinished, "a", "1")).toBeNull();
    expect(unfinishedAt(null, "a", "2")).toBeNull();
  });

  it("文档里有没做完的一轮 → 它 (Continue)", () => {
    expect(nextSection(doc("a", ["new", "new", "learning"]), unfinished)).toMatchObject({ section: { id: "2" }, resume: true });
  });

  it("否则按顺序第一个还没熟的节, 跳过已经熟了的", () => {
    expect(nextSection(doc("b", ["star", "familiar", "learning", "new"]), unfinished)).toMatchObject({ section: { id: "2" }, resume: false });
  });

  it("都熟了就没有", () => {
    expect(nextSection(doc("b", ["star", "familiar"]), null)).toBeUndefined();
  });

  it("整个知识库: 先还在学的文档, 再没看过的; 有没做完的一轮的文档交给 Continue", () => {
    const docs = [doc("new-doc", ["new"]), doc("a", ["learning", "new", "new"]), doc("learning-doc", ["familiar", "learning"])];
    expect(nextUp(docs, unfinished)?.doc.id).toBe("learning-doc");
    expect(nextUp(docs, null)?.doc.id).toBe("a");
    expect(nextUp([doc("x", ["star"])], null)).toBeUndefined();
  });
});
