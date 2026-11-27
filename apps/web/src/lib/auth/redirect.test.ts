import { describe, expect, it } from "vitest";
import { safeRedirect } from "./redirect";

const HOST = "askfolio.app";

describe("safeRedirect: 站内路径原样放行", () => {
  it("路径和查询参数都保留", () => {
    expect(safeRedirect("/kb/1", HOST)).toBe("/kb/1");
    expect(safeRedirect("/kb/1?tab=learn", HOST)).toBe("/kb/1?tab=learn");
  });

  it("同一个 host 的完整 URL (Auth.js 的 callbackUrl) 转成路径", () => {
    expect(safeRedirect("https://askfolio.app/settings?tab=model", HOST)).toBe("/settings?tab=model");
  });

  it("没给目标就回首页", () => {
    expect(safeRedirect(null, HOST)).toBe("/");
    expect(safeRedirect(undefined, HOST)).toBe("/");
    expect(safeRedirect("", HOST)).toBe("/");
  });
});

describe("safeRedirect: 开放重定向一律回首页", () => {
  it("别的网站的完整 URL", () => {
    expect(safeRedirect("https://evil.com/login", HOST)).toBe("/");
    expect(safeRedirect("http://evil.com", HOST)).toBe("/");
  });

  it("协议相对地址 //evil.com", () => {
    expect(safeRedirect("//evil.com", HOST)).toBe("/");
    expect(safeRedirect("//evil.com/kb/1", HOST)).toBe("/");
  });

  it("反斜杠: 浏览器把 /\\evil.com 当成 //evil.com", () => {
    expect(safeRedirect("/\\evil.com", HOST)).toBe("/");
    expect(safeRedirect("\\\\evil.com", HOST)).toBe("/");
  });

  it("看起来像本站的子域名 / 带用户名的地址", () => {
    expect(safeRedirect("https://askfolio.app.evil.com/", HOST)).toBe("/");
    expect(safeRedirect("https://askfolio.app@evil.com/", HOST)).toBe("/");
  });

  it("编码过的花样: 路径里的 %2F 不会变成另一个 host", () => {
    // 解码前就按路径解析了: 结果仍是本站的一个 (不存在的) 路径, 不会跳到 evil.com
    expect(safeRedirect("/%2F%2Fevil.com", HOST)).toBe("/%2F%2Fevil.com");
    // 地址里夹着制表符 / 换行: URL 解析会先去掉它们, 剩下的 //evil.com 是外部 host
    expect(safeRedirect("/\t/evil.com", HOST)).toBe("/");
    expect(safeRedirect("/\n/evil.com", HOST)).toBe("/");
  });

  it("不是 http 的协议", () => {
    expect(safeRedirect("javascript:alert(1)", HOST)).toBe("/");
    expect(safeRedirect("data:text/html,hi", HOST)).toBe("/");
  });

  it("不知道自己的 host 时, 完整 URL 都不放行", () => {
    expect(safeRedirect("https://askfolio.app/kb/1", null)).toBe("/");
    expect(safeRedirect("/kb/1", null)).toBe("/kb/1");
  });
});
