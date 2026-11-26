/** 提问: 提问框, 回答, 引用, 历史. 带 *星号* 的片段是强调 (components/ui/rich.tsx) */

import { plural } from "../../format";

export const ask = {
  panel: {
    newQuestion: "New conversation",
    // 多轮对话: 追问被改写成独立的问题再检索时, 回答上方的一行
    searchedFor: (query: string) => `Searched for “${query}”`,
    moreIdeas: "More ideas",
    quizMe: "Quiz me on this",
    // The answer failed: ask the same question again
    retry: "Retry",
    thinking: "Thinking",
    /** 读屏软件: 回答写完了 */
    answerReady: "Answer ready.",
    openSettings: "Open Settings",
    uploadFile: "Upload a file",
    introBlocked: "Nothing to answer from yet",
    introReady: (kbName: string) => `Answers about ${kbName} show up here`,
  },
  // 「查找过程」: 复杂问题交给智能体时, 回答上面一个能收起的框, 每查一步一行
  steps: {
    title: (n: number) => `Search steps (${n})`,
    plan: "Plan",
    search: (query: string) => `Search “${query}”`,
    listDocuments: "Look at the list of documents",
    outline: (doc: string) => `Open the outline of ${doc}`,
    readSection: (title: string) => `Read “${title}”`,
    listTopics: "Look at the topics in the concept map",
    conceptRelations: (name: string) => `Look up how “${name}” relates to other concepts`,
    check: "Check",
    limit: "Reached the search limit, answering with what was found",
    failed: "didn’t work, trying another way",
    found: (passages: number, docs: number) =>
      passages === 0 ? "nothing found" : `${plural(passages, "passage")} · ${plural(docs, "doc")}`,
    sections: (n: number) => plural(n, "section"),
    docs: (n: number) => plural(n, "document"),
    writing: "Writing the answer",
  },
  // 建议问题: 几组, "More ideas" 在组之间换
  suggestions: [
    ["Summarize these documents", "What topics are covered?", "Where should I start reading?"],
    ["What are the key terms I should know?", "What decisions do these documents describe?", "What is still unclear or open?"],
    ["Give me a one-paragraph overview", "What changed most recently?", "What would a newcomer ask first?"],
  ],
  // 提问框的占位文字 + 还没提问时下面的说明, 按能不能问分几种 (blockers.tsx)
  blockers: {
    empty: {
      placeholder: "Upload a document to start asking…",
      note: "This library has no documents yet. *Upload one* to start asking questions.",
    },
    indexing: {
      placeholder: "Waiting for your documents to finish processing…",
      note: "Your documents are *still being processed*. You can ask once one is ready.",
    },
    failed: {
      placeholder: "No documents are ready to answer from…",
      note: "None of your documents could be processed. *Retry or replace them* in the documents list.",
    },
    ready: {
      placeholder: "Ask anything about this library…",
      note: "Answers come from your documents, with *sources you can open*.",
    },
  },
  composer: {
    label: "Question",
    hint: "Enter to send · Shift + Enter for new line",
    quotaLabel: "Free answers and model",
    stop: "Stop generating",
    send: "Send question",
    // Mobile: the mic in the question box (system speech recognition; the words land in the box, edit before sending)
    speak: "Say your question",
  },
  // 提问框 ⓘ 里的额度说明 (quota.ts)
  quota: {
    ownKey: (model: string) => `Answers use your own key (${model}).`,
    unavailable: "Free answers aren't available on this server. Add your own API key in Settings to ask questions.",
    free: ({ left, limit, model, resets }: { left: number; limit: number; model: string; resets: string }) =>
      `${left} of ${limit} free answers left today (${model}). Resets ${resets}.`,
    thenOwnKey: (model: string) => ` After that, your own key takes over (${model}).`,
    thenAddKey: " After that, add your own API key in Settings to keep asking.",
  },
  // 回答结束时的说明, 以及前端自己判断出的错误 (后端错误码的提示在 errors)
  stream: {
    cutOff: "The answer hit the length limit and was cut off.",
    refused: "The model declined to answer this question.",
    unreadable: "The server sent a response we couldn't read. Try asking again.",
    dropped: "The connection dropped before the answer finished.",
    stopped: "Stopped.",
    unreachable: "Couldn't reach the server. Check your connection and try again.",
  },
  citations: {
    deleted: "This document was deleted",
    sourceLabel: (n: number, filename: string) => `Source ${n}: ${filename}`,
    related: "Related documents",
  },
  history: {
    button: "History",
    title: "History",
    loadFailed: "Couldn't load your history. Close this and try again.",
    loading: "Loading…",
    empty: "Questions you ask will show up here.",
    count: (n: number) => plural(n, "question"),
    lastAsked: "Last asked",
    stopped: "Stopped before the answer finished.",
    earlierFailed: "Couldn't load them.",
    tryAgain: "Try again",
    showEarlier: "Show earlier questions",
  },
};
