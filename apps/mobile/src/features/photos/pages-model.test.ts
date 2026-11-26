import { describe, expect, it } from "vitest";
import { confirmable, MAX_PARALLEL, move, nextToRead, type Page } from "./pages-model";

const page = (key: string, status: Page["status"], text = ""): Page => ({ key, uri: `file:///${key}.jpg`, status, text });

describe("photo pages", () => {
  it("reads at most two pages at a time, in order", () => {
    expect(MAX_PARALLEL).toBe(2);
    expect(nextToRead([page("a", "waiting"), page("b", "waiting"), page("c", "waiting")]).map((p) => p.key)).toEqual(["a", "b"]);
    expect(nextToRead([page("a", "reading"), page("b", "waiting"), page("c", "waiting")]).map((p) => p.key)).toEqual(["b"]);
    expect(nextToRead([page("a", "reading"), page("b", "reading"), page("c", "waiting")])).toEqual([]);
  });

  it("can confirm once nothing is still being read; empty and failed pages are left out", () => {
    const ps = [page("a", "done", "text"), page("b", "done", "  "), page("c", "failed")];
    expect(confirmable(ps)).toMatchObject({ skipped: 1, busy: false });
    expect(confirmable(ps).ready.map((p) => p.key)).toEqual(["a"]);
    expect(confirmable([...ps, page("d", "reading")]).busy).toBe(true);
  });

  it("moves a page up or down, not past the ends", () => {
    const ps = [page("a", "done"), page("b", "done"), page("c", "done")];
    expect(move(ps, "b", -1).map((p) => p.key)).toEqual(["b", "a", "c"]);
    expect(move(ps, "c", 1)).toBe(ps);
  });
});
