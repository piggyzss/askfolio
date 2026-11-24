/**
 * Mobile app only (apps/mobile): splash, welcome, the four tabs. Shared copy (sign-in methods, errors, Learn states,
 * Ask blockers and streams, knowledge base form, profile and answer settings) stays in its own file
 */
import { plural, pluralWord } from "../../format";

export const mobile = {
  /** 开屏: Folio + 字标, 下面一句招呼 */
  splash: { hello: "Hi, I'm Folio!", line: "Your own AI study buddy" },
  /** 欢迎页 = 三页介绍 (上传 / 提问 / 练习), 之后是单独的登录页. 文案不带句号 */
  welcome: {
    slides: [
      { title: "Too many docs to study?", sub: "Hand them over, I can chew through anything" },
      { title: "Ask me anything, anytime", sub: "Every answer cites its source, Folio never makes things up" },
      { title: "Practice a little every day", sub: "The more you practice, the better I know you, with plans and questions made for you" },
    ],
    skip: "Skip",
    start: "Get started",
  },
  /** 登录页 (介绍页之后, 单独一页) */
  login: {
    sub: "Sign in, upload your first document, and you're all set",
    phone: "Continue with phone",
    privacy: "We keep only what sign-in needs. Never your email",
    /** 中国大陆以外的手机: 手机号登录降成最下面一行小字 (阿里云短信只能发 +86) */
    phoneChina: "Phone (China)",
  },
  phone: {
    title: "Sign in with your phone",
    sub: "First time with this number? We'll set up your account",
    sentTo: (phone: string) => `Code sent to ${phone}, valid for 5 minutes`,
  },
  /** First time after sign-in: what is sent to AI providers, agree before using the app (App Store guideline 5.1.2(i)) */
  aiConsent: {
    title: "Before you start",
    sub: "Askfolio uses AI to answer your questions and to quiz you. Here's what that means for your data.",
    items: [
      { title: "What is sent", body: "The parts of your documents that match your question, and what you type." },
      {
        title: "Who receives it",
        body: "Google Gemini, for free answers and for searching your documents. If you add your own API key, the provider you chose.",
      },
      { title: "What it's for", body: "Only to send the result back to you. Never for ads or tracking." },
    ],
    policy: "Read the Privacy Policy",
    agree: "Agree and continue",
    decline: "Not now",
    declineHint: "Askfolio can't answer or quiz you without this. Not now signs you out.",
  },
  /** Model & usage: short labels on the tiles; the rest reuses settings.* (same as web) */
  model: {
    today: "Free answers today",
    ofLimit: (limit: number) => ` / ${limit}`,
    monthFree: "This month · free",
    monthOwn: "This month · your key",
    times: "",
    tokens: (n: string) => `${n} tokens`,
    switchProvider: "Switch provider",
    addProvider: "Pick a provider",
  },
  /** Source viewer */
  source: {
    cited: "The answer quotes this part",
    jumpTo: (section: string) => `Source is in “${section}”`,
    jumpBack: "Back to the source",
  },
  /** Generic message for errors that did not come from the backend (network down, local failure...) */
  failed: "Something went wrong. Please try again",
  tabs: { learn: "Learn", ask: "Ask", library: "Library", me: "Me" },
  home: {
    /** 彩色方块 */
    askTile: { title: "Ask", sub: "Every answer cites its source" },
    /** 学习报告方块: 大数字后面的单位 (已掌握几节 / 一共几节) */
    reportUnit: (total: number) => ` / ${total} sections`,
    librariesTile: (n: number) => pluralWord(n, "knowledge base"),
    tryAsking: "Try asking",
    title: "Learn",
    greeting: { morning: "Good morning, ", afternoon: "Good afternoon, ", evening: "Good evening, " },
    continue: "Continue",
    start: "Start",
    // Eyebrow on the purple card
    continueEyebrow: (doc: string) => `Continue · ${doc}`,
    nextEyebrow: (doc: string) => `Next up · ${doc}`,
    createFirst: "New knowledge base",
    loadFailed: "Couldn't load. Pull down to try again.",
  },
  ask: {
    title: "Ask",
    greet: "Answers only from your documents.",
    placeholder: (kb: string) => `Ask about ${kb}…`,
    tryAsking: "Try asking",
    copy: "Copy",
    copied: "Copied",
    /** Short labels for the pill buttons under an answer (the long ones don't fit in one row) */
    quizMe: "Quiz me",
    newQuestion: "New",
    /** Before the first question: Folio says hi (name is left out when we don't know it) */
    hello: (name: string | null, kb: string) => `${name ? `Hi ${name}! ` : ""}Ask me anything about ${kb}. Every answer shows where it came from.`,
    /** 问答历史: 展开的一条收回去; 抽屉标题右边的一行 */
    collapse: "Collapse",
    historyMeta: (kb: string, count: string) => `${kb} · ${count}`,
  },
  library: {
    /** 书架: 一个知识库 + 它的文档 */
    shelf: "Shelf",
    switchTo: "Switch knowledge base",
    shelfMeta: (docs: number, known: number, total: number) => `${plural(docs, "document")} · ${known} of ${total} sections known`,
    docsTitle: "Documents",
    docMeta: (sections: number, review: number) => `${plural(sections, "section")}${review ? ` · ${review} to review` : ""}`,
    upload: "Upload a file",
    askIt: { title: "Ask it", sub: "Answers come only from these documents" },
    report: (known: number, total: number) => `${known} of ${total} sections known`,
    /** 处理失败的文档: 列表上方一块提示, 说清楚原因, 给两个出路 */
    failed: {
      title: "One file didn't make it in",
      reason: {
        noText: (name: string) => `${name} has no text we can read. It may be a scanned copy.`,
        missing: (name: string) => `The original of ${name} is missing. Upload it again.`,
        other: (name: string, error: string) => `${name}: ${error}`,
      },
      retry: "Try again",
      retrying: "Trying…",
      remove: "Remove it",
    },
    /** 左滑删除 + 确认 */
    remove: {
      action: "Delete",
      title: (name: string) => `Delete ${name}?`,
      body: (kb: string) => `It will be removed from "${kb}".`,
      confirm: "Delete",
      busy: "Deleting…",
      keep: "Keep it",
    },
    /** 删除整个知识库 (标题方块右上角的垃圾桶) */
    removeKb: {
      title: (name: string) => `Delete "${name}"?`,
      body: (docs: number) =>
        docs ? `Its ${plural(docs, "document")}, Q&A history and practice records will all be deleted.` : "Its Q&A history and practice records will be deleted too.",
    },
  },
  /** 文档页 (书架上点一份文档): 头部那一行 */
  doc: { eyebrow: (kb: string, sections: number) => `${kb} · ${plural(sections, "section")}` },
  newLibrary: { close: "Close" },
  me: {
    librariesTile: "knowledge bases",
    freeTile: "free answers left today",
    title: "Me",
    signedIn: "Signed in",
    editPhoto: "Profile photo",
    changePhoto: "Choose a photo",
    removePhoto: "Remove",
    nickname: "Nickname",
    modelUsage: "Model & usage",
    ownKeyShort: "Your key",
    freeLeft: (left: number, limit: number) => `${left} of ${limit} left today`,
    freeOff: "Not available",
    answerLanguage: "Answer language",
    appLanguage: "App language",
    appLanguages: { auto: "Auto", en: "English", zh: "中文" },
    signOut: "Sign out",
  },
  // Empty states (no knowledge base / no files yet): illustration, title, one line, three steps, a button
  empty: {
    learn: { title: "Practice starts with a document", body: "Upload notes, a book or a spec. Folio turns each section into a few questions." },
    ask: { title: "Nothing to ask yet", body: "Add a document first. Every answer comes from it and cites the source." },
    askNoFiles: { title: "This knowledge base is empty", body: "Upload a file and you can ask about it right away." },
    library: { title: "No knowledge bases yet", body: "A knowledge base is a folder of documents on one topic: a course, a project, a book." },
    files: { title: "No files yet", body: "Markdown, text, PDF or Word. Each file is split into sections you can ask about and practice." },
    steps: ["Create a knowledge base", "Upload your first file", "Start asking or practicing"],
    upload: "Upload file",
  },
};
