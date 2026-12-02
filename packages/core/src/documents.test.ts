import { describe, expect, it } from "vitest";
import type { Document } from "./api";
import { documentCounts, failureReason, groupDocuments, libraryBlocker, onboardingStep, statusKey, summarizeDocuments } from "./documents";

const doc = (status: Document["status"], chunks?: number) =>
  ({ status, stats: chunks === undefined ? null : { chars: 10, parents: 1, chunks } }) as unknown as Document;

describe("documentCounts / summarizeDocuments", () => {
  const docs = [doc("ready", 10), doc("ready", 5), doc("processing"), doc("failed")];

  it("块数只算处理完的文档", () => {
    expect(documentCounts(docs)).toEqual({ total: 4, ready: 2, chunks: 15 });
  });

  it("排队或处理中算 in flight (页面据此轮询); 失败的不算", () => {
    expect(summarizeDocuments(docs)).toEqual({ total: 4, ready: 2, inFlight: true });
    expect(summarizeDocuments([doc("ready", 1), doc("failed")]).inFlight).toBe(false);
  });
});

describe("libraryBlocker", () => {
  it("有已就绪的就能问; 否则分空的 / 处理中 / 都失败", () => {
    expect(libraryBlocker({ total: 3, ready: 1, inFlight: true })).toBeNull();
    expect(libraryBlocker({ total: 0, ready: 0, inFlight: false })).toBe("empty");
    expect(libraryBlocker({ total: 2, ready: 0, inFlight: true })).toBe("indexing");
    expect(libraryBlocker({ total: 2, ready: 0, inFlight: false })).toBe("failed");
  });
});

describe("failureReason", () => {
  const f = (error: string | null, error_code: string | null = null) => failureReason({ error, error_code, error_details: null } as never);
  it("有错误码用错误码; 常见的两种换成人话; 其余照原样", () => {
    expect(f("x", "4130101").kind).toBe("limit");
    expect(f("PDF has no text layer")).toEqual({ kind: "noText" });
    expect(f("The file is missing from storage")).toEqual({ kind: "missing" });
    expect(f("boom")).toEqual({ kind: "other", error: "boom" });
  });
});

describe("groupDocuments", () => {
  const docs = [doc("ready"), doc("failed"), doc("processing")];
  it("失败的单独一组放最上面; 公共资源库不分组", () => {
    expect(groupDocuments(docs)).toEqual({ failed: [docs[1]], rest: [docs[0], docs[2]] });
    expect(groupDocuments(docs, { catalog: true })).toEqual({ failed: [], rest: docs });
  });
});

describe("statusKey / onboardingStep", () => {
  it("指纹和顺序无关", () => {
    expect(statusKey([{ id: "b", status: "ready" }, { id: "a", status: "failed" }] as never)).toBe("a:failed,b:ready");
  });
  it("上手阶段", () => {
    expect(onboardingStep([])).toBe(0);
    expect(onboardingStep([{ document_count: 0 }])).toBe(1);
    expect(onboardingStep([{ document_count: 0 }, { document_count: 2 }])).toBeNull();
  });
});
