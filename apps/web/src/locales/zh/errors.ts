import type { Dictionary } from "..";

export const errors: Dictionary["errors"] = {
  backHome: "回到首页",
  page: {
    eyebrow: "出错了",
    title: "页面出了点问题",
    description: "这个页面没能加载出来，通常只是暂时的。可以重试，或者回到你的知识库。",
    errorId: (id: string) => `错误编号：${id}`,
    details: "详细信息（仅开发环境）",
    retry: "重试",
    retrying: "重试中…",
  },
  notFound: {
    eyebrow: "404",
    title: "页面不存在",
    description: "这个页面不存在，或者你没有权限访问。",
  },
  codes: {
    internal: "我们这边出了点问题。请重试。",
    validationFailed: "有些内容填得不对。请检查后重试。",
    unauthorized: "登录已过期。请重新登录。",
    notAvailable: "这个操作不可用。",
    kbNotFound: "这个知识库已经不存在了。",
    kbHasNoDocuments: "先上传一个文档，再来提问。",
    kbNotReady: "还没有处理好的文档。",
    documentNotFound: "这个文档已经不存在了。",
    unsupportedFileTypeOf: (allowed: string[]) => `只支持 ${allowed.join("、")} 文件。`,
    unsupportedFileType: "不支持这种文件类型。",
    fileTooLargeMax: (max: string) => `文件不能超过 ${max}。`,
    fileTooLarge: "文件太大了。",
    documentNotRetryable: "只有处理失败的文档才能重试。",
    documentUnreadable: "这个文件不是 UTF-8 文本，没法在这里显示。",
    llmNotConfigured: "这台服务器还没有配置问答功能。",
    llmNotConfiguredDevHint: "在 services/api/.env 里设置 ASKFOLIO_LLM_API_KEY，然后重启后端。",
    llmUnavailable: "模型现在有点忙。请稍后再试。",
    llmRequestRejected: "模型拒绝了这次请求。这是我们这边的问题。",
    freeTurnsExhausted: "今天的免费回答用完了。可以在设置里添加自己的 API key，或者明天再来。",
    userLlmRejected: "你的模型服务商拒绝了这次请求。请到设置里检查 API key、余额和模型名称。",
    credentialsNotConfigured: "这台服务器还不支持保存 API key。",
    apiKeyRequired: "请填写这个服务商的 API key。",
    phoneCodeInvalid: "验证码不对或已过期。请看最新一条短信，或重新获取。",
    phoneCodeTooFrequent: "操作太频繁，请稍后再试。",
    phoneCodeTooFrequentIn: (seconds: number) =>
      seconds < 60
        ? `操作太频繁，请 ${seconds} 秒后再试。`
        : seconds < 3600
          ? `操作太频繁，请 ${Math.ceil(seconds / 60)} 分钟后再试。`
          : `操作太频繁，请 ${Math.ceil(seconds / 3600)} 小时后再试。`,
    phoneNumberRejected: "这个号码收不到验证码，请换一个号码。",
    phoneSignInUnavailable: "手机号登录暂时不可用。请稍后再试，或用 GitHub、Google 登录。",
  },
};
