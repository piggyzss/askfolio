/**
 * 出错页, 404, 后端错误码对应的提示.
 * codes 由 api/errors.ts 的 errorMessage() 按错误码取用 (哪个错误码用哪一句, 在那里对应).
 */
export const errors = {
  backHome: "Back to home",
  page: {
    eyebrow: "Error",
    title: "Something went wrong",
    description: "We couldn't load this page. It's usually temporary. Try again, or go back to your knowledge bases.",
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
    kbNotFound: "This knowledge base no longer exists.",
    kbHasNoDocuments: "Upload a document first, then ask about it.",
    kbNotReady: "None of your documents are ready yet.",
    documentNotFound: "This document no longer exists.",
    unsupportedFileTypeOf: (allowed: string[]) => `Only ${allowed.join(", ")} files are supported.`,
    unsupportedFileType: "This file type isn't supported.",
    fileTooLargeMax: (max: string) => `Files can be up to ${max}.`,
    fileTooLarge: "This file is too large.",
    documentNotRetryable: "Only documents that failed can be retried.",
    documentUnreadable: "This file isn't UTF-8 text, so it can't be shown here.",
    llmNotConfigured: "Q&A isn't set up on this server yet.",
    // 只在本地开发时接在 llmNotConfigured 后面
    llmNotConfiguredDevHint: " Set ASKFOLIO_LLM_API_KEY in services/api/.env, then restart the backend.",
    llmUnavailable: "The model is busy right now. Try again in a moment.",
    llmRequestRejected: "The model rejected the request. This is a problem on our side.",
    freeTurnsExhausted: "You've used today's free answers. Add your own API key in Settings, or come back tomorrow.",
    userLlmRejected: "Your model provider rejected the request. Check your API key, balance and model name in Settings.",
    credentialsNotConfigured: "Saving API keys isn't set up on this server yet.",
    apiKeyRequired: "Enter an API key for this provider.",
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
  },
};
