import type { Dictionary } from "..";

export const consent: Dictionary["consent"] = {
  title: "开始之前",
  sub: "Askfolio 用 AI 回答你的提问、给你出题。先说清楚你的数据会怎么用。",
  items: [
    { title: "发出去什么", body: "文档里和你的问题相关的段落，以及你输入的内容。如果你拍照上传，整页照片会发出去，用来识别上面的字。新加文档时，它的文字（拍照上传的还有照片）会发出去一次，检查有没有违法内容。" },
    { title: "发给谁", body: "Google Gemini：免费回答和检索你的文档。OpenAI：只用来检查新加的文档有没有违法内容。如果你填了自己的 API key，就是你选的那一家。" },
    { title: "用来做什么", body: "只用来把结果返回给你，不用于广告，也不用于追踪。" },
  ],
  policy: "查看隐私政策",
  agree: "同意并继续",
  decline: "暂不同意",
  declineHint: "不同意的话，Askfolio 没法回答和出题。点「暂不同意」会退出登录。",
  dialog: {
    title: "用 AI 之前，先说清楚",
    sub: "只需要同意一次，手机和电脑都算。",
    agree: { ask: "同意并发送", learn: "同意并开始", upload: "同意并上传", report: "同意并生成" },
    notNow: "暂不",
  },
};
