import { describe, expect, it } from "vitest";
import type { LearnSectionDetail } from "../api";
import { learn } from "../locales/en/learn";
import {
  accuracyPercent,
  againLabel,
  CELEBRATIONS,
  continueLabel,
  goalsResult,
  hasDueReviews,
  isLastQuestion,
  learnDocumentList,
  learnHero,
  libraryMood,
  libraryStatus,
  milestoneText,
  reportFigures,
  reviewDueFor,
  reviewTally,
  roundOutcome,
  sectionNumber,
  type Unfinished,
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

describe("学习首页的主角大卡片", () => {
  const u = (over: Partial<NonNullable<Unfinished>>): Unfinished => ({
    roundId: "r",
    level: "section",
    docId: "a",
    sectionId: "1",
    answered: 2,
    total: 10,
    when: "2026-12-01T00:00:00Z",
    ...over,
  });
  const docs = [doc("a", ["star", "learning"]), doc("b", ["new"])];

  it("没做完的一节还在: 接着做", () => {
    expect(learnHero(docs, u({}))).toMatchObject({ kind: "resume", doc: { id: "a" }, section: { id: "1" } });
  });
  it("没做完的那一节已经删了: 当没有, 去下一节", () => {
    expect(learnHero(docs, u({ docId: "gone" }))).toMatchObject({ kind: "next", doc: { id: "a" }, section: { id: "1" } });
  });
  it("混合 / 按报告的一轮没有「哪一节」: 直接回到那一轮", () => {
    expect(learnHero(docs, u({ level: "report", docId: null, sectionId: null }))).toMatchObject({ kind: "resume", doc: undefined });
  });
  it("下一节做完过一轮: again", () => {
    expect(learnHero([doc("a", ["star", "review"])], null)).toMatchObject({ kind: "next", again: true });
    expect(learnHero([doc("a", ["new"])], null)).toMatchObject({ kind: "next", again: false });
  });
  it("都熟了是混合练习; 一节都没有就不放", () => {
    expect(learnHero([doc("a", ["star", "familiar"])], null)).toEqual({ kind: "caughtUp" });
    expect(learnHero([doc("a", [])], null)).toEqual({ kind: "none" });
  });
});

describe("Learn 的文字规则", () => {
  it("章节编号两位数, 从 01 开始", () => {
    expect(sectionNumber(0)).toBe("01");
    expect(sectionNumber(11)).toBe("12");
  });
  it("做完过一轮才写「再练一次」, 只练了几题 (learning) 不算", () => {
    expect(againLabel(learn, "review", "Start")).toBe(learn.tryAgain);
    expect(againLabel(learn, "learning", "Start")).toBe("Start");
    expect(continueLabel(learn, { answered: 2, total: 10 })).toBe(learn.continueAt(3, 10));
  });
});

describe("学习报告里程序算的数", () => {
  const counts = { star: 2, familiar: 1, learning: 0, review: 1, new: 1 };
  it("答对率、和上次比、分段进度条", () => {
    const f = reportFigures({ right: 7, answers: 9, practiced: 4, known: 3, sections_total: 5, counts, previous: { practiced: 2, known: 1 } });
    expect(f.percent).toBe(78);
    expect(f.delta).toEqual({ practiced: 2, known: 2 });
    expect(f.nothingYet).toBe(false);
    expect(f.segments).toEqual(["star", "star", "familiar", "review", "new"]);
  });
  it("一道都没答: 答对率 0, 指一下下一步", () => {
    expect(accuracyPercent(0, 0)).toBe(0);
    expect(reportFigures({ right: 0, answers: 0, practiced: 0, known: 0, sections_total: 5, counts, previous: null })).toMatchObject({ delta: null, nothingYet: true });
  });
});

describe("知识库卡片上的一句「学到哪了」", () => {
  it("和主角卡片同一条规则", () => {
    expect(libraryStatus([doc("a", ["new", "new"])], null)).toEqual({ kind: "notStarted" });
    expect(libraryStatus([doc("a", ["star", "new"])], null)).toMatchObject({ kind: "next", section: { id: "1" } });
    expect(libraryStatus([doc("a", ["star", "familiar"])], null)).toEqual({ kind: "caughtUp" });
    expect(libraryStatus([doc("a", [])], null)).toBeNull();
    const u = { roundId: "r", level: "mixed", docId: null, sectionId: null, answered: 3, total: 10, when: "" } as const;
    expect(libraryStatus([doc("a", ["new"])], u)).toEqual({ kind: "resume", at: 4, total: 10 });
  });
  it("Folio 的表情", () => {
    expect(libraryMood(doc("a", ["star", "star"]).sections)).toBe("wow");
    expect(libraryMood(doc("a", ["new", "review"]).sections)).toBe("happy");
    expect(libraryMood(doc("a", ["new"]).sections)).toBe("calm");
  });
});

describe("学习页的文档列表", () => {
  it("去掉没有节的, 最该练的在前", () => {
    const docs = [doc("star", ["star"]), doc("empty", []), doc("learning", ["familiar", "new"])];
    expect(learnDocumentList(docs).map((d) => d.id)).toEqual(["learning", "star"]);
  });
});

describe("一轮里的小规则", () => {
  it("今天要复习: 有到期的才显示", () => {
    expect(hasDueReviews({ due_total: 3 })).toBe(true);
    expect(hasDueReviews({ due_total: 0 })).toBe(false);
    expect(hasDueReviews(null)).toBe(false);
  });
  it("最后一题: 自适应的一轮没有", () => {
    expect(isLastQuestion({ mode: "fixed", index: 9, total: 10 })).toBe(true);
    expect(isLastQuestion({ mode: "adaptive", index: 9, total: 10 })).toBe(false);
  });
  it("自适应一轮的目标结果", () => {
    expect(goalsResult([])).toBeNull();
    expect(goalsResult([{ status: "known", title: "A" }, { status: "practicing", title: "B" }])).toEqual({ known: 1, total: 2, later: ["B"] });
  });
  it("里程碑的标题和说明", () => {
    const m = { kind: "days", count: 30, stats: { sections_mastered: 4 } } as never;
    expect(milestoneText(m, learn.milestone)).toEqual({ title: learn.milestone.title.days(30), line: learn.milestone.line.days });
  });
});

describe("一轮结束的结果卡", () => {
  it("升了 / 没变 / 退了, 带下一档的门槛", () => {
    expect(roundOutcome("learning", "familiar")).toEqual({ kind: "up", before: "learning", after: "familiar", next: "star" });
    expect(roundOutcome("review", "learning")).toMatchObject({ kind: "same", next: "familiar" });
    expect(roundOutcome("familiar", "review")).toMatchObject({ kind: "down" });
    expect(roundOutcome("star", "star")).toMatchObject({ kind: "same", next: "keep" });
  });
  it("不知道开始前 / 练的不是一节", () => {
    expect(roundOutcome(undefined, "familiar")).toEqual({ kind: "now", after: "familiar", next: "star" });
    expect(roundOutcome("learning", null)).toEqual({ kind: "none" });
  });
});

describe("复习", () => {
  const today = { due_total: 12, minutes: 6, by_kb: [{ kb_id: "a", due: 8 }, { kb_id: "b", due: 4 }] };
  it("一个知识库今天到期几张, 分到的分钟", () => {
    expect(reviewDueFor(today, "a")).toEqual({ due: 8, minutes: 4 });
    expect(reviewDueFor(today, "c")).toBeNull();
    expect(reviewDueFor(null, "a")).toBeNull();
  });
  it("复习完的小结", () => {
    const o = [
      { rating: "good", next_due: "2026-12-10T00:00:00Z" },
      { rating: "again", next_due: "2026-12-03T00:10:00Z" },
      { rating: "easy", next_due: "2026-12-06T00:00:00Z" },
    ];
    expect(reviewTally(o)).toEqual({ remembered: 2, forgot: 1, nextDue: "2026-12-06T00:00:00Z" });
  });
});
