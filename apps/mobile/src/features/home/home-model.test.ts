import type { KnowledgeBase, LearnOverview } from "@askfolio/core/api";
import { describe, expect, it } from "vitest";
import { buildHome, summarize } from "./home-model";

const kb = (id: string): KnowledgeBase => ({ id, owner_id: "u", name: id, description: "", visibility: "private", document_count: 1, created_at: "2026-11-18T00:00:00Z" });
const overview = (states: string[], unfinished: LearnOverview["unfinished"] = null): LearnOverview =>
  ({
    documents: [{ id: "d1", title: "Doc", content_type: "text/markdown", sections: states.map((state, i) => ({ id: `d1:${i}`, title: `S${i}`, state })) }],
    unfinished,
    preference: "auto",
  }) as unknown as LearnOverview;

describe("learn home", () => {
  it("counts known sections per library", () => {
    const lib = summarize(kb("a"), overview(["star", "familiar", "learning", "new"]));
    expect([lib.known, lib.total, lib.state]).toEqual([2, 4, "learning"]);
  });

  it("next up prefers a library that is still being learned", () => {
    const fresh = summarize(kb("fresh"), overview(["new", "new"]));
    const going = summarize(kb("going"), overview(["familiar", "review"]));
    const home = buildHome([fresh, going]);
    expect(home.next?.library.kb.id).toBe("going");
    expect(home.next?.section.title).toBe("S1");
  });

  it("status counts unfinished rounds, sections to review and not started", () => {
    const u = { round_id: "r", level: "section", document_id: "d1", section_id: "d1:0", answered: 3, updated_at: "2026-11-18T10:00:00Z" } as const;
    const home = buildHome([summarize(kb("a"), overview(["learning", "review", "new"], u))]);
    expect(home.counts).toEqual({ unfinished: 1, review: 1, fresh: 1 });
    expect(home.unfinished?.section?.title).toBe("S0");
    expect(home.unfinished?.unfinished.answered).toBe(3);
  });

  it("all known: no next up, nothing to count", () => {
    const home = buildHome([summarize(kb("a"), overview(["star", "familiar"]))]);
    expect(home.next).toBeNull();
    expect(home.counts).toEqual({ unfinished: 0, review: 0, fresh: 0 });
  });
});
