// prismjs 的语言包是往全局 Prism 对象上注册的: 先把 prism-react-renderer 自带的 Prism 挂到全局.
// 单独一个文件: import 按书写顺序执行, code-highlight.tsx 先引入它, 再引入 bash / java 语言包, 顺序就有保证
import { Prism } from "prism-react-renderer";

(globalThis as { Prism?: typeof Prism }).Prism = Prism;

// Prisma schema (prismjs 没有这个语言): 只认最常见的几样 - 注释, 字符串, 关键字, 类型, @属性, 数字.
// 借用已有的 token 名, 颜色自动跟着主题 (code-highlight.tsx)
Prism.languages.prisma = {
  comment: /\/\/.*/,
  string: { pattern: /"(?:\\.|[^"\\])*"/, greedy: true },
  keyword: /\b(?:model|enum|datasource|generator|type|view)\b/,
  function: /@@?\w+(?:\.\w+)?/,
  "class-name": /\b[A-Z]\w*\b/,
  boolean: /\b(?:true|false)\b/,
  number: /\b\d+(?:\.\d+)?\b/,
  punctuation: /[{}()[\],?=]/,
};
