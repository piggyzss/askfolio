import type { Dictionary } from "..";

/** 提问. 按中文习惯重写, 不逐句翻译; 重点用 *星号* 标出 */
export const ask: Dictionary["ask"] = {
  panel: {
    newQuestion: "新对话",
    searchedFor: (query: string) => `按「${query}」查找`,
    moreIdeas: "换一组",
    quizMe: "就这个出几道题",
    retry: "重试",
    thinking: "思考中",
    answerReady: "回答已生成。",
    openSettings: "去设置",
    uploadFile: "上传文件",
    introBlocked: "还没有可以用来回答的文档",
    introReady: (kbName) => `关于「${kbName}」的回答会显示在这里`,
  },
  steps: {
    title: (n: number) => `查找过程（${n} 步）`,
    plan: "计划",
    search: (query: string) => `搜索「${query}」`,
    listDocuments: "看看有哪些文档",
    outline: (doc: string) => `打开《${doc}》的目录`,
    readSection: (title: string) => `读「${title}」`,
    listTopics: "看知识点图谱里的主题",
    conceptRelations: (name: string) => `查「${name}」和其他概念的关系`,
    check: "自查",
    limit: "查到上限了，用已经找到的内容回答",
    failed: "没成功，换个方法",
    found: (passages: number, docs: number) => (passages === 0 ? "没找到" : `${passages} 段 · ${docs} 份文档`),
    sections: (n: number) => `${n} 节`,
    docs: (n: number) => `${n} 份文档`,
    writing: "正在写回答",
  },
  suggestions: [
    ["总结一下这些文档", "都讲了哪些主题？", "应该从哪里开始读？"],
    ["有哪些必须知道的关键术语？", "这些文档里做了哪些决定？", "还有哪些没讲清楚或没定下来？"],
    ["用一段话概括一下", "最近改动最大的是什么？", "新人最先会问什么？"],
  ],
  blockers: {
    empty: {
      placeholder: "上传一份文档后就能提问…",
      note: "这个知识库还没有文档。*上传一份*，就可以开始提问了。",
    },
    indexing: {
      placeholder: "文档还在处理，稍等一下…",
      note: "你的文档*还在处理中*，有一份处理好就能提问。",
    },
    failed: {
      placeholder: "没有可以用来回答的文档…",
      note: "所有文档都没能处理成功。请在文档列表里*重试或替换*。",
    },
    ready: {
      placeholder: "关于这个知识库，随便问点什么…",
      note: "回答都来自你的文档，*出处点开就能看原文*。",
    },
  },
  composer: {
    label: "问题",
    hint: "Enter 发送 · Shift + Enter 换行",
    quotaLabel: "免费额度和模型",
    stop: "停止生成",
    send: "发送问题",
    // 手机: 提问框里的麦克风 (系统语音识别, 字填进提问框, 看一眼能改, 再发)
    speak: "说出你的问题",
  },
  quota: {
    ownKey: (model) => `使用你自己的 API key 回答（${model}）。`,
    unavailable: "这个服务器没有提供免费额度。在设置里填上你自己的 API key 就能提问。",
    free: ({ left, limit, model, resets }) =>
      `今天还剩 ${left} 次免费回答（共 ${limit} 次，模型 ${model}），${resets} 重置。`,
    thenOwnKey: (model) => `用完后自动改用你自己的 key（${model}）。`,
    thenAddKey: "用完后，在设置里填上你自己的 API key 就能继续提问。",
  },
  stream: {
    cutOff: "回答超出了长度上限，后面的部分被截掉了。",
    refused: "模型拒绝回答这个问题。",
    unreadable: "服务器返回的内容读不出来，请重新提问。",
    dropped: "回答还没写完，连接就断了。",
    stopped: "已停止。",
    unreachable: "连不上服务器。请检查网络后再试一次。",
  },
  citations: {
    deleted: "这份文档已被删除",
    sourceLabel: (n, filename) => `出处 ${n}：${filename}`,
    related: "相关文档",
  },
  history: {
    button: "历史",
    title: "提问历史",
    loadFailed: "历史没能加载出来。关掉再打开试试。",
    loading: "加载中…",
    empty: "你问过的问题会显示在这里。",
    count: (n) => `${n} 个问题`,
    lastAsked: "最近一次提问",
    stopped: "回答没写完就停止了。",
    earlierFailed: "没能加载出来。",
    tryAgain: "重试",
    showEarlier: "查看更早的问题",
  },
};
