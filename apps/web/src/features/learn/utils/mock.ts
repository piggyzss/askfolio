/**
 * Learn 标签的假数据: 先把界面做出来, 再用 LangGraph 换成真的 (章节来自文档, 题目按章节出, 讲解对照原文).
 * 数据形状和规则在 model.ts; 这里只有数据, 以及要查数据的几个函数. 产品形态见 docs/ideas/learning-loop.md.
 */

import type { Dictionary } from "@/locales";
import type { ChoiceQuestion, ExplainQuestion, FlashCard, LearnDocument, Mode, PastQuestion, Question, Section, SectionState, Source, Unfinished } from "./model";

/** 一节的状态 (按章节名在假数据里找; 混合练习按每道题的出处定题型) */
export function stateOfSection(sectionTitle: string): SectionState | undefined {
  for (const d of DOCUMENTS) {
    const s = d.sections.find((x) => x.title === sectionTitle);
    if (s) return s.state;
  }
  return undefined;
}

const EFFECTS_DOC: Source = {
  name: "effects.md",
  before: "…React will ",
  highlight: "call your cleanup function before the Effect runs again",
  after: ", and one final time when the component unmounts.",
};
const RULES_DOC: Source = {
  name: "rules-of-hooks.md",
  before: "Hooks rely on a stable call order: ",
  highlight: "React matches each Hook call to its state by position",
  after: ", so calling a Hook inside a condition shifts every Hook after it.",
};
const DEPS_DOC: Source = {
  name: "effects.md",
  before: "Objects and functions are new on every render, so ",
  highlight: "an object in the dependency array makes the Effect run every time",
  after: ". Move it inside the Effect, or depend on its primitive fields.",
};

const MD = "text/markdown";
const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// 假数据的摘要和关键词: 只有 useEffect 那一节写了真的, 其他节按标题拼一句占位
const EXCERPTS: Record<string, { excerpt: string; keywords: string[]; rest?: string[] }> = {
  "useEffect and cleanup": {
    excerpt:
      "Effects let you synchronize a component with an external system. React will call your cleanup function before the Effect runs again, and once more when the component unmounts.",
    rest: [
      "Some Effects need to stop or undo whatever they were doing. For example, a connection should be closed and a subscription should be removed. To do this, return a cleanup function from your Effect.",
      "In development, React runs setup and cleanup one extra time right after the component mounts. This is a stress test: if the Effect breaks when it runs twice, the cleanup is probably missing something.",
      "Keep each Effect focused on one external system. If two pieces of logic have different dependencies, split them into two Effects so that one doesn't re-run because of the other.",
    ],
    keywords: ["cleanup", "dependencies", "unmount", "subscriptions"],
  },
};

const sections = (titles: string[], states: string): Section[] =>
  titles.map((title, i) => ({
    id: `${i}`,
    title,
    state: ({ f: "familiar", p: "learning", s: "star" } as Record<string, SectionState>)[states[i]] ?? "new",
    text: [
      EXCERPTS[title]?.excerpt ?? `This section explains ${title.toLowerCase()}, with examples from the document.`,
      ...(EXCERPTS[title]?.rest ?? [
        `The rest of the section walks through ${title.toLowerCase()} step by step, starting from a small example and building up to the cases you meet in real projects.`,
        "It ends with a short list of common mistakes and how to spot them.",
      ]),
    ],
    keywords: EXCERPTS[title]?.keywords ?? title.toLowerCase().split(/\s+/).slice(0, 3),
    minutes: 2 + (i % 4),
  }));

/** 答过的题 (假数据: 只有练过的节有). 以后来自作答记录 - 也就是算软状态用的那份数据 */
export function pastQuestions(section: Section): PastQuestion[] {
  if (section.state === "new") return [];
  return [
    { prompt: QUICK[0].prompt, right: true, date: "Nov 14", mode: "quick" },
    { prompt: QUICK[2].prompt, right: true, date: "Nov 14", mode: "quick" },
    { prompt: EXPLAIN[1].prompt, right: section.state !== "learning", date: "Nov 14", mode: "explain" },
  ];
}

/** 这一节为什么是这个状态 (章节抽屉里状态胶囊旁的一句依据). 句子来自 locales (learn.drawer.reason), 数字和日期是假数据 */
export function stateReason(section: Section, copy: Dictionary["learn"]["drawer"]["reason"]): string {
  switch (section.state) {
    case "new":
      return copy.new;
    case "learning":
      return copy.learning(2, 3, "Nov 14");
    case "familiar":
      return copy.familiar("Nov 14");
    case "star":
      return copy.star("Nov 9", "Nov 14");
  }
}

export const DOCUMENTS: LearnDocument[] = [
  {
    id: "react",
    title: "React handbook",
    contentType: MD,
    sections: sections(
      ["Rules of Hooks", "useState", "useEffect and cleanup", "Dependency arrays", "Custom hooks", "Context", "Refs", "Reducers", "Suspense", "Transitions", "Server components", "Testing"],
      "sfpp....pf..",
    ),
  },
  {
    id: "postgres",
    title: "Postgres tuning guide",
    contentType: PDF,
    sections: sections(["Reading EXPLAIN", "Indexes", "Partial indexes", "Vacuum", "Connection pooling", "Memory settings", "Partitioning", "Replication", "Monitoring"], "........."),
  },
  {
    id: "onboarding",
    title: "Team onboarding",
    contentType: DOCX,
    sections: sections(["First week", "Tools and access", "Code review", "On-call", "Release process", "Who to ask"], "ssssss"),
  },
  {
    id: "design",
    title: "System design notes",
    contentType: MD,
    sections: sections(["Caching", "Queues", "Rate limiting", "Sharding", "Consistency", "Idempotency", "Backpressure", "Observability", "Failure modes", "Capacity planning"], "pp........"),
  },
];

/**
 * 上次没做完的一轮: Continue 就是回到它 (停在没答的那一题, 前面答过的还在).
 * 以后是 LangGraph 的一个 thread, 状态存在 checkpointer 里; 没有没做完的一轮时为 null, Continue 不显示
 */
export const UNFINISHED: Unfinished = {
  docId: "react",
  sectionId: "2",
  answered: 1,
  when: "2 days ago",
};

// 假数据只写了一套题 (Hooks), 练什么都用它; 换成真数据后按选中的范围 (一节 / 一份文档 / 混合) 检索原文出题
const QUICK: ChoiceQuestion[] = [
  {
    kind: "choice",
    id: "q1",
    prompt: "When does React run the cleanup function returned from useEffect?",
    choices: ["Only when the component unmounts", "Before the effect re-runs, and on unmount", "After every render, before painting"],
    answer: 1,
    takeaway: "Cleanup runs before the effect re-runs, and on unmount",
    explanation: "React cleans up the previous effect before running it again [1], and once more when the component leaves the screen [1].",
    sources: [EFFECTS_DOC],
    from: { doc: "React handbook", section: "useEffect and cleanup" },
  },
  {
    kind: "choice",
    id: "q2",
    prompt: "Why must Hooks be called in the same order on every render?",
    choices: ["React matches each Hook to its state by position", "Hooks are sorted alphabetically", "It only matters in strict mode"],
    answer: 0,
    takeaway: "Hooks are matched to their state by call order",
    explanation: "React keeps Hook state in a list and matches each call by its position [1]. A Hook inside a condition shifts every Hook after it [1].",
    sources: [RULES_DOC],
    from: { doc: "React handbook", section: "Rules of Hooks" },
  },
  {
    kind: "choice",
    id: "q3",
    prompt: "An Effect depends on an object created during render. What happens?",
    choices: ["It runs once", "It runs after every render", "React throws a warning and skips it"],
    answer: 1,
    takeaway: "Objects in the dependency array re-run the Effect every time",
    explanation: "The object is new on every render, so React sees a changed dependency each time [1].",
    sources: [DEPS_DOC],
    from: { doc: "React handbook", section: "Dependency arrays" },
  },
];

// 第 n 题在每一套里都出自同一节 (假数据): 不管哪种题型, 第 n 题讲的都是同一节
const EXPLAIN: ExplainQuestion[] = [
  {
    kind: "explain",
    id: "e2",
    prompt: "Explain when an Effect's cleanup runs, and why.",
    covered: "Cleanup runs when the component unmounts [1].",
    missing: "It also runs before the Effect re-runs with new dependencies [1].",
    followUp: "If a dependency changes three times, how many times does cleanup run before unmount?",
    takeaway: "Cleanup runs before every re-run, not only on unmount",
    explanation: "Three times: once before each re-run, then once more on unmount [1].",
    sources: [EFFECTS_DOC],
    from: { doc: "React handbook", section: "useEffect and cleanup" },
  },
  {
    kind: "explain",
    id: "e1",
    prompt: "In your own words: why must Hooks be called in the same order on every render?",
    covered: "State is matched to each Hook by its position [1].",
    missing: "What a condition does: a Hook inside an if shifts every Hook after it, so they read the wrong state [1].",
    followUp: "So what would go wrong if useState were called only when a prop is true?",
    takeaway: "Hooks are matched to their state by call order",
    explanation: "Right: the next Hook would read the state of the one that was skipped [1].",
    sources: [RULES_DOC],
    from: { doc: "React handbook", section: "Rules of Hooks" },
  },
];

const CARDS: FlashCard[] = [
  {
    kind: "card",
    id: "c1",
    front: "When does an Effect's cleanup run?",
    back: "Before the Effect runs again, and once more on unmount.",
    takeaway: "Cleanup runs before every re-run, and on unmount",
    explanation: "Cleanup runs before the Effect runs again, and on unmount [1].",
    sources: [EFFECTS_DOC],
    from: { doc: "React handbook", section: "useEffect and cleanup" },
  },
  {
    kind: "card",
    id: "c2",
    front: "Why can't a Hook live inside an if?",
    back: "React matches Hooks to their state by call order. A skipped Hook shifts every Hook after it.",
    takeaway: "Hooks are matched to their state by call order",
    explanation: "React matches each Hook call to its state by position [1].",
    sources: [RULES_DOC],
    from: { doc: "React handbook", section: "Rules of Hooks" },
  },
  {
    kind: "card",
    id: "c3",
    front: "An object in the dependency array…",
    back: "…makes the Effect run after every render, because the object is new each time.",
    takeaway: "Objects in the dependency array re-run the Effect every time",
    explanation: "Objects are new on every render, so the dependency always looks changed [1].",
    sources: [DEPS_DOC],
    from: { doc: "React handbook", section: "Dependency arrays" },
  },
];

const BY_MODE: Record<Mode, Question[]> = { quick: QUICK, explain: EXPLAIN, cards: CARDS };

export function questionsFor(mode: Mode): Question[] {
  return BY_MODE[mode];
}
