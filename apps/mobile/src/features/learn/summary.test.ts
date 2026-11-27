import type { KnowledgeBase, LearnOverview } from "@askfolio/core/api";
import { describe, expect, it } from "vitest";
import { heroFor } from "../home/home-model";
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

describe("home hero (what to do next in the current library)", () => {
  it("an unfinished round comes first", () => {
    const u = { round_id: "r", level: "section", document_id: "d1", section_id: "d1:0", answered: 3, total: 10, updated_at: "2026-11-18T10:00:00Z" } as const;
    const hero = heroFor(summarize(kb("a"), overview(["learning", "review", "new"], u)));
    expect(hero?.kind).toBe("continue");
    expect(hero?.kind === "continue" && [hero.section?.title, hero.unfinished.answered]).toEqual(["S0", 3]);
  });

  it("an unfinished round from a study report can be resumed too (adaptive, no fixed section)", () => {
    const u = { round_id: "r", level: "report", document_id: null, section_id: null, answered: 2, total: 10, updated_at: "2026-11-22T10:00:00Z" } as const;
    const hero = heroFor(summarize(kb("a"), overview(["learning", "new"], u)));
    expect(hero?.kind === "continue" && [hero.unfinished.level, hero.unfinished.roundId]).toEqual(["report", "r"]);
  });

  it("otherwise the next section; nothing when everything is known", () => {
    const next = heroFor(summarize(kb("a"), overview(["familiar", "review"])));
    expect(next?.kind === "next" && next.section.title).toBe("S1");
    expect(heroFor(summarize(kb("a"), overview(["star", "familiar"])))).toBeNull();
  });
});
