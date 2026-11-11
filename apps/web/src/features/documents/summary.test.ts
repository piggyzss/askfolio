import { describe, expect, it } from "vitest";
import type { Document } from "@/lib/api/client";
import { documentCounts, summarizeDocuments } from "./summary";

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
