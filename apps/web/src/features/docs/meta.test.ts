import { describe, expect, it } from "vitest";
import type { Features } from "@/lib/features";
import { fillPlaceholders, groupPages, neighbors, parseDocPage, visiblePages, type DocPage } from "./meta";

const OFF: Features = {
  photo_upload: false,
  phone_sign_in: false,
  share_links: false,
  locale_switch: false,
  follow_up_switch: false,
  more_ways: false,
  mcp: false,
  public_libraries: false,
  upgrade_offer: false,
  milestones: false,
  stars: false,
};

function page(slug: string, group: DocPage["group"], order: number, feature?: DocPage["feature"]): DocPage {
  return { slug, title: slug, nav: slug, description: "", group, order, body: "", ...(feature ? { feature } : {}) };
}

describe("parseDocPage", () => {
  it("reads the fields, including the optional nav and feature", () => {
    const { meta, body } = parseDocPage(
      "---\ntitle: Connect Claude Code\nnav: Setup\ndescription: How to connect\ngroup: mcp\norder: 2\nfeature: mcp\n---\n\nBody.",
    );
    expect(meta).toEqual({
      title: "Connect Claude Code",
      nav: "Setup",
      description: "How to connect",
      group: "mcp",
      order: 2,
      feature: "mcp",
    });
    expect(body).toBe("Body.");
  });

  it("uses the title in the nav when nav is missing", () => {
    expect(parseDocPage("---\ntitle: A\ndescription: B\ngroup: start\norder: 1\n---\nB").meta.nav).toBe("A");
  });

  it("rejects a missing field, an unknown group or a bad order", () => {
    expect(() => parseDocPage("---\ntitle: A\ngroup: start\norder: 1\n---\nB")).toThrow(/description/);
    expect(() => parseDocPage("---\ntitle: A\ndescription: B\ngroup: other\norder: 1\n---\nB")).toThrow(/group/);
    expect(() => parseDocPage("---\ntitle: A\ndescription: B\ngroup: start\norder: first\n---\nB")).toThrow(/order/);
  });
});

describe("visiblePages / groupPages / neighbors", () => {
  const pages = [page("tools", "mcp", 3, "mcp"), page("intro", "start", 1), page("connect", "mcp", 1, "mcp")];

  it("hides pages whose feature is off and sorts by group, then order", () => {
    expect(visiblePages(pages, OFF).map((p) => p.slug)).toEqual(["intro"]);
    expect(visiblePages(pages, { ...OFF, mcp: true }).map((p) => p.slug)).toEqual(["intro", "connect", "tools"]);
  });

  it("drops empty groups", () => {
    expect(groupPages(visiblePages(pages, OFF)).map((g) => g.group)).toEqual(["start"]);
  });

  it("walks across groups for previous and next", () => {
    const all = visiblePages(pages, { ...OFF, mcp: true });
    expect(neighbors(all, "connect")).toMatchObject({ prev: { slug: "intro" }, next: { slug: "tools" } });
    expect(neighbors(all, "intro").prev).toBeNull();
    expect(neighbors(all, "missing")).toEqual({ prev: null, next: null });
  });
});

describe("fillPlaceholders", () => {
  it("fills known names and leaves unknown ones visible", () => {
    expect(fillPlaceholders("url: {{MCP_URL}} / {{OTHER}}", { MCP_URL: "http://x/mcp" })).toBe(
      "url: http://x/mcp / {{OTHER}}",
    );
  });
});
