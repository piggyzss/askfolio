import type { Dictionary } from "..";

/** 首页. 不是逐句翻译: 按中文习惯重写, 短句, 重点用 *星号* 标出 */
export const home: Dictionary["home"] = {
  eyebrow: "AI 知识库",
  title: "读文档太慢？\n那就问 {askfolio} 吧",
  lead: ["建一个知识库，*上传你的文档*。", "*随时提问*，回答句句有出处；*随时练习*，题目都来自你的文档。"],
  howItWorks: {
    title: "怎么用",
    description: "从一堆文件，到问得出答案、记得住内容。",
    steps: [
      { title: "上传文件", text: "拖进 Markdown、PDF 或 Word：手册、笔记、需求文档都行。" },
      { title: "自动建索引", text: "每个文件在后台切成段落，随时可以检索。" },
      { title: "提问，答案带出处", text: "回答只来自你的文档，编号的来源点开就是原文。" },
      { title: "学会里面的内容", text: "每个主题几道小题，对照原文批改，不打分。" },
    ],
  },
  loadError: {
    title: "知识库列表没加载出来",
    body: "我们这边出了点问题。刷新页面再试一次。",
  },
  publicSection: {
    title: "公开知识库",
    description: "别人分享出来的知识库。可以阅读，不能修改。",
  },
  preview: {
    docs: (n: number) => `${n} 个文档`,
    scenes: [
      {
        kb: "产品手册",
        docs: 12,
        question: "年付套餐怎么退款？",
        answer: "购买后 *30 天内*可以全额退款[1]。超过 30 天，没用完的月份会转成*账户余额*[2]。",
        sources: ["billing-faq.md", "terms-2026.md"],
      },
      {
        kb: "机器学习研究笔记",
        docs: 18,
        question: "搜索最后选了哪个向量模型？",
        answer: "我们换成了*小号向量模型*[1]：召回率和大模型只差 2%，成本只有*五分之一*[2]。",
        sources: ["embed-eval.md", "costs.md"],
      },
      {
        kb: "前端指南",
        docs: 24,
        question: "新页面该怎么取数据？",
        answer: "在 *Server Component* 里用 async/await 取[1]。只有轮询这类*实时更新*才在客户端取[2]。",
        sources: ["data-fetching.md", "polling.md"],
      },
      {
        kb: "API 运维手册",
        docs: 9,
        question: "任务队列堵住了怎么办？",
        answer: "先在监控面板上看 *worker 是否健康*[1]。如果租约一直过期，先*扩到 4 个 worker* 再重试[2]。",
        sources: ["queue-runbook.md", "scaling.md"],
      },
      {
        kb: "设计系统",
        docs: 31,
        question: "什么时候用主按钮？",
        answer: "只用在一个区块的*主操作*上，每块一个[1]。其他按钮都用*次要或透明*样式[2]。",
        sources: ["buttons.md", "layout-rules.md"],
      },
      {
        kb: "产品经理手册",
        docs: 15,
        question: "路线图怎么排优先级？",
        answer: "每个想法按*覆盖面 × 影响 ÷ 工作量*打分[1]，排前十的*每季度*和研发一起过一遍[2]。",
        sources: ["priorities.md", "planning.md"],
      },
    ],
  },
};
