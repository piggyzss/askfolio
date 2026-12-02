import type { KnowledgeBase, LearnOverview } from "@askfolio/core/api";
import { describe, expect, it } from "vitest";
import { summarize } from "./summary";

const kb = (id: string): KnowledgeBase => ({ id, owner_id: "u", name: id, description: "", visibility: "private", document_count: 1, created_at: "2026-11-18T00:00:00Z" });
const overview = (states: string[], unfinished: LearnOverview["unfinished"] = null): LearnOverview =>
  ({
    documents: [{ id: "d1", title: "Doc", content_type: "text/markdown", sections: states.map((state, i) => ({ id: `d1:${i}`, title: `S${i}`, state })) }],
    unfinished,
    preference: "auto",
  }) as unknown as LearnOverview;

describe("library summary", () => {
  it("counts known sections and the library-level state", () => {
    const lib = summarize(kb("a"), overview(["star", "familiar", "learning", "new"]));
    expect([lib.known, lib.total, lib.state]).toEqual([2, 4, "learning"]);
  });
});
