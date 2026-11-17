import type { Dictionary } from "..";

export const settings: Dictionary["settings"] = {
  back: "返回",
  title: "设置",
  description: "选择用哪个模型回答你的问题，以及怎么回答。",
  tabsLabel: "设置分类",
  tabs: {
    model: "模型和用量",
    answers: "回答",
    parameters: "参数",
  },
  sections: {
    free: { title: "免费回答", description: "使用 Askfolio 提供的模型，每天有几次，不用任何设置。" },
    ownModel: {
      title: "你自己的模型",
      description: "填入下面任一服务商的 API key。免费回答用完后，Askfolio 会自动换成它。",
    },
    month: {
      title: "本月",
      description: (since: string) => {
        const d = new Date(since);
        return `${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日以来的回答次数和 token 用量。中途停止的回答不计入。`;
      },
    },
    answers: { title: "回答", description: "回答的写法。改了立即保存。" },
    parameters: {
      title: "模型参数",
      description: "免费回答和你自己的模型都适用。改了立即保存。",
    },
  },
  freeTurns: {
    unavailable: "这台服务器不提供免费回答。在下面*添加你自己的 API key*，就可以提问了。",
    remaining: (limit: number) => ({ before: "今天还剩 ", after: ` 次，共 ${limit} 次` }),
    resetsIn: (hours: number) => `${hours} 小时后重置`,
    answeredBy: "回答模型：",
  },
  ownKey: {
    removeKey: "删除 key",
    keyEnding: (last4: string) => `key ••••${last4}`,
    removeTitle: "删除 API key",
    removeDescription: "Askfolio 将不再使用你的 key。之后随时可以重新添加。",
    changeTitle: "更换模型或 key",
    addTitle: "添加你的 API key",
    provider: "服务商",
    model: "模型",
    apiKey: "API key",
    keyHint: "加密存储，页面上只会显示最后 4 位。",
    getKey: "获取 API key",
    keepPlaceholder: (last4: string) => `留空则继续使用 ••••${last4}`,
    pastePlaceholder: "粘贴你的 API key",
    save: "保存并验证",
    verifying: "验证中…",
    preferenceLegend: "优先使用",
    preferences: {
      free: { label: "先用免费回答", description: "先用今天的免费回答，用完自动换成你的 key。" },
      own: { label: "始终用我的 key", description: "每次回答都用你的 key 和模型，不消耗免费回答。" },
    },
    modelRequired: "请填写模型名称。",
    keyRejected: "服务商拒绝了这个 key 或模型。请检查 key、账户余额和模型名称。",
  },
  usage: {
    free: "免费回答",
    ownKey: "你的 key",
    answers: () => "次回答",
    tokens: (input: string, output: string) => `输入 ${input} · 输出 ${output} token`,
  },
  answerPrefs: {
    language: "语言",
    languageLabel: "回答语言",
    languageAuto: "用你提问时的语言回答。",
    languageFixed: "始终用这种语言回答。",
    languages: { auto: "自动", en: "English", zh: "中文" },
    length: "长度",
    lengthLabel: "回答长度",
    lengths: {
      concise: { label: "简短", hint: "几句话，或一个简短的列表。" },
      balanced: { label: "适中", hint: "问什么答什么，不说多余的话。" },
      detailed: { label: "详细", hint: "讲清推理过程，并举例说明。" },
    },
  },
  parameters: {
    temperature: "Temperature",
    temperatureDescription: "越低，回答越集中、越稳定；越高，回答越多样。",
    modelDefault: "模型默认",
    reset: "重置",
    focused: "0 集中",
    varied: "1 多样",
    ignoresTemperature: () => "不支持调节 temperature，会使用模型自己的设置。",
    maxLength: "回答长度上限",
    maxLengthDescription: "单位是 token。回答写到这个长度就会停止。",
    freeCap: (cap: number) => `免费回答最多 ${cap.toLocaleString("en-US")} token。`,
    defaultLength: "默认",
  },
  saving: "保存中…",
  saved: "已保存，下次提问时生效。",
};
