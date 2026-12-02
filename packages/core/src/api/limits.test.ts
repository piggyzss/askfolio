import { describe, expect, it } from "vitest";
import { en } from "../locales/en";
import { zh } from "../locales/zh";
import { documentFailure, leftToday, limitLine, limitMessage, limitNotice, limitOf, showUpgrade } from "./limits";
import { ErrorCode, errorMessage } from "./errors";

const quota = (q: Record<string, unknown>) => ({ details: { limit: 10, quota: q } });

describe("limitOf", () => {
  it("reads the shared shape", () => {
    expect(limitOf(quota({ kind: "photo_pages", limit: 10, used: 10, resets_at: "2026-12-02T00:00:00+00:00" }))).toEqual({
      kind: "photo_pages",
      limit: 10,
      used: 10,
      resetsAt: "2026-12-02T00:00:00+00:00",
    });
  });

  it("ignores errors without it, unknown kinds and bad numbers", () => {
    expect(limitOf({ details: { limit: 10 } })).toBeNull();
    expect(limitOf(quota({ kind: "storage", limit: 1, used: 1 }))).toBeNull();
    expect(limitOf(quota({ kind: "ask", limit: "6", used: 6 }))).toBeNull();
  });
});

describe("limitLine", () => {
  it("says when a daily limit resets", () => {
    const hit = { kind: "web_imports" as const, limit: 50, used: 50, resetsAt: null };
    expect(limitLine(hit, en)).toBeNull();
    expect(limitLine({ ...hit, resetsAt: "2026-12-02T00:00:00Z" }, zh)).toMatch(/^\d{1,2}:\d{2} 重置。$/);
    expect(limitLine({ ...hit, resetsAt: "2026-12-02T00:00:00Z" }, en)).toMatch(/^Resets at \d{1,2}:\d{2}( [AP]M)?\.$/);
  });

  it("gives the size of a too-long document, and nothing where the message says it all", () => {
    expect(limitLine({ kind: "document_chars", limit: 300000, used: 412300, resetsAt: null }, en)).toBe(
      "This one has 412,300.",
    );
    expect(limitLine({ kind: "access_tokens", limit: 10, used: 10, resetsAt: null }, en)).toBeNull();
    expect(limitLine({ kind: "file_size", limit: 4e6, used: 4e6 + 1, resetsAt: null }, en)).toBeNull();
  });
});

describe("storage limit", () => {
  it("reads the shared shape, says which limit, and offers no upgrade (one-time purchase)", () => {
    const error = { code: ErrorCode.STORAGE_LIMIT_REACHED, details: { kind: "pages", used: 1500, limit: 1500, quota: { kind: "stored_pages", limit: 1500, used: 1500, resets_at: null } } };
    expect(limitOf(error)?.kind).toBe("stored_pages");
    expect(limitMessage(error, en)).toBe(errorMessage(error, en));
    expect(errorMessage(error, en)).toContain("1,500");
    expect(limitNotice(error, en, true).upgrade).toBe(false);
  });
});

describe("showUpgrade", () => {
  it("needs the backend switch and a limit a subscription can raise", () => {
    const ask = { kind: "ask" as const, limit: 6, used: 6, resetsAt: null };
    expect(showUpgrade(ask, false)).toBe(false);
    expect(showUpgrade(ask, true)).toBe(true);
    expect(showUpgrade({ ...ask, kind: "access_tokens" }, true)).toBe(false);
  });
});

describe("documentFailure", () => {
  it("turns a stored error code into a localized message", () => {
    const failure = documentFailure({ error_code: ErrorCode.DOCUMENT_TOO_LONG, error_details: { quota: { kind: "document_chars", limit: 300000, used: 1, resets_at: null } } });
    expect(failure && errorMessage(failure, en)).toContain("more than 300,000 characters");
    expect(documentFailure({ error_code: null, error_details: null })).toBeNull();
  });
});

describe("limitMessage", () => {
  it("puts the line after the message, and leaves other errors alone", () => {
    const quota = { kind: "document_chars", limit: 300000, used: 412300, resets_at: null };
    const error = { code: ErrorCode.DOCUMENT_TOO_LONG, details: { limit: 300000, quota } };
    expect(limitMessage(error, en)).toBe(
      "This document has more than 300,000 characters, the limit for one document. Split it into smaller files and upload them separately. This one has 412,300.",
    );
    expect(limitMessage({ code: ErrorCode.KB_NOT_FOUND, details: {} }, en)).toBe(errorMessage({ code: ErrorCode.KB_NOT_FOUND, details: {} }, en));
  });
});

describe("limitNotice", () => {
  it("gives the sentence and whether to offer the upgrade", () => {
    const error = { code: ErrorCode.WEB_PAGE_NOT_IMPORTABLE, details: { reason: "daily_limit", limit: 50, quota: { kind: "web_imports", limit: 50, used: 50, resets_at: null } } };
    expect(limitNotice(error, en, true)).toEqual({ text: errorMessage(error, en), upgrade: true });
    expect(limitNotice(error, en, false).upgrade).toBe(false);
    expect(limitNotice({ code: ErrorCode.KB_NOT_FOUND, details: {} }, en, true).upgrade).toBe(false);
  });
});

describe("leftToday", () => {
  it("never goes below zero", () => {
    expect(leftToday({ limit: 10, used: 3 }, en)).toBe("7 of 10 left today");
    expect(leftToday({ limit: 10, used: 12 }, zh)).toBe("今天还剩 0 / 10");
  });
});

describe("stars", () => {
  it("says the stars are resting, what this needs and when they're back", () => {
    const error = {
      code: ErrorCode.FREE_TURNS_EXHAUSTED,
      details: {
        needed: 4,
        extra: 1,
        quota: { kind: "stars", limit: 20, used: 19, resets_at: "2026-12-03T00:00:00Z" },
      },
    };
    const hit = limitOf(error);
    expect(hit).toMatchObject({ kind: "stars", needed: 4, extra: 1 });
    expect(limitMessage(error, en)).toMatch(/^Your stars are resting\. This needs 4 and you have 2\. Resets at /);
    expect(limitNotice(error, en, true).upgrade).toBe(false); // 星星靠加油包, 不是订阅
  });
});
