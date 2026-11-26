/**
 * 代码块的语法高亮 (文档详情的预览、原文查看页): 和网页同一个库 (prism-react-renderer) 切词,
 * 哪类词用哪种颜色、语言名怎么统一用 @askfolio/core/code (和网页共用), 颜色值是 ui.code (来自 @askfolio/tokens, 深色模式跟着变).
 * 自带的语言里没有 bash 和 java, 从 prismjs 补上 (prism-setup.ts 先把 Prism 挂到全局). 认不出的语言按纯文本显示.
 */

import "./prism-setup";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-java";
import { codeColorOf, codeLanguage } from "@askfolio/core/code";
import { Highlight, Prism } from "prism-react-renderer";
import { Text } from "react-native";
import { font, ui } from "@/theme";

const LINE = { fontFamily: font.mono, fontSize: 13, lineHeight: 20, color: ui.ink } as const;

export function CodeLines({ code, lang }: { code: string; lang: string | null }) {
  const name = codeLanguage(lang);
  const language = Prism.languages[name] ? name : "text";
  return (
    <Highlight prism={Prism} code={code} language={language}>
      {({ tokens }) =>
        tokens.map((line, i) => (
          <Text key={i} style={LINE}>
            {line.map((token, j) => {
              const c = codeColorOf(token.types);
              return (
                <Text key={j} style={c ? { color: ui.code[c] } : undefined}>
                  {token.content}
                </Text>
              );
            })}
            {/* 空行也要占一行高度 */}
            {line.length === 1 && line[0].empty ? " " : null}
          </Text>
        ))
      }
    </Highlight>
  );
}
