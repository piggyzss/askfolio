/** 首页: 主视觉, How it works. 带 *星号* 的片段是强调 (components/ui/rich.tsx), \n 是换行 */
export const home = {
  eyebrow: "AI knowledge base",
  title: "Too much to read?\nJust ask {askfolio}",
  lead: [
    "Create a knowledge base and *upload your files*.",
    "*Ask questions* and get answers with sources, then *learn what's inside* in short rounds of questions.",
  ],
  howItWorks: {
    title: "How it works",
    description: "From a pile of files to answers, and to knowing what is in them.",
    steps: [
      { title: "Upload your files", text: "Drop in Markdown, PDF or Word documents: handbooks, notes, specs." },
      { title: "We index them", text: "Each file is split into passages in the background, ready to be searched." },
      { title: "Ask, get cited answers", text: "Answers come from your documents, with numbered sources you can open." },
      { title: "Learn what's inside", text: "Short rounds of questions on each topic, checked against your files. No scores." },
    ],
  },
  /** 首页取不到知识库列表时 */
  loadError: {
    title: "Couldn't load your knowledge bases",
    body: "Something went wrong on our side. Refresh the page to try again.",
  },
  publicSection: {
    title: "Public knowledge bases",
    description: "Shared by other people. You can read them, but not edit.",
  },
  /**
   * 主视觉右边会动的问答卡片 (features/home/components/answer-preview-card.tsx), 每轮换一组.
   * answer 里: *星号* 包住的字是墨色强调, [1] [2] 是引用角标 (对应 sources 的第几个)
   */
  preview: {
    docs: (n: number) => `${n} docs`,
    scenes: [
      {
        kb: "Product handbook",
        docs: 12,
        question: "What's the refund policy for annual plans?",
        answer: "Annual plans can be refunded in full within *30 days* of purchase[1]. After that, unused months become *account credit*[2].",
        sources: ["billing-faq.md", "terms-2026.md"],
      },
      {
        kb: "ML research notes",
        docs: 18,
        question: "Which embedding model did we pick for search?",
        answer: "We switched to the *small embedding model*[1]: recall within 2% of the large one at *a fifth of the cost*[2].",
        sources: ["embed-eval.md", "costs.md"],
      },
      {
        kb: "Frontend guide",
        docs: 24,
        question: "How should a new page fetch its data?",
        answer: "Fetch in a *Server Component* with async/await[1]. Fetch on the client only for *live updates*, like polling[2].",
        sources: ["data-fetching.md", "polling.md"],
      },
      {
        kb: "API runbook",
        docs: 9,
        question: "What do we do when the job queue backs up?",
        answer: "Check *worker health* on the dashboard first[1]. If leases keep expiring, *scale to 4 workers* before retrying[2].",
        sources: ["queue-runbook.md", "scaling.md"],
      },
      {
        kb: "Design system",
        docs: 31,
        question: "When should I use the primary button?",
        answer: "Only for the *main action* of a section, one per block[1]. Everything else uses the *secondary or ghost* style[2].",
        sources: ["buttons.md", "layout-rules.md"],
      },
      {
        kb: "PM playbook",
        docs: 15,
        question: "How do we prioritize the roadmap?",
        answer: "Each idea is scored by *reach × impact ÷ effort*[1], and the top ten are reviewed with engineering *every quarter*[2].",
        sources: ["priorities.md", "planning.md"],
      },
    ] as { kb: string; docs: number; question: string; answer: string; sources: [string, string] }[],
  },
};
