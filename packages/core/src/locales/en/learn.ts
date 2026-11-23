/** 学习: Learn 标签的界面文字 (题目内容来自后端, 不在这里) */
export const learn = {
  /** 三种题型的名字和一句说明 (parts.tsx 的 MODES 只管图标) */
  modes: {
    quick: { label: "Quick check" },
    explain: { label: "Explain it" },
    cards: { label: "Flashcards" },
  },
  /** 软状态胶囊 */
  states: { new: "New", learning: "Learning", review: "Needs review", familiar: "Familiar", star: "Gold star" },
  /** 做完过一轮的节再练: 按钮是 Try again, 不是 Practice / Start */
  tryAgain: "Try again",
  /** 回到没做完的那一轮的按钮: Continue · 2/10 */
  continueAt: (n: number, total: number) => `Continue · ${n}/${total}`,
  /** 一份文档的进度写成一句话 (model.ts 的 progressText) */
  progress: {
    all: (n: number) => `All ${n} sections known`,
    notStarted: (n: number) => `Not started · ${n} sections`,
    some: (known: number, n: number, review: number) => `${known} of ${n} sections known${review ? ` · ${review} need review` : ""}`,
  },
  /** 练习范围的名字 */
  scope: {
    mixed: "Mixed practice",
    mixedDetail: "Across your documents",
    fromQuestion: "From your question",
    fromReport: "Practice from your report",
    fromReportDetail: "Each question follows from your last answer",
    wholeDocument: "Whole document",
  },
  /** 跳到 Ask 时填进提问框的话 */
  ask: {
    explainMore: (takeaway: string) => `Can you explain more about this: ${takeaway}`,
  },
  // 开一轮时, 后端在出题 (调模型, 要几秒)
  preparing: {
    title: "Writing your questions",
    text: (scope: string) => `Reading “${scope}” and writing 10 questions from it. This takes a few seconds.`,
    steps: { read: "Reading the section", write: "Writing 10 questions", check: "Checking them against your document" },
    /** 从报告开的一轮: 开局只出第一题 */
    report: {
      title: "Getting your practice ready",
      text: "Reading your report, setting a few goals, and writing the first question.",
      steps: { read: "Reading your report", goals: "Setting goals", write: "Writing the first question" },
    },
  },
  empty: {
    waitingTitle: "Almost ready to learn",
    title: "Learning starts with your documents",
    waitingText: "Your documents are still being processed. Topics to learn will show up here once one is ready.",
    text: "Upload a file, and we'll sort it into topics you can practice, with every answer checked against it.",
    upload: "Upload a file",
  },
  home: {
    unfinished: (when: string) => `Unfinished · ${when}`,
    unfinishedDetail: (doc: string, n: number, total: number) => `${doc} · question ${n} of ${total}`,
    /** 从报告开的一轮: 题数不固定 */
    unfinishedReportDetail: (n: number) => `Each question follows your answers · question ${n}`,
    continue: "Continue",
    nextUp: "Next up",
    nextUpDetail: (doc: string) => `${doc} · the next section you don't know well yet`,
    start: "Start",
    caughtUp: "All caught up",
    caughtUpTitle: "You know all your documents well",
    caughtUpDetail: "A mixed round now and then keeps it fresh.",
    practice: "Practice",
    mix: "or mix questions from all your documents",
    documents: "Your documents",
  },
  questionTypes: {
    title: "Question types",
    description: "How questions are picked when you practice.",
    recommended: " · recommended",
    switchHint: "Applies from your next round.",
    options: {
      auto: {
        label: "Automatic",
        text: "Picks by how well you know each section. New → Quick check, learning → Explain it, known → Flashcards.",
      },
      quick: { label: "Always Quick check", text: "Multiple choice. Fast, nothing to type." },
      explain: { label: "Always Explain it", text: "In your own words, with one follow-up." },
      cards: { label: "Always Flashcards", text: "Flip a card and say how well you knew it." },
    },
  },
  docView: {
    back: "All documents",
    practiceWhole: "Practice whole document",
    unfinished: "Unfinished",
    nextUp: "Next up",
    stoppedHere: (when: string) => `You stopped here ${when}`,
    nextUpDetail: "The next section you don't know well yet, in order",
    start: "Start",
    caughtUp: "All caught up",
    caughtUpTitle: "You know this document well",
    caughtUpDetail: "Practice the whole document now and then to keep it fresh.",
    sections: "Sections",
    find: "Find a section",
    matches: (n: number, total: number) => `${n} of ${total} sections match`,
    continue: "Continue",
    practice: "Practice",
  },
  drawer: {
    meta: (number: string, total: number, doc: string) => `Section ${number} of ${total} · ${doc}`,
    practice: "Practice this section",
    /** 状态胶囊旁的一句依据 */
    reason: {
      new: "Not practiced yet",
      learning: (right: number, total: number) => `In progress · ${right} of ${total} right so far`,
      scored: (right: number, total: number, date: string) => `${right} of ${total} right last time · ${date}`,
      allRight: (total: number, date: string) => (total === 1 ? `Right last time · ${date}` : `All ${total} right last time · ${date}`),
    },
    pastQuestions: "Your past questions",
    noPast: "Nothing yet. Questions you answer on this section will show up here.",
  },
  round: {
    end: "End this round",
    // Starting a round failed (the model was busy): start it again without leaving the page
    tryAgain: "Try again",
    /** 系统为什么选这种题型 */
    reasons: {
      quick: "Picked because this section is new",
      explain: "Picked because you're still learning this",
      cards: "Picked because you know this one",
    },
    yourDefault: "Your default, set on the Learn home",
    progress: (n: number, total: number) => `Question ${n} of ${total}`,
    question: (n: number) => `Question ${n}`,
    askAbout: "Ask about this",
    seeSummary: "See what you picked up",
    nextQuestion: "Next question",
    skip: "Skip",
  },
  typePicker: {
    auto: "auto",
  },
  choice: {
    choices: "Choices",
    right: "Nice, that's it.",
    wrong: "Not quite. Here's the idea:",
    check: "Check answer",
  },
  explain: {
    placeholder: "Write it the way you'd explain it to a friend…",
    answerLabel: "Your answer",
    notSure: "I'm not sure",
    submit: "Submit",
    covered: "You covered",
    missing: "One thing missing",
    followUp: "Follow-up",
    followUpPlaceholder: "A sentence or two is enough",
    followUpLabel: "Your answer to the follow-up",
    skipFollowUp: "Skip follow-up",
    answer: "Answer",
    gotIt: "That's the missing piece.",
    // Voice answer: the mic next to the box (system speech recognition; the text can be edited before submitting)
    speak: "Say your answer",
    stopSpeaking: "Stop listening",
    // After speaking: the model fixes misheard words against the source (e.g. a Chinese homophone for "webpack")
    polishing: "Fixing misheard words…",
    // Grading is taking longer than usual (shown after a few seconds)
    slow: "Folio is reading it carefully — a few more seconds.",
    // The small switch next to the mic: which language to listen for
    speechLanguage: (name: string) => `Listening in ${name}. Tap to switch.`,
    // Why voice input stopped (shown next to the mic)
    speechErrors: {
      denied: "Microphone is blocked. Allow it in the address bar, and in System Settings → Privacy → Microphone for this browser.",
      noMic: "No microphone found.",
      network: "The browser's speech service can't be reached. Chrome needs access to Google; try Safari, or type instead.",
      noSpeech: "Didn't hear anything. Tap the mic and try again.",
      // Listening, but nothing came back after a few seconds
      noSound: "No sound is reaching the browser. Check System Settings → Privacy → Microphone for this browser, and which microphone it uses (chrome://settings/content/microphone).",
      noReply: "The browser heard you, but its speech service didn't reply. Chrome sends audio to Google; if Google is hard to reach on your network, try Safari or type instead.",
      other: "Voice input stopped. Try again, or type instead.",
    },
    missingPiece: "Here's the missing piece:",
  },
  cards: {
    showQuestion: "Show the question",
    showAnswer: "Show the answer",
    tapToSee: "Tap to see the answer",
    answer: "Answer",
    seeQuestion: "See the question",
    fromDocs: "From your documents",
    howWell: "How well did you know it?",
    pickOne: "Pick one to go to the next card.",
    ratings: { sad: "Still learning", happy: "Almost", wow: "Knew it" },
    thinkFirst: "Think of the answer first, then tap the card to check it.",
    skip: "Skip this card",
  },
  summary: {
    roundDone: (name: string) => `Round done · ${name}`,
    goals: (known: number, total: number) => `Goals: ${known} of ${total} got it.`,
    goalsLater: (titles: string) => ` Next time: ${titles}.`,
    seeReport: "See the updated report",
    title: "What you picked up",
    worthAnotherLook: "Worth another look: ",
    keepGoing: "Keep going",
    next: (section: string) => `Next: ${section}`,
    askMissed: "Ask about what you missed",
    done: "Done",
  },
  /** A round started from the study report: the model picks each next step (docs/ideas/done/adaptive-tutor.md) */
  adaptive: {
    goals: "Goals for this round",
    notStarted: "Not started",
    status: { practicing: "Practicing", known: "Got it", later: "Next time" },
    lesson: (goal: string) => `A short explanation first · ${goal}`,
    gotIt: "Got it, continue",
    preparing: "Picking your next question…",
    next: "Next",
  },
  /** Study report for one knowledge base (generated by hand, a snapshot is kept each time) */
  report: {
    open: "Study report",
    title: "Study report",
    description: "How far you've come with this knowledge base. Numbers come from your practice; the short comment is written by the model.",
    none: "No report yet. Generate one to see what you know, what's worth another look, and what to practice next.",
    generate: "Generate report",
    regenerate: "Generate a new one",
    generating: "Writing your report…",
    generatedAt: (when: string) => `Generated ${when}`,
    stats: { known: "Known", practiced: "Practiced", correct: "Correct", days: "Days studied", asked: "Questions asked" },
    ofTotal: (n: number, total: number) => `${n} of ${total} sections`,
    sinceLast: (practiced: number, known: number) =>
      `Since your last report: ${practiced >= 0 ? "+" : ""}${practiced} practiced, ${known >= 0 ? "+" : ""}${known} known.`,
    mastery: "Where each section stands",
    weak: "Worth another look",
    lastMissed: "Last missed: ",
    strong: "Gold stars",
    next: "Up next",
    practice: "Practice",
    practiceRound: "Practice with this report",
    asked: "You asked about",
    nothingYet: "You haven't practiced here yet. Start with the first section below.",
    back: "Back",
  },
};
