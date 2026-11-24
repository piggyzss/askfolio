/** 设置页 (模型, API key, 回答偏好). 带 *星号* 的片段是强调 (components/ui/rich.tsx) */

import { plural, pluralWord } from "../../format";

export const settings = {
  back: "Back",
  title: "Settings",
  description: "Your profile, which model answers your questions, and how it answers.",
  tabsLabel: "Settings sections",
  tabs: {
    profile: "Profile",
    model: "Model & usage",
    answers: "Answers",
    parameters: "Parameters",
  },
  sections: {
    profile: { title: "Profile", description: "Your name and picture, shown at the top of the page." },
    account: {
      title: "Account",
      description: "Delete your account and everything in it: libraries, documents, questions and study records.",
    },
    free: { title: "Free answers", description: "Answers from Askfolio's model, a few each day. No setup needed." },
    ownModel: {
      title: "Your own model",
      description: "Bring an API key from one of these providers. When free answers run out, Askfolio switches to it.",
    },
    // since: 这个月第一天 (ISO 时间), 按 UTC 显示成 "Nov 1"
    month: {
      title: "This month",
      description: (since: string) =>
        `Answers and tokens since ${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(since))}. Stopped answers aren't counted.`,
    },
    answers: { title: "Answers", description: "How answers are written. Saved as you change them." },
    parameters: {
      title: "Model parameters",
      description: "Apply to both free answers and your own model. Saved as you change them.",
    },
  },
  freeTurns: {
    unavailable: "Free answers aren't available on this server. *Add your own API key* below to ask questions.",
    // 剩余次数放大显示, 夹在 before 和 after 中间: "5 of 10 left today"
    remaining: (limit: number) => ({ before: "", after: ` of ${limit} left today` }),
    resetsIn: (hours: number) => `Resets in ${plural(hours, "hour")}`,
    // 后面紧跟模型名 (等宽字体)
    answeredBy: "Answered by ",
  },
  ownKey: {
    removeKey: "Remove key",
    keyEnding: (last4: string) => `key ••••${last4}`,
    removeTitle: "Remove API key",
    removeDescription: "Askfolio will stop using your key. You can add it again any time.",
    changeTitle: "Change model or key",
    addTitle: "Add your API key",
    provider: "Provider",
    model: "Model",
    apiKey: "API key",
    keyHint: "Stored encrypted. Only the last 4 characters are ever shown.",
    getKey: "Get an API key",
    keepPlaceholder: (last4: string) => `Leave blank to keep ••••${last4}`,
    pastePlaceholder: "Paste your API key",
    save: "Save & verify",
    verifying: "Verifying…",
    preferenceLegend: "Which to use first",
    preferences: {
      free: { label: "Free answers first", description: "Use today's free answers, then switch to your key automatically." },
      own: { label: "Always my key", description: "Every answer uses your key and model. Free answers stay unused." },
    },
    // Server Action 返回给表单的错误
    modelRequired: "Enter a model name.",
    keyRejected: "The provider rejected this key or model. Check the key, your balance, and the model name.",
  },
  usage: {
    free: "Free answers",
    ownKey: "Your key",
    // 数字放大显示在前面, 这里只是后面的单词
    answers: (n: number) => pluralWord(n, "answer"),
    tokens: (input: string, output: string) => `${input} in · ${output} out tokens`,
  },
  answerPrefs: {
    language: "Language",
    languageLabel: "Answer language",
    languageAuto: "Answers use the language you ask in.",
    languageFixed: "Answers always use this language.",
    languages: { auto: "Auto", en: "English", zh: "中文" },
    length: "Length",
    lengthLabel: "Answer length",
    lengths: {
      concise: { label: "Concise", hint: "A few sentences or a short list." },
      balanced: { label: "Balanced", hint: "Covers what you asked, without padding." },
      detailed: { label: "Detailed", hint: "Explains the reasoning and adds examples." },
    },
  },
  parameters: {
    temperature: "Temperature",
    temperatureDescription: "Lower gives focused, repeatable answers. Higher gives more varied ones.",
    modelDefault: "Model default",
    reset: "Reset",
    focused: "0 focused",
    varied: "1 varied",
    // 前面是模型名 (等宽字体), count 是模型个数
    ignoresTemperature: (count: number) => `${count === 1 ? "doesn't" : "don't"} use temperature and pick their own.`,
    maxLength: "Max answer length",
    maxLengthDescription: "In tokens. Longer answers stop at this length.",
    freeCap: (cap: number) => ` Free answers stop at ${cap.toLocaleString("en-US")} at most.`,
    defaultLength: "Default",
  },
  saving: "Saving…",
  saved: "Saved. Applies to your next question.",
  /** 个人资料 (设置页第一个标签, features/settings/components/profile-form.tsx; 手机 App 的「我的」也用) */
  profile: {
    avatar: { title: "Avatar", description: "Upload a photo. Without one, you get the default avatar." },
    upload: "Upload photo",
    uploading: "Uploading…",
    reset: "Remove photo",
    nickname: { title: "Nickname", description: "Shown at the top of the page. Leave empty to use the name from your sign-in." },
    nicknamePlaceholder: (fallback: string) => fallback || "Your nickname",
    save: "Save",
    saved: "Saved",
    tooLarge: "That image is too large. Try a smaller one.",
    unsupported: "Use a PNG, JPEG or WebP image.",
  },
  account: {
    delete: "Delete account",
    confirmTitle: "Delete your account?",
    confirmBody:
      "Your libraries, documents, questions, study records and saved API key are deleted right away and can't be recovered. Signing in again later starts a new, empty account.",
    keep: "Keep my account",
  },
};
