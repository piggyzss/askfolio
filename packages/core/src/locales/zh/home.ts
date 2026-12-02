import type { Dictionary } from "..";
import { MAX_DOCUMENTS_PER_USER, MAX_PAGES_PER_USER } from "../../formats";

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
  landing: {
    eyebrow: "AI 学习 App",
    title: "把你的笔记\n变成*私人导师*",
    lead: ["上传 PDF、文档，或者拍一页书。", "*随便问*，回答都标出原文出处；再让 AI 导师*出题考你*。"],
    appStore: { small: "在 App Store", big: "下载", soon: "即将登陆 App Store" },
    useWeb: "在网页上用",
    note: (launchPrice: string | null) => (launchPrice ? `iPhone 和 iPad · 首发价 ${launchPrice} · 一次买断` : "iPhone 和 iPad · 一次买断，没有订阅"),
    heroVideo: "iPhone 上的 Askfolio：回答带出处，然后各节一级级升级",
    tour: { title: "一分钟看懂", description: "70 秒的介绍，有声音。", video: "Askfolio 介绍视频" },
    connect: {
      eyebrow: "MCP 服务",
      title: "在 Claude Code 和 Cursor 里用你的知识库",
      description: "把 Askfolio 添加为 MCP 服务，编程助手写代码时就能自己去查你的需求文档、设计记录和框架文档，并标出用的是哪一页。",
      clients: ["Claude Code", "Cursor", "VS Code", "任何 MCP 客户端"],
      cta: "配置 MCP",
      demo: {
        prompt: "先在我的 Askfolio 需求文档里查优惠券规则，再按它实现。",
        call: "askfolio - search (MCP)(query: \"优惠券叠加规则\")",
        source: "[1] 定价需求.pdf · 4.2 叠加",
        answer: "同类优惠券不能叠加，店铺券和平台券可以叠加 [1]。下面在 applyCoupons() 里实现……",
      },
    },
    features: {
      title: "有什么不一样",
      description: "专为用你自己的资料学习而做。",
      items: [
        { title: "回答都有出处", text: "每个回答都来自你的笔记，标出原文是哪一段。", alt: "带编号出处的回答" },
        { title: "会出题的 AI 导师", text: "按每一节出题。用自己的话讲一遍，看看漏了什么。", alt: "对照笔记批改讲解" },
        { title: "知道该复习什么", text: "越练每一节等级越高，学习报告告诉你下一步。", alt: "学习报告" },
      ],
    },
    pricing: {
      title: "价格",
      description: "一个价格，没有订阅。",
      launch: "首发价",
      launchText: (regular: string) => `App Store 上架后前 4 周，之后 ${regular}。一次买断，iPhone 和 iPad 都能用。`,
      regularText: "一次买断，iPhone 和 iPad 都能用。",
      included: ["每天免费的 AI 回答，不用设置", "想用更多，可以填自己的 API key", "练习、闪卡和学习报告", "用相机拍书页上传", "同一个账号也能在网页上用"],
    },
    faq: {
      title: "常见问题",
      items: [
        { q: "是订阅吗？", a: "不是。在 App Store 一次买断。每天有免费的 AI 回答，想用更多可以填自己的 API key。" },
        {
          q: "我的笔记存在哪？",
          a: "存在我们服务器上你自己的私有知识库里。提问时，只把回答需要的那几段发给 AI 模型。任何文档、甚至整个账号，随时都能删掉。",
        },
        {
          q: "能用自己的 AI 模型吗？",
          a: "能。在设置的「模型和用量」里选服务商（OpenAI、Anthropic、Google Gemini、DeepSeek、通义千问或 OpenRouter），粘贴 API key 即可，key 加密保存。",
        },
        { q: "能上传什么？", a: `4 MB 以内的 PDF、Word（.docx）、Markdown 和纯文本，网页链接，或者在 App 里拍的书页照片。总共最多 ${MAX_DOCUMENTS_PER_USER} 份文档（约 ${MAX_PAGES_PER_USER.toLocaleString("en-US")} 页）。` },
      ],
    },
  },
  loadError: {
    title: "知识库列表没加载出来",
    body: "我们这边出了点问题。刷新页面再试一次。",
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
