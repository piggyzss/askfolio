/**
 * Mobile app only (apps/mobile): splash, welcome, the four tabs. Shared copy (sign-in methods, errors, Learn states,
 * Ask blockers and streams, knowledge base form, profile and answer settings) stays in its own file
 */
import { plural } from "../../format";

export const mobile = {
  splash: {
    tagline: "Too much to read? Just ask.",
    // The little cards around Folio (question and practice reuse welcome.demo)
    answerLabel: "Answer",
    source: "notes.md · Effects",
    practiceLabel: "Practice",
    steps: ["Upload", "Ask", "Practice"],
  },
  welcome: {
    eyebrow: "Your AI knowledge base",
    title: "Too much to read?",
    // Second line of the title, in gray
    titleSoft: "Just ask.",
    sub: "Every answer cites its source. Every question comes from your documents.",
    // The three overlapping demo cards: upload → ask → practice
    demo: {
      upload: "01 Upload",
      file: "React notes.md",
      ready: "12 sections ready",
      ask: "02 Ask",
      question: "When does it run?",
      answer: "After the first render",
      practice: "03 Practice",
      quiz: "When does the cleanup run?",
      right: "Before the next effect",
      wrong: "Only on first render",
    },
    phone: "Continue with phone",
    privacy: "We keep only what sign-in needs. Never your email.",
  },
  phone: { title: "Sign in with your phone", back: "Back" },
  tabs: { learn: "Learn", ask: "Ask", library: "Library", me: "Me" },
  home: {
    title: "Learn",
    greeting: { morning: "Good morning,", afternoon: "Good afternoon,", evening: "Good evening," },
    // Second line of the greeting: how many sections are waiting
    waiting: (review: number, fresh: number) =>
      review === 1
        ? "one section misses you."
        : review > 1
          ? `${review} sections miss you.`
          : fresh > 0
            ? `${plural(fresh, "section")} to start.`
            : "you're all caught up.",
    continue: "Continue",
    start: "Start",
    // Eyebrow on the purple card
    continueEyebrow: (doc: string) => `Continue · ${doc}`,
    nextEyebrow: (doc: string) => `Next up · ${doc}`,
    questionOf: (n: number, total: number) => `Question ${n} of ${total}`,
    questions: (n: number) => `${n} questions`,
    shelf: "Your shelf",
    documents: (n: number) => (n === 1 ? "1 document" : `${n} documents`),
    docMeta: (sections: number, known: number, review: number) =>
      `${plural(sections, "section")} · ${review ? `${review} to review` : `${known} known`}`,
    noLibraries: "Create a knowledge base and upload a file, then practice here.",
    // Second line of the greeting when there is no knowledge base yet
    firstTime: "let's add your first document.",
    createFirst: "New knowledge base",
    loadFailed: "Couldn't load. Pull down to try again.",
  },
  ask: {
    title: "Ask",
    greet: "Answers only from your documents.",
    pick: "Knowledge base",
    placeholder: (kb: string) => `Ask about ${kb}…`,
    tryAsking: "Try asking",
    sources: "Sources",
    copy: "Copy",
    copied: "Copied",
    noLibraries: "Create a knowledge base and upload a file first. Then ask anything about it here.",
  },
  library: {
    title: "Library",
    eyebrow: (kbs: number, files: number) => `${kbs} knowledge ${kbs === 1 ? "base" : "bases"} · ${files} ${files === 1 ? "file" : "files"}`,
    greet: "Everything you've given me to read.",
    files: (n: number) => (n === 1 ? "1 file" : `${n} files`),
    indexing: "indexing…",
    empty: "No files yet",
  },
  newLibrary: { close: "Close" },
  me: {
    title: "Me",
    signedInWith: { phone: "Signed in with phone", other: "Signed in" },
    hi: (name: string) => (name ? `Hi, ${name}.` : "Hi."),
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
    steps: ["Create a knowledge base", "Upload a file", "Ask or practice"],
    upload: "Upload file",
  },
  soon: "Coming next",
};
