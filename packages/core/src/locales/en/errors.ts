/**
 * 出错页, 404, 后端错误码对应的提示.
 * codes 由 api/errors.ts 的 errorMessage() 按错误码取用 (哪个错误码用哪一句, 在那里对应).
 */
import { formatTime } from "../../format";

export const errors = {
  backHome: "Back to home",
  /** 超过上限 / 额度用完的提示里, 主句下面的一行小字和「升级」按钮 (api/limits.ts) */
  limits: {
    // 每天的额度: 主句已经说了「今天用完了」, 小字只补什么时候恢复 (后端给的 ISO 时间, 按这种语言的写法显示当地时间)
    resetsAt: (iso: string) => `Resets at ${formatTime(iso, "en")}.`,
    // 入口旁边 (拍照、添加网页): 用完之前先让人知道还剩多少
    leftToday: (left: number, limit: number) => `${left} of ${limit} left today`,
    // 字数超了: 主句说了上限, 小字说这一份有多少
    chars: (used: number) => `This one has ${used.toLocaleString("en-US")}.`,
    upgrade: "Upgrade to Pro",
  },
  page: {
    eyebrow: "Error",
    title: "Something went wrong",
    description: "We couldn't load this page. It's usually temporary. Try again, or go back to your libraries.",
    errorId: (id: string) => `Error ID: ${id}`,
    details: "Details (development only)",
    retry: "Try again",
    retrying: "Retrying…",
  },
  notFound: {
    eyebrow: "404",
    title: "Page not found",
    description: "This page doesn't exist, or you don't have access to it.",
  },
  codes: {
    internal: "Something went wrong on our side. Try again.",
    validationFailed: "Some of the input isn't valid. Check it and try again.",
    unauthorized: "Your session has ended. Sign in again.",
    notAvailable: "This action isn't available.",
    kbNotFound: "This library no longer exists.",
    kbHasNoDocuments: "Upload a document first, then ask about it.",
    kbNotReady: "None of your documents are ready yet.",
    documentNotFound: "This document no longer exists.",
    unsupportedFileTypeOf: (allowed: string[]) => `Only ${allowed.join(", ")} files are supported.`,
    unsupportedFileType: "This file type isn't supported.",
    fileTooLargeMax: (max: string) => `Files can be up to ${max}.`,
    fileTooLarge: "This file is too large.",
    documentNotRetryable: "Only documents that failed can be retried.",
    documentUnreadable: "This file isn't UTF-8 text, so it can't be shown here.",
    publicLibraryNotAdded: "Add this public library to your libraries first.",
    publicLibraryLimit: "You've added the most public libraries you can. Remove one first.",
    publicLibraryLimitOf: (n: number) => `You can add up to ${n} public libraries. Remove one first.`,
    documentTooLong: "This document has too much text. Split it into smaller files and upload them separately.",
    documentTooLongMax: (max: string) =>
      `This document has more than ${max} characters, the limit for one document. Split it into smaller files and upload them separately.`,
    llmNotConfigured: "Q&A isn't set up on this server yet.",
    // 只在本地开发时接在 llmNotConfigured 后面
    llmNotConfiguredDevHint: " Set ASKFOLIO_LLM_API_KEY in services/api/.env, then restart the backend.",
    llmUnavailable: "The model is busy right now. Try again in a moment.",
    llmRequestRejected: "The model rejected the request. This is a problem on our side.",
    freeTurnsExhausted: "You've used today's free answers. Add your own API key in Settings, or come back tomorrow.",
    // 只用网页的人: 网页每天 limit 次, 在 App 里登录过一次就是 appLimit 次
    freeTurnsExhaustedWeb: (limit: number, appLimit: number) =>
      `You've used today's ${limit} free answers on the web. Sign in once in the Askfolio iPhone app to get ${appLimit} a day everywhere, add your own API key in Settings, or come back tomorrow.`,
    userLlmRejected: "Your model provider rejected the request. Check your API key, balance and model name in Settings.",
    credentialsNotConfigured: "Saving API keys isn't set up on this server yet.",
    apiKeyRequired: "Enter an API key for this provider.",
    purchaseInvalid: "We couldn't confirm this purchase with the App Store yet. We'll check again next time you open the app.",
    purchaseTaken: "This purchase was already added to another account.",
    phoneCodeInvalid: "That code is wrong or has expired. Check the latest text message, or get a new code.",
    phoneCodeTooFrequent: "Too many tries. Please wait a bit and try again.",
    phoneCodeTooFrequentIn: (seconds: number) =>
      seconds < 60
        ? `Too many tries. Try again in ${seconds} seconds.`
        : seconds < 3600
          ? `Too many tries. Try again in ${Math.ceil(seconds / 60)} minutes.`
          : `Too many tries. Try again in ${Math.ceil(seconds / 3600)} hours.`,
    phoneNumberRejected: "This number can't receive verification codes. Try another one.",
    phoneSignInUnavailable: "Phone sign-in isn't available right now. Try again later, or continue with GitHub or Google.",
    sessionExpired: "You've been signed out. Please sign in again.",
    signInCodeInvalid: "Sign-in didn't finish. Please try again.",
    appleSignInFailed: "Couldn't sign in with Apple. Please try again.",
    appleSignInUnavailable: "Sign in with Apple isn't available right now. Try another way to sign in.",
    signInUnavailable: "Sign-in isn't available right now. Please try again later.",
    roundNotFound: "This round couldn't be found. It may have expired — start a new one.",
    examNotFound: "This exam couldn't be found.",
    examSubmitted: "This exam was already submitted.",
    reviewCardNotFound: "This card couldn't be found. Refresh the page.",
    graphBuilding: "The concept map is being built or was just built. Try again in a few minutes.",
    codingNotFound: "This exercise couldn't be found.",
    sandboxUnavailable: "Running code isn't available on this server.",
    roundAnswerConflict: "This question was already answered. Showing where you are now.",
    nothingToLearn: "There's nothing to practice here yet. Add a document and wait until it's ready.",
    learnRoundsExhausted: "You've used today's free practice rounds. They reset tomorrow, or add your own API key in Settings.",
    learnGenerationFailed: "Couldn't prepare this step. Please try again.",
    sectionNotFound: "This section isn't there anymore. The document may have been updated.",
    reportNotFound: "That study report isn't there anymore. Generate a new one and try again.",
    roundCallLimit: "This round has hit its limit. Start a new round to keep practicing.",
    avatarNotFound: "No uploaded avatar.",
    avatarTooLarge: "That image is too large. Try a smaller one.",
    avatarUnsupported: "Use a PNG, JPEG or WebP image.",
    // Photo upload (snap textbook pages / notes)
    photoPageNotFound: "This photo has expired or was already added. Take it again.",
    photoUnsupported: "This isn't a photo Askfolio can read. Use a JPEG, PNG or WebP image.",
    photoTooBlurry: "This photo is too blurry to read. Hold steady and take it again.",
    photoUnreadable: "Couldn't read any text on this photo. Try again with the page flat and well lit, or type it in.",
    photoPagesExhausted: "You've scanned the maximum number of pages for today. Try again tomorrow.",
    photoPagesExhaustedMax: (n: number) => `You've scanned ${n} pages today, the daily maximum. Try again tomorrow.`,
    storageDocumentsFull: (n: number) => `You've reached the limit of ${n} documents. Delete some to add new ones. Your existing documents still work as usual.`,
    storagePagesFull: (n: number) => `Your documents add up to about ${n.toLocaleString("en-US")} pages, the limit. Delete some to add new ones. Your existing documents still work as usual.`,
    storageFull: "You've reached your storage limit. Delete some documents to add new ones.",
    photosUnavailable: "Photo upload isn't available yet.",
    qrLoginNotFound: "This QR code has expired or was already used. Refresh it on the web page and scan again.",
    appRequired: "This can only be done in the Askfolio app.",
    signInMethodInUse: "That sign-in already belongs to another account with its own libraries. Accounts that both have data can’t be merged.",
    lastSignInMethod: "This is your only way to sign in. Add another one before removing it.",
    signInMethodExists: "You already have one of these linked. Remove it first to link a different one.",
    webOnly: "This can only be done on the Askfolio website.",
    accessTokenLimit: "You have too many access tokens. Revoke one you no longer use first.",
    accessTokenRequiresApp: "Connecting AI tools is for Askfolio app users. Sign in once in the app to unlock it.",
    shareLinksUnavailable: "Sharing links isn't available right now.",
    platformBudgetExhausted: "Free answers are paused for today because of high demand. They're back after midnight UTC, or add your own API key in Settings to keep going.",
    tooManyAnswers: "You already have answers in progress. Wait for one to finish, then try again.",
    memoryNotFound: "That memory isn't there anymore.",
    /** 网页导入 (WEB_PAGE_NOT_IMPORTABLE): 按 details.reason 选一句, 不认识的原因用 generic */
    webPage: {
      generic: "This page can't be imported.",
      blocked_address: "That isn't a public web address. Check the link: it should start with http:// or https://.",
      robots: "This site doesn't allow its pages to be saved by tools like Askfolio, so it can't be imported.",
      robots_unavailable: "We couldn't check whether this site allows importing. Try again in a little while.",
      tdm_reserved: "This site reserves its content from being collected and analyzed, so it can't be imported.",
      ai_prohibited: "This site doesn't allow its content to be used by AI tools, so it can't be imported.",
      no_ai: "This page asks not to be saved or used by AI tools, so it can't be imported.",
      login_required: "This page needs you to sign in, so it can't be imported. Copy the text into a file and upload that instead.",
      not_found: "This page doesn't exist. Check the link and try again.",
      unreachable: "We couldn't reach this site. Check the link, or try again later.",
      timeout: "The site took too long to respond. Try again later.",
      too_large: "This page is too large to import.",
      unsupported_type: "This link isn't a web page (it may be a PDF or another file). Download the file and upload it instead.",
      empty: "No readable text was found on this page. It may only work with JavaScript. Copy the text into a file and upload that instead.",
      daily_limit: "You've reached today's limit for importing web pages. Try again tomorrow.",
      dailyLimitOf: (n: number) => `You've imported ${n} web pages today, the daily maximum. Try again tomorrow.`,
    },
    learnRequiresApp: "Learn on the web is for Askfolio app users. Sign in once in the app to unlock it.",
  },
};
