import { describe, expect, it } from "vitest";
import type { LearnDocument } from "@askfolio/core/learn";
import { DICTIONARIES } from "@askfolio/core/locales";
import { documentScope, mixedScope, nextAfter, reportScope, resumeScope, sectionScope, whereOf } from "./scope";

const t = DICTIONARIES.en.learn;

const doc: LearnDocument = {
  id: "d1",
  title: "Guide",
  contentType: "text/markdown",
  sections: [
    { id: "d1:0", title: "Intro", state: "star" },
    { id: "d1:1", title: "Setup", state: "familiar" },
    { id: "d1:2", title: "Usage", state: "learning" },
    { id: "d1:3", title: "FAQ", state: "new" },
  ],
};
const other: LearnDocument = { id: "d2", title: "Notes", contentType: "text/plain", sections: [{ id: "d2:0", title: "All", state: "new" }] };
const docs = [doc, other];

describe("sectionScope", () => {
  it("一节: 名字是节名, 小字是文档名, 带上软状态和给后端的 id", () => {
    expect(sectionScope(doc, "d1:2")).toEqual({
      level: "section",
      name: "Usage",
      detail: "Guide",
      contentType: "text/markdown",
      state: "learning",
      documentId: "d1",
      sectionId: "d1:2",
    });
  });

  it("找不到这一节 (文档刚重新切过节) 时退回第一节", () => {
    expect(sectionScope(doc, "gone").sectionId).toBe("d1:0");
  });
});

describe("resumeScope: 回到没做完的一轮", () => {
  const base = { roundId: "r", answered: 2, total: 10, when: "2026-11-27T00:00:00Z" };

  it("有文档有节 → 那一节; 只有文档 → 整份文档", () => {
    expect(resumeScope(docs, { ...base, level: "section", docId: "d1", sectionId: "d1:3" }, t).sectionId).toBe("d1:3");
    expect(resumeScope(docs, { ...base, level: "document", docId: "d1", sectionId: null }, t)).toEqual(documentScope(doc, t));
  });

  it("一问 / 报告 / 其他 (文档已经删了) → 对应的范围", () => {
    expect(resumeScope(docs, { ...base, level: "question", docId: null, sectionId: null }, t)).toEqual({
      level: "question",
      name: t.scope.fromQuestion,
    });
    expect(resumeScope(docs, { ...base, level: "report", docId: null, sectionId: null }, t)).toEqual(reportScope(t));
    expect(resumeScope(docs, { ...base, level: "section", docId: "deleted", sectionId: "x" }, t)).toEqual(mixedScope(t));
  });
});

describe("nextAfter: 收获页的下一步", () => {
  it("练的是一节: 推荐同一份文档里后面第一个还没熟的节 (跳过熟了的)", () => {
    const next = nextAfter(docs, sectionScope(doc, "d1:0"), t);
    expect(next?.scope.sectionId).toBe("d1:2");
    expect(next?.label).toBe(t.summary.next("Usage"));
  });

  it("后面都熟了 / 是最后一节: 推荐混合练习", () => {
    expect(nextAfter(docs, sectionScope(doc, "d1:3"), t)?.scope).toEqual(mixedScope(t));
  });

  it("刚练完混合练习: 没有下一步", () => {
    expect(nextAfter(docs, mixedScope(t), t)).toBeUndefined();
  });
});

describe("whereOf", () => {
  it("一节出自哪份文档", () => {
    expect(whereOf(docs, "d2:0")).toEqual({ doc: "Notes", section: "All" });
    expect(whereOf(docs, "nope")).toBeUndefined();
  });
});
