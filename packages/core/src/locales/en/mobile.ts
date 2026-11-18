/** Mobile app only (apps/mobile): splash, welcome, home. Shared copy (sign-in methods, errors, Learn states) stays in its own file */
export const mobile = {
  splash: { tagline: "Too much to read? Just ask." },
  welcome: {
    eyebrow: "Your AI knowledge base",
    // The *starred* word is in brand purple
    title: "Turn your documents into\nknowledge you can ask and *practice*",
    sub: "Every answer cites its source. Every question comes from your documents.",
    steps: [
      { name: "Upload files", desc: "Markdown, PDF or Word" },
      { name: "Ask", desc: "Answers come only from your documents, with sources" },
      { name: "Practice", desc: "A few questions per topic, checked against the source" },
    ],
    phone: "Continue with phone",
    privacy: "We keep only what sign-in needs. Never your email.",
  },
  phone: { title: "Sign in with your phone", back: "Back" },
  tabs: { learn: "Learn", ask: "Ask", library: "Knowledge bases", me: "Me" },
  home: {
    title: "Learn",
    // Status under the title, from Learn's section states
    status: (unfinished: number, review: number, fresh: number) =>
      [unfinished && `${unfinished} unfinished`, review && `${review} to review`, fresh && `${fresh} not started`].filter(Boolean).join(" · ") || "All caught up",
    nextUp: "Next up",
    questions: (n: number) => `${n} questions`,
    known: (known: number, total: number) => `${known} / ${total} sections known`,
    start: "Start practice",
    mix: "Mixed practice",
    unfinished: (n: number, total: number) => `Unfinished · question ${n} of ${total}`,
    continue: "Continue",
    myLibraries: "My knowledge bases",
    all: (n: number) => `All ${n}`,
    percentKnown: (p: number) => `${p}% known`,
    noLibraries: "Create a knowledge base on the web, upload files, then practice here.",
    loadFailed: "Couldn't load. Pull down to try again.",
  },
  soon: "Coming next",
  me: { signOut: "Sign out" },
};
