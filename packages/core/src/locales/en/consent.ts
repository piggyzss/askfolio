/** Consent before AI is used (App Store 5.1.2(i)); kept on the account. The phone shows a full page after sign-in, the web a dialog on first use. */
export const consent = {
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
  /** Web: asked the first time AI is actually used (W2), not on sign-in */
  dialog: {
    title: "Before we use AI",
    sub: "You only need to agree once. It counts on your phone and computer.",
    agree: { ask: "Agree and send", learn: "Agree and start", upload: "Agree and upload", report: "Agree and generate" },
    notNow: "Not now",
  },
};
