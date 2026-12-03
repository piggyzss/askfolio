/** 设置页 (模型, API key, 回答偏好). 带 *星号* 的片段是强调 (components/ui/rich.tsx) */

import { plural, pluralWord } from "../../format";

export const settings = {
  back: "Back",
  title: "Settings",
  description: "Your profile, the model behind your answers, and how Ask and Learn work for you.",
  tabsLabel: "Settings sections",
  // 左侧导航 (窄屏是顶部一排标签). 分两组: 账号 / 学习; preferences 下面挂 Ask、Learn 两个页内锚点
  tabs: {
    profile: "Profile",
    model: "Model & usage",
    preferences: "Preferences",
    connect: "Connect",
    memory: "Memory",
  },
  navGroups: { account: "Account", study: "Study" },
  anchors: { ask: "Ask", learn: "Learn" },
  sections: {
    profile: { title: "Profile", description: "Your name and picture, shown at the top of the page." },
    signIn: {
      title: "Sign-in methods",
      description: "Sign in with any of these and you get the same account, with the same libraries.",
    },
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
    answers: { title: "Ask", description: "How answers are written. Saved as you change them." },
    learn: { title: "Learn", description: "How practice rounds are put together. Saved as you change them." },
    memory: {
      title: "What Folio remembers",
      description:
        "Folio notes your goals, preferences and the things you keep getting wrong, and uses them in answers and practice. You can change or delete any of it.",
    },
    connect: {
      title: "Use your libraries in AI tools",
      description:
        "Your coding assistant can search your libraries while it works. It can only read, never change anything.",
    },
    parameters: {
      // Ask 段里收起来的一行, 展开是 temperature 和回答长度上限 (只影响问答的回答, 不影响出题)
      title: "Advanced: temperature and longest answer",
      description: "Apply to both free answers and your own model. Saved as you change them.",
    },
  },
  learnPrefs: {
    questionTypes: "Question types",
    questionTypesHint: "Used in every library. You can still switch during a round.",
    roundLength: "Questions per round",
    // 粗估: 一题 0.8 分钟左右 (闪卡快, 用自己的话讲慢)
    roundLengthHint: (n: number) => `About ${Math.round(n * 0.8)} minutes. Applies from your next round.`,
    // 「用自己的话讲」漏了要点时追问一次: 开 / 关
    followUp: "Follow-up questions",
    followUpHint: (on: boolean) =>
      on
        ? "When an explanation misses a point, Folio asks one follow-up before showing the answer."
        : "Folio shows what you missed right away, without a follow-up.",
    followUpOn: "On",
    followUpOff: "Off",
    saved: "Saved. Applies from your next round.",
  },
  freeTurns: {
    unavailable: "Free answers aren't available on this server. *Add your own API key* below to ask questions.",
    // 剩余次数放大显示, 夹在 before 和 after 中间: "5 of 10 left today"
    remaining: (limit: number) => ({ before: "", after: ` of ${limit} left today` }),
    resetsIn: (hours: number) => `Resets in ${plural(hours, "hour")}`,
    // 只用网页的人 (每天少几次): 卡片底下一句
    appMore: (appLimit: number) => `Sign in once in the Askfolio iPhone app to get ${appLimit} free answers a day everywhere.`,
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
  // 登录方式: 一个账号挂几种 (账号绑定)
  signIn: {
    phone: (last4: string) => `Phone ··· ${last4}`,
    phoneUnlinked: "Phone",
    github: "GitHub",
    google: "Google",
    apple: "Apple",
    linked: "Linked",
    link: "Link",
    unlink: "Remove",
    onlyOne: "Your only way to sign in",
    desktopHint: "Link GitHub or Google from the Askfolio website in a browser.",
    linkPhone: "Link phone",
    cancel: "Cancel",
    confirmTitle: (name: string) => `Remove ${name}?`,
    confirmBody: "You won’t be able to sign in with it any more. Your libraries stay in this account.",
    results: {
      ok: "Linked. You can now sign in with it.",
      in_use: "That account already belongs to someone with their own libraries, so it wasn’t linked.",
      exists: "You already have one of these linked. Remove it first.",
      failed: "Linking didn’t finish. Please try again.",
    },
  },
  account: {
    delete: "Delete account",
    confirmTitle: "Delete your account?",
    confirmBody:
      "Your libraries, documents, questions, study records and saved API key are deleted right away and can't be recovered. Signing in again later starts a new, empty account.",
    keep: "Keep my account",
  },
  connect: {
    // 三张一样大的卡片, 每张一个按钮 (2026-12-02 作者选的方案 A): 点了在后台生成一个令牌, 再复制命令 / 打开那个软件
    tools: {
      claudeCode: { name: "Claude Code", hint: "Copy one command into your terminal", action: "Copy command" },
      cursor: { name: "Cursor", hint: "Opens Cursor and adds Askfolio", action: "Add to Cursor" },
      vscode: { name: "VS Code", hint: "Opens VS Code and adds Askfolio", action: "Add to VS Code" },
    },
    working: "Connecting…",
    // 点完以后卡片下面的一块: 说下一步, 再给一份能复制的配置 (令牌只显示这一次)
    copied: "Copied. Paste it into your terminal, then ask Claude Code about your libraries.",
    opening: (tool: string) => `Opening ${tool}. Approve adding Askfolio when it asks.`,
    fallback: "Didn't open, or using another tool? This is the same setup, with your token:",
    onceOnly: "The token is shown only here, once.",
    tryIt: "Then ask, for example: *search my Askfolio notes for how refunds work*.",
    done: "Done",
    comingSoon: "Claude and ChatGPT apps: coming soon (they need a sign-in flow).",
    connected: (n: number) => `Connected tools (${n})`,
    createdOn: (date: string) => `Created ${date}`,
    lastUsed: (when: string) => `last used ${when}`,
    neverUsed: "never used",
    // 每个令牌下面一行用量: "Last 7 days: 128 calls · 13 stars · search 90 · read_section 30 · others 8"
    // (工具名原样, 是 MCP 的工具名; 星星关着时没有「13 stars」这一段)
    usage7d: (total: number) => `Last 7 days: ${plural(total, "call")}`,
    usageStars: (stars: number) => plural(stars, "star"),
    usageOthers: (count: number) => `others ${count}`,
    noUsage7d: "No calls in the last 7 days",
    revoke: "Revoke",
    revokeTitle: (name: string) => `Revoke ${name}?`,
    revokeBody: "Tools using it will stop working right away. Your libraries aren’t affected.",
    guide: "How it works",
    // 不是 App 用户时, 这个标签整块换成解锁说明 (AppLocked; 后端回 4030503)
    locked: {
      title: "Connecting AI tools comes with the Askfolio app",
      body: "Letting Claude Code or Cursor search your libraries is part of the *Askfolio iPhone app*. Sign in to the app once with this account and it opens here too.",
      scanTitle: "Already have the app?",
      scanBody: "Signed in on the app with a different account? Scan this code with the app to switch the web to that account.",
    },
  },
  memory: {
    switchLabel: "Memory",
    on: "On",
    off: "Off",
    offNote: "Memory is off: Folio won't note anything new or use these notes. They're kept until you delete them.",
    kinds: { goal: "Goals and background", preference: "How you like to learn", weak_point: "Things you keep getting wrong" },
    empty: "Nothing yet. Folio adds notes after you practice or ask a few questions.",
    everywhere: "All libraries",
    updateNow: "Update now",
    updating: "Updating…",
    lastUpdated: (when: string) => `Last updated ${when}`,
    neverUpdated: "Not updated yet",
    edit: "Edit",
    save: "Save",
    cancel: "Cancel",
    forget: "Forget",
    forgetTitle: "Forget this?",
    forgetBody: "Folio won't use it any more.",
    forgetAll: "Forget everything",
    forgetAllTitle: "Forget everything Folio remembers?",
    forgetAllBody: "All notes are deleted. Folio starts learning about you again from your next sessions.",
  },
};
