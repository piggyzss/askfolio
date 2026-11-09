"use client";

/**
 * 代码块的语法高亮 (prism-react-renderer, gzip 后约 26 KB).
 *
 * 这个文件只在真的出现代码块时才下载: markdown.tsx 用 React.lazy 引入它,
 * 下载完之前先显示不带颜色的代码 - 没有代码的回答一个字节都不多加载.
 *
 * 配色不用库自带的主题, 而是 globals.css 里的 --color-code-* 变量: 浅色 / 深色模式自动跟着变,
 * 颜色也和全站的紫色, 灰色体系一致.
 *
 * 自带的语言里没有 bash 和 java (后端文档里很常见), 从 prismjs 补上 (见 prism-setup.ts);
 * prisma 连 prismjs 都没有, 在 prism-setup.ts 里自己写了一个简单的.
 */

import "./prism-setup";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-java";
import { Highlight, Prism, type PrismTheme } from "prism-react-renderer";

const v = (name: string) => `var(--color-code-${name})`;

const theme: PrismTheme = {
  plain: { color: "var(--color-ink)", backgroundColor: "transparent" },
  styles: [
    { types: ["comment", "prolog", "doctype", "cdata"], style: { color: v("comment") } },
    { types: ["punctuation", "operator"], style: { color: v("punctuation") } },
    { types: ["keyword", "atrule", "important", "selector", "builtin"], style: { color: v("keyword") } },
    { types: ["string", "char", "attr-value", "regex", "inserted"], style: { color: v("string") } },
    { types: ["function", "function-variable", "method"], style: { color: v("function") } },
    { types: ["number", "boolean", "constant", "symbol", "unit"], style: { color: v("number") } },
    { types: ["tag", "class-name", "property", "attr-name", "namespace", "deleted"], style: { color: v("type") } },
  ],
};

// 模型写的语言名五花八门, 统一成 Prism 认识的名字; 认不出来就按纯文本显示 (不会报错)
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

export default function CodeHighlight({ code, lang }: { code: string; lang?: string }) {
  const name = lang ? (ALIASES[lang.toLowerCase()] ?? lang.toLowerCase()) : "text";
  const language = Prism.languages[name] ? name : "text";

  return (
    <Highlight prism={Prism} theme={theme} code={code} language={language}>
      {({ tokens, getLineProps, getTokenProps }) => (
        <code>
          {tokens.map((line, i) => (
            <span key={i} {...getLineProps({ line })} className="block">
              {line.map((token, j) => (
                <span key={j} {...getTokenProps({ token })} />
              ))}
              {/* 空行也要占一行高度 */}
              {line.length === 1 && line[0].empty && "\n"}
            </span>
          ))}
        </code>
      )}
    </Highlight>
  );
}
