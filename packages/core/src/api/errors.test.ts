import { describe, expect, it } from "vitest";
import { DICTIONARIES } from "../locales";
import { ApiError, ErrorCode, MAX_AUTO_RETRY_MS, autoRetryDelay, errorMessage, isApiError, toErrorBody } from "./errors";

const en = DICTIONARIES.en;

describe("取出错误体", () => {
  it("是我们的格式: 原样取出, 缺的字段补默认值", () => {
    expect(toErrorBody({ code: ErrorCode.KB_NOT_FOUND, message: "no kb" }, 404)).toEqual({ code: ErrorCode.KB_NOT_FOUND, message: "no kb", retryable: false, details: {} });
  });
  it("不是我们的格式 (代理返回的 HTML、空的、字段类型不对): 当成内部错误, 5xx 才能重试", () => {
    for (const body of [null, undefined, "<html>", { code: "x", message: "y" }, { code: 1 }]) {
      const e = toErrorBody(body, 502);
      expect(e.code).toBe(ErrorCode.INTERNAL_ERROR);
      expect(e.retryable).toBe(true);
    }
    expect(toErrorBody(null, 400).retryable).toBe(false);
  });
});

describe("ApiError", () => {
  it("前端自己产生的错误: HTTP 状态码取错误码的前三位", () => {
    const e = ApiError.of(ErrorCode.KB_NOT_FOUND, "x");
    expect(e.status).toBe(Math.floor(ErrorCode.KB_NOT_FOUND / 10000));
    expect(e.body).toEqual({ code: ErrorCode.KB_NOT_FOUND, message: "x", retryable: false, details: {} });
  });
  it("isApiError: 不传错误码 = 任何 ApiError; 传了只认这几个", () => {
    const e = ApiError.of(ErrorCode.KB_NOT_FOUND, "x");
    expect(isApiError(e)).toBe(true);
    expect(isApiError(e, ErrorCode.KB_NOT_FOUND)).toBe(true);
    expect(isApiError(e, ErrorCode.DOCUMENT_NOT_FOUND)).toBe(false);
    expect(isApiError(new Error("x"))).toBe(false);
  });
});

describe("给用户看的一句话", () => {
  it("按错误码取文案, 带参数的用 details 拼", () => {
    expect(errorMessage({ code: ErrorCode.KB_NOT_FOUND, details: {} }, en)).toBe(en.errors.codes.kbNotFound);
    expect(errorMessage({ code: ErrorCode.FILE_TOO_LARGE, details: { max_bytes: 4_000_000 } }, en)).toBe(en.errors.codes.fileTooLargeMax("4 MB"));
    expect(errorMessage({ code: ErrorCode.FILE_TOO_LARGE, details: {} }, en)).toBe(en.errors.codes.fileTooLarge);
  });
  it("存满了: 按 details.kind 说是份数还是页数到上限", () => {
    const code = ErrorCode.STORAGE_LIMIT_REACHED;
    expect(errorMessage({ code, details: { kind: "documents", used: 30, limit: 30 } }, en)).toBe(en.errors.codes.storageDocumentsFull(30));
    expect(errorMessage({ code, details: { kind: "pages", used: 1500, limit: 1500 } }, en)).toContain("1,500 pages");
    expect(errorMessage({ code, details: {} }, en)).toBe(en.errors.codes.storageFull);
  });
  it("前端还不认识的错误码 (后端先部署了): 退回通用的一句, 不报错", () => {
    expect(errorMessage({ code: 999_999 as ErrorCode, details: {} }, en)).toBe(en.errors.codes.internal);
  });
  it("网页导入不了: 按 details.reason 选一句, 不认识的原因 (或原型上的名字) 用通用的一句", () => {
    const w = en.errors.codes.webPage;
    const msg = (details: Record<string, unknown>) => errorMessage({ code: ErrorCode.WEB_PAGE_NOT_IMPORTABLE, details }, en);
    expect(msg({ reason: "robots" })).toBe(w.robots);
    expect(msg({ reason: "daily_limit", limit: 20 })).toBe(w.dailyLimitOf(20));
    expect(msg({ reason: "daily_limit" })).toBe(w.daily_limit);
    for (const reason of ["something_new", "toString", "dailyLimitOf", undefined]) expect(msg({ reason })).toBe(w.generic);
  });
  it("中文也有每一条", () => {
    expect(errorMessage({ code: ErrorCode.KB_NOT_FOUND, details: {} }, DICTIONARIES.zh)).toBe(DICTIONARIES.zh.errors.codes.kbNotFound);
  });
});

describe("自动重试一次", () => {
  it("只有模型那边人多、后端说了几秒后再试时才重试; 最多等 10 秒", () => {
    expect(autoRetryDelay({ code: ErrorCode.LLM_UNAVAILABLE, details: { retry_after: 4 } })).toBe(4000);
    expect(autoRetryDelay({ code: ErrorCode.LLM_UNAVAILABLE, details: { retry_after: 60 } })).toBe(MAX_AUTO_RETRY_MS);
    expect(autoRetryDelay({ code: ErrorCode.LLM_UNAVAILABLE, details: {} })).toBeNull(); // 服务商超时这类: 不知道要等多久
    expect(autoRetryDelay({ code: ErrorCode.TOO_MANY_ANSWERS, details: { retry_after: 4 } })).toBeNull();
  });
});
