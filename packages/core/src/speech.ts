/**
 * 语音作答听哪种语言 (网页和手机共用): 识别引擎要事先告诉它语言, 否则说中文会被听成一串英文.
 *   1. 用户在麦克风旁边的「中 / EN」切换过: 用它 (记在本机)
 *   2. 没切换过: 题目里有中文就听中文 (题目用的是文档的语言, 回答多半也是), 否则跟界面语言
 */

export type SpeechLang = "zh-CN" | "en-US";

const CJK = /[\u3400-\u9fff]/;

export function defaultSpeechLang(prompt: string, uiLocale: "en" | "zh"): SpeechLang {
  return CJK.test(prompt) || uiLocale === "zh" ? "zh-CN" : "en-US";
}

/** 切换按钮上的字 */
export const SPEECH_LANG_LABEL: Record<SpeechLang, string> = { "zh-CN": "中", "en-US": "EN" };
export const SPEECH_LANG_NAME: Record<SpeechLang, string> = { "zh-CN": "中文", "en-US": "English" };

/**
 * 从题目里挑出识别引擎容易听错的词, 事先告诉它 (iOS contextualStrings, 安卓 13+ biasing strings):
 * 英文和数字组成的词 (webpack, useEffect, HTTP/2), 以及引号里的名字 (多半是节名、术语).
 */
export function speechHints(text: string, max = 30): string[] {
  const words = text.match(/[A-Za-z][A-Za-z0-9.+#/_-]{1,}/g) ?? [];
  const quoted = Array.from(text.matchAll(/[“"「『]([^”"」』]{2,40})[”"」』]/g), (m) => m[1]);
  return Array.from(new Set([...quoted, ...words])).slice(0, max);
}
