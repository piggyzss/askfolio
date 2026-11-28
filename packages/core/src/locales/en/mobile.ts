/**
 * Mobile app only (apps/mobile): splash, welcome, the four tabs. Shared copy (sign-in methods, errors, Learn states,
 * Ask blockers and streams, library form, profile and answer settings) stays in its own file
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
  /** Full-screen "please update": the backend's minimum app version is newer than this app (features/app-config) */
  update: {
    title: "Time to update Askfolio",
    body: "This version can't connect anymore. Update to the latest version to keep your libraries and practice going.",
    button: "Update in the App Store",
    current: (v: string) => `You have version ${v}`,
  },
  /** First time after sign-in: what is sent to AI providers, agree before using the app (App Store guideline 5.1.2(i)) */
  aiConsent: {
    title: "Before you start",
    sub: "Askfolio uses AI to answer your questions and to quiz you. Here's what that means for your data.",
    items: [
      { title: "What is sent", body: "The parts of your documents that match your question, and what you type. If you scan pages, the whole photo is sent so the text can be read. When you add a document, its text (and scanned photos) is sent once to be checked for illegal content." },
      {
        title: "Who receives it",
        body: "Google Gemini, for free answers and for searching your documents. OpenAI, only to check new documents for illegal content. If you add your own API key, the provider you chose.",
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
    // First segment of the temperature row ("Model default" doesn't fit)
    tempDefault: "Default",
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
    // Bottom-right tile on Learn: still being polished, shows "Coming soon" for now; swap in sub when it ships
    /** 知识库方块 (正式版右下角; 「更多练法」只在开发版): 标题 + 数量单位 */
    librariesTitle: "Library", // same name as the tab
    librariesUnit: " total",
    moreTile: { title: "More ways", soon: "Coming soon", sub: "A different way to make it stick" },
    tryAsking: "Try asking",
    title: "Learn",
    continue: "Continue",
    start: "Start",
    // Eyebrow on the purple card
    // Small line at the top of the purple card; the document and section names go in the big text below
    continueEyebrow: "Continue",
    nextEyebrow: "Next up",
    createFirst: "New library",
    loadFailed: "Couldn't load. Pull down to try again.",
  },
  ask: {
    title: "Ask",
    greet: "Answers only from your documents.",
    placeholder: (kb: string) => `Ask about ${kb}…`,
    // The library has documents, but none is ready yet: no composer, just this line
    processing: "Still processing your documents. You can ask once they're ready.",
    // Placeholder in the disabled composer when there's nothing to ask about yet
    disabledPlaceholder: "Add documents to start asking",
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
    shelf: "Library", // same name as the tab (was "Shelf" until 2026-11-25)
    // 知识库卡片 (横滑切换): 大数字是几份文档, 后面跟单位; 下面一行: 有在处理的说几份在处理, 否则一共多大
    // (知识库这边只说文件, 不说学得怎么样: 掌握几节在学习页)
    carouselUnit: (n: number) => (n === 1 ? " document" : " documents"),
    carouselSize: (size: string) => `${size} in total`,
    carouselProcessing: (n: number) => `${n} processing`,
    carouselDocs: (n: number) => `${n} ${n === 1 ? "document" : "documents"}`,
    // 卡片下面那一行的两个小胶囊
    kbActions: (name: string) => `More actions for ${name}`,
    editKb: "Edit",
    removeKbShort: "Delete",
    switchTo: "Switch library",
    docsTitle: "Documents",
    upload: "Upload a file",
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
      title: (name: string) => `Delete ${name}?`,
      body: (kb: string) => `It will be removed from "${kb}".`,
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
  // 文档详情 (app/document/[id].tsx): 预览 / 索引文本 (和网页同一套) + 练习这份文档
  document: {
    // Small button next to the Preview / Indexed switch (short word); screen readers get the full sentence
    practice: "Practice",
    practiceLabel: "Practice this document",
    openOriginal: "Open the PDF",
    originalHint: "See the original pages: flip through and zoom in.",
    openFailed: "Couldn't open the file. The Indexed tab shows its text.",
    photosHint: "The photos this document was made from.",
    photoCount: (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`,
  },
  // 学习页的「你的文档」: 每份一行, 点进去练这份文档
  learnDocs: {
    title: "Learning progress",
    progress: (known: number, total: number) => `${known} of ${total} sections known`,
    showAll: (n: number) => `Show all ${n}`,
    showLess: "Show less",
    next: (section: string) => `Next: ${section}`,
    allKnown: "All sections known",
  },
  // 当前知识库还没有文档: 学习页和提问页都放这一块 (features/libraries/empty-prompt.tsx)
  // Light / dark switch next to scan in tab headers (screen reader labels)
  appearance: { toDark: "Switch to dark", toLight: "Switch to light" },
  emptyKb: {
    // 学习页、提问页上的一条淡紫胶囊, 点了去知识库标签直接选文件
    prompt: (name: string) => `${name} is empty.`,
    promptLink: "Add documents",
  },
  // 拍照上传 (app/photos.tsx): 扫描 / 从相册选 → 一页一页认字 → 逐页看一眼、能改 → 放进知识库
  photos: {
    entry: "Scan pages",
    entrySub: "Textbooks, handouts, handwritten notes",
    title: "Scan pages",
    intro: "Snap textbook pages, handouts or handwritten notes. Askfolio reads the text, you check it against the photo, then it goes into your library.",
    scan: "Scan pages",
    album: "Choose from photos",
    more: "Scan more",
    noScanner: "This version of the app can't scan yet. Choose photos instead.",
    docTitle: "Name",
    titlePlaceholder: "e.g. Biology · Chapter 3 handout",
    page: (n: number) => `Page ${n}`,
    waiting: "Waiting…",
    reading: "Reading the text…",
    remove: "Remove page",
    earlier: "Move up",
    later: "Move down",
    checkHint: "Check it against the photo and fix anything it misread.",
    confirm: (n: number) => `Add to library (${n} ${n === 1 ? "page" : "pages"})`,
    skipped: (n: number) => `${n} ${n === 1 ? "page wasn't" : "pages weren't"} read and won't be added.`,
    privacy: "Photos are sent to Google Gemini to read the text. The original photos are kept with your document.",
    discardTitle: "Discard these pages?",
    discardBody: "The text read so far will be lost.",
    discard: "Discard",
    keep: "Keep going",
    /** Our own page camera (features/photos/page-camera.tsx): only shoots when you press the button */
    camera: {
      close: "Close camera",
      done: (n: number) => (n === 0 ? "Done" : `Done (${n})`),
      shutter: "Take photo",
      hint: "Hold the page flat and press the button.",
      tapToRemove: "Tap a page to remove it.",
      full: (n: number) => `That's ${n} pages, the most for one go.`,
      removeShot: (n: number) => `Remove page ${n}`,
      permission: "Askfolio needs the camera to photograph your pages.",
      allow: "Allow camera",
      openSettings: "Open Settings",
    },
  },
  // 从别的 App 分享进来 (微信 / 邮件 / 文件里的 PDF 分享给 Askfolio): 上传页 app/share.tsx
  share: {
    title: "Add to a library",
    to: "Library",
    upload: "Upload",
    noLibrary: "Create a library first, then share the file again.",
    create: "Create a library",
    unsupported: (formats: string) => `Askfolio can't read this kind of file. It takes ${formats}.`,
    tooLarge: (mb: number) => `This file is too big. Files up to ${mb} MB.`,
    failed: "Couldn't upload it. Check your connection and try again.",
  },
  // 扫码登录网页: 标签页右上角的扫码图标进来, 扫网页登录页上的二维码, 确认后网页就以这个账号登录 (entry 是扫码图标的读屏文字)
  qr: {
    entry: "Scan to sign in on the web",
    scanTitle: "Scan the code on the web page",
    scanHint: "Open askfolio on your computer, then point the camera at the QR code on the sign-in page.",
    permission: "Askfolio needs the camera to scan the code on the web page.",
    allow: "Allow camera",
    needsUpdate: "This version of the app can't scan yet. Update to the latest version, or scan the code with your iPhone camera.",
    notOurs: "That's not an Askfolio sign-in code.",
    confirmTitle: "Sign in on the web?",
    confirmBody: "Only confirm if you just opened the sign-in page yourself. Anyone you confirm for gets into your account.",
    device: "Browser",
    account: "Account",
    confirm: "Sign in",
    cancel: "Not me, cancel",
    doneTitle: "Signed in on the web",
    doneBody: "You can go back to your computer.",
    done: "Done",
  },
  me: {
    librariesTile: "libraries",
    /** 「Preferences」那一行右边: 回答长度 · 每轮几题 */
    perRound: (n: number) => `${n} per round`,
    /** 隐私政策 / 用户协议 / 帮助与支持 那一组的小标题 */
    aboutGroup: "About",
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
  // Empty states (no library / no files yet): illustration, title, one line, three steps, a button
  empty: {
    learn: { title: "Practice starts with a document", body: "Upload notes, a book or a spec. Folio turns each section into a few questions." },
    ask: { title: "Nothing to ask yet", body: "Add a document first. Every answer comes from it and cites the source." },
    askNoFiles: { title: "This library is empty", body: "Upload a file and you can ask about it right away." },
    library: { title: "No libraries yet", body: "A library is a folder of documents on one topic: a course, a project, a book." },
    files: { title: "No files yet", body: "Markdown, text, PDF or Word. Each file is split into sections you can ask about and practice." },
    steps: ["Create a library", "Upload your first file", "Start asking or practicing"],
    upload: "Upload file",
  },
  // "More ways" page (from the tile on the Learn tab). Only the concept map works for now
  more: {
    title: "More ways",
    sub: (kb: string) => `${kb} · Beyond practicing one section at a time`,
    soon: "Coming soon",
    graph: { name: "Concept map", desc: "See how the ideas across your files connect" },
    exam: { name: "Mock exam", desc: "A full exam from your files, in the format of a sample paper" },
    coding: { name: "Coding practice", desc: "Write code and get it checked. Best on a computer" },
  },
  // Concept map (mobile: whole map → one area → a sheet for one link; copy shared with the web is in kb.graph)
  graph: {
    eyebrow: (kb: string, docs: number) => `${kb} · ${plural(docs, "file")}`,
    topic: "Topic",
    areaEyebrow: (n: number) => `Area · ${plural(n, "concept")}`,
    linkTitle: "A link",
    linkMeta: (i: number, n: number, area: string) => `${i} / ${n} · with ${area}`,
    buildOnWeb: "Open this library on a computer to build its concept map.",
    conceptUnit: (n: number) => ` ${pluralWord(n, "concept")}`,
    zoomMap: "Zoom in",
    onMap: "See on the map",
    mapHint: "Pinch to see concepts · Tap an area to see its links",
    clusterHint: "Tap a link name for its sources, or a concept below to open its area.",
    noLinks: "This area has no links to other areas yet.",
  },
};
