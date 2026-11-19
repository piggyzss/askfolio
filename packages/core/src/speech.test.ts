import { describe, expect, it } from "vitest";
import { defaultSpeechLang, speechHints } from "./speech";

describe("defaultSpeechLang", () => {
  it("题目里有中文就听中文, 不管界面是什么语言", () => {
    expect(defaultSpeechLang("用你自己的话讲讲 useEffect 什么时候执行", "en")).toBe("zh-CN");
  });
  it("英文题目跟界面语言", () => {
    expect(defaultSpeechLang("When does the cleanup run?", "en")).toBe("en-US");
    expect(defaultSpeechLang("When does the cleanup run?", "zh")).toBe("zh-CN");
  });
});

describe("speechHints", () => {
  it("挑出英文术语和引号里的名字", () => {
    expect(speechHints("用你自己的话讲讲“Webpack 打包流程”里 loader 和 plugin 的区别")).toEqual([
      "Webpack 打包流程",
      "Webpack",
      "loader",
      "plugin",
    ]);
  });
});
