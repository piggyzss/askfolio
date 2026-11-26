/**
 * 代码块语法高亮的共用规则 (网页 apps/web/src/components/markdown/code-highlight.tsx 和
 * 手机 apps/mobile/src/features/source/code-block.tsx 都用 prism-react-renderer 切词, 这里只放和平台无关的两样):
 *   codeLanguage  模型 / 文档里写的语言名五花八门 (py、sh、javascript…), 统一成 Prism 认识的名字
 *   codeColorOf   Prism 切出来的一个词属于哪一类颜色 (关键字、字符串、函数…); 颜色值在 @askfolio/tokens 的 code*
 *   fenceLanguage ``` 那一行后面写的语言 (```python → python)
 */

const ALIASES: Record<string, string> = {
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  console: "bash",
  javascript: "js",
  typescript: "ts",
  html: "markup",
  vue: "markup",
  py: "python",
  yml: "yaml",
  golang: "go",
};

/** 统一后的语言名; 没写就是 "text" (调用方再看 Prism 认不认识, 不认识也按纯文本显示) */
export function codeLanguage(lang: string | null | undefined): string {
  if (!lang) return "text";
  const l = lang.toLowerCase();
  return ALIASES[l] ?? l;
}

export type CodeColor = "comment" | "punctuation" | "keyword" | "string" | "function" | "number" | "type";

/** 每类颜色包括哪些 Prism 词类 (网页拿它拼 prism-react-renderer 的主题) */
export const CODE_TOKEN_GROUPS: readonly (readonly [CodeColor, readonly string[]])[] = [
  ["comment", ["comment", "prolog", "doctype", "cdata"]],
  ["punctuation", ["punctuation", "operator"]],
  ["keyword", ["keyword", "atrule", "important", "selector", "builtin"]],
  ["string", ["string", "char", "attr-value", "regex", "inserted"]],
  ["function", ["function", "function-variable", "method"]],
  ["number", ["number", "boolean", "constant", "symbol", "unit"]],
  ["type", ["tag", "class-name", "property", "attr-name", "namespace", "deleted"]],
];

/** 一个词的几个 Prism 类型 (从外到内, 如 ["function", "keyword"]) → 颜色类; 都不认识就是 null (用正文的墨色) */
export function codeColorOf(types: readonly string[]): CodeColor | null {
  // 最里层的类型最具体, 从后往前找
  for (let i = types.length - 1; i >= 0; i--) {
    const hit = CODE_TOKEN_GROUPS.find(([, names]) => names.includes(types[i]));
    if (hit) return hit[0];
  }
  return null;
}

const FENCE_LANG = /^\s*```\s*([\w+#.-]+)/;

/** ``` 那一行写的语言; 没写返回 null */
export function fenceLanguage(line: string): string | null {
  return FENCE_LANG.exec(line)?.[1] ?? null;
}
