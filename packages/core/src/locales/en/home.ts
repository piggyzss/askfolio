import { MAX_DOCUMENTS_PER_USER, MAX_PAGES_PER_USER } from "../../formats";

/** 首页: 主视觉, How it works. 带 *星号* 的片段是强调 (components/ui/rich.tsx), \n 是换行 */
export const home = {
  eyebrow: "AI knowledge base",
  title: "Too much to read?\nJust ask {askfolio}",
  lead: [
    "Create a library and *upload your files*.",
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
  /**
   * 没登录时首页的落地页部分 (features/home/components/landing/): 首屏 + 宣传片 + 卖点 + 价格 + 常见问题.
   * 价格数字不写在这里, 来自 apps/web/src/lib/marketing.ts (涨价那天改一处)
   */
  landing: {
    eyebrow: "AI study app",
    title: "Turn your notes\ninto a *tutor.*",
    lead: [
      "Upload PDFs, docs or a photo of a page.",
      "*Ask anything* and see the exact source. Then *practice* with an AI tutor that quizzes you on them.",
    ],
    appStore: { small: "Download on the", big: "App Store", soon: "Coming soon to the App Store" },
    useWeb: "Use on the web",
    note: (launchPrice: string | null) =>
      launchPrice ? `iPhone & iPad · launch price ${launchPrice} · pay once` : "iPhone & iPad · pay once, no subscription",
    heroVideo: "Askfolio on iPhone: a question answered with sources, then sections leveling up",
    tour: { title: "See it in a minute", description: "The 70-second tour, with sound.", video: "Askfolio tour video" },
    connect: {
      eyebrow: "MCP server",
      title: "Use your libraries in Claude Code and Cursor",
      description: "Add Askfolio as an MCP server. Your coding assistant can then search your specs, design notes and framework docs while it works, and cite the page it used.",
      clients: ["Claude Code", "Cursor", "VS Code", "Any MCP client"],
      cta: "Set up MCP",
      demo: {
        prompt: "Look up the coupon rules in my Askfolio specs, then implement them.",
        call: "askfolio - search (MCP)(query: \"coupon stacking rules\")",
        source: "[1] pricing-spec.pdf · 4.2 Stacking",
        answer: "Coupons of the same type don't stack; a store coupon and a platform coupon can [1]. Implementing that in applyCoupons()…",
      },
    },
    features: {
      title: "What makes it different",
      description: "Built for studying from your own materials.",
      items: [
        { title: "Answers with sources", text: "Every answer comes from your notes and points to the exact passage.", alt: "An answer with numbered sources" },
        {
          title: "An AI tutor that quizzes you",
          text: "Questions written from each section. Explain it your way and see exactly what you missed.",
          alt: "An explanation checked against the notes",
        },
        { title: "Know what to review", text: "Every section levels up as you practice. Your study report says what's next.", alt: "A study report" },
      ],
    },
    pricing: {
      title: "Pricing",
      description: "One price. No subscription.",
      launch: "Launch price",
      launchText: (regular: string) => `For the first 4 weeks on the App Store, then ${regular}. Pay once, use it on iPhone and iPad.`,
      regularText: "Pay once, use it on iPhone and iPad.",
      included: [
        "Free AI answers every day, no setup",
        "Bring your own API key for more",
        "Practice rounds, flashcards and a study report",
        "Scan pages with your camera",
        "Use it on the web with the same account",
      ],
    },
    faq: {
      title: "Questions",
      items: [
        {
          q: "Is it a subscription?",
          a: "No. You pay once on the App Store. Free AI answers every day are included, and if you want more, you can add your own API key.",
        },
        {
          q: "Where are my notes stored?",
          a: "In your private library on our servers. When you ask a question, only the passages needed for the answer are sent to the AI model. You can delete any document, or your whole account, at any time.",
        },
        {
          q: "Can I use my own AI model?",
          a: "Yes. In Settings, open Model & usage, pick a provider (OpenAI, Anthropic, Google Gemini, DeepSeek, Qwen or OpenRouter) and paste your API key. It's stored encrypted.",
        },
        {
          q: "What can I upload?",
          a: `PDF, Word (.docx), Markdown and plain text files up to 4 MB, a link to a web page, or photos of pages taken in the app. Up to ${MAX_DOCUMENTS_PER_USER} documents (about ${MAX_PAGES_PER_USER.toLocaleString("en-US")} pages) in total.`,
        },
      ],
    },
  },
  /** 首页取不到知识库列表时 */
  loadError: {
    title: "Couldn't load your libraries",
    body: "Something went wrong on our side. Refresh the page to try again.",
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
