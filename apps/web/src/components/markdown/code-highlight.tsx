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
import { CODE_TOKEN_GROUPS, codeLanguage } from "@askfolio/core/code";
import { Highlight, Prism, type PrismTheme } from "prism-react-renderer";

const v = (name: string) => `var(--color-code-${name})`;

// 哪些 Prism 词类用哪种颜色、语言名怎么统一: 和手机端共用一份 (@askfolio/core/code)
const theme: PrismTheme = {
  plain: { color: "var(--color-ink)", backgroundColor: "transparent" },
  styles: CODE_TOKEN_GROUPS.map(([color, types]) => ({ types: [...types], style: { color: v(color) } })),
};

export default function CodeHighlight({ code, lang }: { code: string; lang?: string }) {
  const name = codeLanguage(lang);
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
