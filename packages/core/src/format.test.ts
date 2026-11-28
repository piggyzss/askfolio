import { describe, expect, it } from "vitest";
import { formatBytes, formatCalendarDate, formatCompact, formatDate, formatRelative, hoursUntil, plural, pluralWord, relativeFallback, urlHost } from "./format";

// 2026-11-06 06:53 UTC = 东八区 14:53: 日期都按东八区显示 (服务器在 UTC 也一样)
const ISO = "2026-11-06T06:53:00Z";
const NOW = Date.parse("2026-11-08T06:53:00Z");

describe("日期", () => {
  it("按东八区、按界面语言排", () => {
    expect(formatDate(ISO, "en")).toBe("Nov 6, 14:53");
    expect(formatDate(ISO, "zh")).toContain("11月6日");
    expect(formatCalendarDate(ISO, "en")).toBe("Nov 6, 2026");
  });
  it("跨过东八区的零点: 算成第二天", () => {
    expect(formatCalendarDate("2026-11-06T17:00:00Z", "en")).toBe("Nov 7, 2026");
  });
});

describe("相对时间", () => {
  it("一小时以内说分钟, 一天以内说小时, 再久说天", () => {
    expect(formatRelative(new Date(NOW - 5 * 60000).toISOString(), "en", NOW)).toBe("5 minutes ago");
    expect(formatRelative(new Date(NOW - 3 * 3600000).toISOString(), "en", NOW)).toBe("3 hours ago");
    expect(formatRelative(ISO, "en", NOW)).toBe("2 days ago");
    expect(formatRelative(ISO, "zh", NOW)).toBe("前天");
    // 不到一分钟: Intl 写成 "this minute" (不是 "just now"; 要改成 just now 得单独处理 0 分钟)
    expect(formatRelative(new Date(NOW).toISOString(), "en", NOW)).toBe("this minute");
  });
});

describe("数字", () => {
  it("文件大小按十进制: 4,000,000 = 4 MB", () => {
    expect(formatBytes(999)).toBe("999 B");
    expect(formatBytes(1500)).toBe("1.5 KB");
    expect(formatBytes(4_000_000)).toBe("4 MB");
  });
  it("英文单复数", () => {
    expect(plural(1, "card")).toBe("1 card");
    expect(plural(1200, "card")).toBe("1,200 cards");
    expect(pluralWord(0, "answer")).toBe("answers");
  });
  it("大数缩写, 离重置还有几小时 (至少 1)", () => {
    expect(formatCompact(12345)).toBe("12.3K");
    expect(hoursUntil(new Date(NOW + 9.2 * 3600000).toISOString(), NOW)).toBe(10);
    expect(hoursUntil(new Date(NOW - 3600000).toISOString(), NOW)).toBe(1);
  });
});

describe("urlHost", () => {
  it("只留网站名, 去掉 www., 端口, 账号, 路径", () => {
    expect(urlHost("https://www.Example.org/docs/a?b=1#c")).toBe("example.org");
    expect(urlHost("http://user:pw@docs.python.org:8080/3/")).toBe("docs.python.org");
    expect(urlHost("https://raw.githubusercontent.com/a/b/main/README.md")).toBe("raw.githubusercontent.com");
  });
  it("认不出来: 退回整个网址", () => {
    expect(urlHost("not a url")).toBe("not a url");
  });
});

describe("relative time without Intl.RelativeTimeFormat (the mobile JS engine)", () => {
  it("falls back instead of crashing", () => {
    // 模拟手机上没有这个 API (只读属性: 用 defineProperty 拿掉再放回)
    const real = Object.getOwnPropertyDescriptor(Intl, "RelativeTimeFormat")!;
    Object.defineProperty(Intl, "RelativeTimeFormat", { value: undefined, configurable: true });
    try {
      expect(formatRelative(new Date(NOW - 5 * 60000).toISOString(), "en", NOW)).toBe("5 minutes ago");
      expect(formatRelative(ISO, "zh", NOW)).toBe("前天");
    } finally {
      Object.defineProperty(Intl, "RelativeTimeFormat", real);
    }
  });

  it("reads like the system wording", () => {
    expect(relativeFallback(-1, "hour", "en")).toBe("1 hour ago");
    expect(relativeFallback(3, "day", "en")).toBe("in 3 days");
    expect(relativeFallback(-1, "day", "en")).toBe("yesterday");
    expect(relativeFallback(0, "minute", "en")).toBe("just now");
    expect(relativeFallback(-3, "hour", "zh")).toBe("3小时前");
    expect(relativeFallback(-1, "day", "zh")).toBe("昨天");
    expect(relativeFallback(0, "minute", "zh")).toBe("刚刚");
  });
});
