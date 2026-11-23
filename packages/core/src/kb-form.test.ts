import { describe, expect, it } from "vitest";
import { KB_NAME_MAX, validateKnowledgeBase } from "./kb-form";

const m = { nameRequired: "required", nameTooLong: "name long", descriptionTooLong: "desc long" } as never;

describe("validateKnowledgeBase", () => {
  it("name is required and limited; description is limited; spaces don't count", () => {
    expect(validateKnowledgeBase({ name: "  ", description: "" }, m)).toEqual({ name: "required" });
    expect(validateKnowledgeBase({ name: "a".repeat(KB_NAME_MAX + 1), description: "x".repeat(501) }, m)).toEqual({ name: "name long", description: "desc long" });
    expect(validateKnowledgeBase({ name: "  React 笔记  ", description: "" }, m)).toEqual({});
  });
});
