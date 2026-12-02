import { describe, expect, it } from "vitest";
import type { LearnSectionDetail } from "../api";
import { learn } from "../locales/en/learn";
import {
  CELEBRATIONS,
  documentState,
  isPerfectRound,
  pickCelebration,
  practiceOrder,
  isKnown,
  type LearnDocument,
  nextSection,
  nextUp,
  progressText,
  reportHeadline,
  type Section,
  type SectionState,
  stateReason,
  unfinishedAt,
} from "./model";

const section = (id: string, state: SectionState): Section => ({ id, title: `S${id}`, state });
const doc = (id: string, states: SectionState[]): LearnDocument =>
  ({ id, title: id, sections: states.map((s, i) => section(String(i), s)) }) as LearnDocument;

describe("软状态", () => {
  it("熟了 = Familiar 或 Gold star", () => {
    expect([isKnown("new"), isKnown("learning"), isKnown("familiar"), isKnown("star")]).toEqual([false, false, true, true]);
  });

  it("一份文档的状态: 全已掌握 → 已掌握; 全熟 → 熟了; 练过一些 → 在学; 一节没练 → 新", () => {
    expect(documentState(doc("a", ["star", "star"]))).toBe("star");
    expect(documentState(doc("a", ["star", "familiar"]))).toBe("familiar");
    expect(documentState(doc("a", ["new", "familiar"]))).toBe("learning");
    expect(documentState(doc("a", ["new", "new"]))).toBe("new");
  });

  it("进度写成一句话", () => {
    expect(progressText(doc("a", ["new", "new"]).sections, learn.progress)).toBe("Not started · 2 sections");
    expect(progressText(doc("a", ["star", "familiar", "review", "learning", "new"]).sections, learn.progress)).toBe(
      "2 of 5 sections known · 1 need review",
    );
    expect(progressText(doc("a", ["learning", "new"]).sections, learn.progress)).toBe("0 of 2 sections known");
    expect(progressText(doc("a", ["star", "familiar"]).sections, learn.progress)).toBe("All 2 sections known");
  });
});


describe("Next up", () => {
  const unfinished = { roundId: "r1", level: "section" as const, docId: "a", sectionId: "2", answered: 1, total: 10, when: "2026-11-17T00:00:00Z" };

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

describe("状态的依据", () => {
  const past = (round: string, right: boolean, day: string): LearnSectionDetail["past"][number] => ({
    round_id: round,
    right,
    answered_at: day,
    prompt: "",
    kind: "choice",
    explanation: "",
    sources: [],
  });
  const day = (iso: string) => iso.slice(5, 10);

  it("按最近一轮算: 对了几道, 哪天", () => {
    const rows = [past("r2", true, "2026-11-14"), past("r2", false, "2026-11-14"), past("r1", true, "2026-11-09")];
    expect(stateReason("review", rows, learn.drawer.reason, day)).toBe("1 of 2 right last time · 11-14");
    expect(stateReason("learning", rows, learn.drawer.reason, day)).toBe("In progress · 1 of 2 right so far");
    const clean = Array.from({ length: 5 }, () => past("r2", true, "2026-11-14"));
    expect(stateReason("star", clean, learn.drawer.reason, day)).toBe("All 5 right last time · 11-14");
    expect(stateReason("new", [], learn.drawer.reason, day)).toBe("Not practiced yet");
  });

});

describe("perfect-round easter egg", () => {
  it("only when every question was right", () => {
    expect(isPerfectRound({ right: 10, total: 10 })).toBe(true);
    expect(isPerfectRound({ right: 9, total: 10 })).toBe(false);
    expect(isPerfectRound({ right: 0, total: 0 })).toBe(false);
    expect(isPerfectRound(null)).toBe(false);
  });
  it("picks one of the scenes, edges included", () => {
    expect(pickCelebration(() => 0)).toBe(CELEBRATIONS[0]);
    expect(pickCelebration(() => 0.9999)).toBe(CELEBRATIONS[CELEBRATIONS.length - 1]);
    expect(pickCelebration(() => 1)).toBe(CELEBRATIONS[CELEBRATIONS.length - 1]);
  });
});

describe("practice order of the learn tab's document list", () => {
  it("puts documents in progress first, then new ones, then known ones, then gold stars", () => {
    const docs = [doc("star", ["star"]), doc("new", ["new", "new"]), doc("familiar", ["familiar", "star"]), doc("learning", ["familiar", "new"])];
    expect(practiceOrder(docs).map((d) => d.id)).toEqual(["learning", "new", "familiar", "star"]);
  });
  it("keeps the upload order within the same group", () => {
    const docs = [doc("a", ["new"]), doc("b", ["new"]), doc("c", ["new"])];
    expect(practiceOrder(docs).map((d) => d.id)).toEqual(["a", "b", "c"]);
  });
});

describe("学习报告的大字结论", () => {
  const h = learn.report.headline;
  it("比上一份多掌握了几节: 说多了几节", () => {
    expect(reportHeadline({ known: 7, sections_total: 20, previous: { known: 3 } }, h)).toEqual({ text: h.more(4), gained: 4 });
  });
  it("没有上一份或没进步: 说掌握了几节", () => {
    expect(reportHeadline({ known: 7, sections_total: 20, previous: null }, h).text).toBe(h.known(7, 20));
    expect(reportHeadline({ known: 7, sections_total: 20, previous: { known: 9 } }, h)).toEqual({ text: h.known(7, 20), gained: -2 });
  });
  it("一节都没掌握: 从第一节开始", () => {
    expect(reportHeadline({ known: 0, sections_total: 20 }, h).text).toBe(h.start);
  });
});
