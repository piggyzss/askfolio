/**
 * 文档正文的排版 (文档详情 app/document/[id].tsx 的预览):
 * 按段落排 (features/source/blocks.ts); Markdown 的标题行变大, 原文查看页前面的 # 缩小变淡 (不删: 引用的区间是按原文算的), 文档详情的预览不显示 #;
 * 代码块: 等宽字 + 浅灰底 + 细边 (白底的页面上也看得出是一块代码); 写了语言 (```python) 的按语言上色 (code-block.tsx, 和网页同一套);
 * 段落里的列表、引用、**加粗**、`代码`、``` 代码块排成格式, 记号不显示 (features/source/format.ts, 每段记着原文位置, 高亮不错位).
 */

import { Text, View } from "react-native";
import { alpha, alphas, border, font, radius, space, typo, ui } from "@/theme";
import { fenceLanguage } from "@askfolio/core/code";
import type { Block } from "@askfolio/core/source-blocks";
import { CodeLines } from "./code-block";
import { formatBlock, type Run, splitByMark } from "./format";
import { InlineCode } from "@/ui/inline-code";

const BODY = { ...typo.reading, fontFamily: font.regular, color: alpha(ui.ink, alphas[90]) } as const;
const MARK = alpha(ui.brand, alphas[20]); // 卡片里真正被引用的字: 比卡片底色深一档

/** 一段正文 (或代码块), 按 Markdown 排版 (features/source/format.ts); 落在 [a, b) 里的字标深一点 */
export function Paragraph({ text, block, a, b, markdown }: { text: string; block: Block; a: number; b: number; markdown: boolean }) {
  const code = block.kind === "code";
  const lines = formatBlock(text, block.start, block.end, markdown, code);
  const runText = (run: Run, k: number) =>
    run.code && !code ? (
      <InlineCode key={k} text={run.text} />
    ) : (
    <Text key={k} style={run.bold ? { fontFamily: font.medium, color: ui.ink } : undefined}>
      {splitByMark(run, a, b).map((p, j) => (p.marked ? <Text key={j} style={{ backgroundColor: MARK, color: ui.ink }}>{p.text}</Text> : p.text))}
    </Text>
  );
  if (code) {
    // 有引用标记落在这块代码里: 照原样显示 (要标深被引用的字, 和语法颜色叠不到一起); 否则按语言上色
    const marked = a < b && a < block.end && b > block.start;
    const first = text.indexOf("\n", block.start);
    const lang = fenceLanguage(text.slice(block.start, first < 0 ? block.end : first));
    return (
      <View style={{ borderRadius: radius.sm, borderWidth: border.hair, borderColor: ui.line, backgroundColor: alpha(ui.ink, alphas[4]), paddingVertical: space[2], paddingHorizontal: space[3] }}>
        {marked ? (
          lines.map((line, i) => (
            <Text key={i} style={{ fontFamily: font.mono, ...typo[13], color: ui.ink }}>{line.runs.map(runText)}{line.runs[0].text ? null : " "}</Text>
          ))
        ) : (
          <CodeLines code={lines.map((l) => l.runs.map((r) => r.text).join("")).join("\n")} lang={lang} />
        )}
      </View>
    );
  }
  return (
    <View style={{ gap: space[1] }}>
      {lines.map((line, i) =>
        line.kind === "bullet" || line.kind === "ordered" ? (
          <View key={i} style={{ flexDirection: "row", gap: space[2] }}>
            <Text style={{ ...BODY, color: ui.graphite, minWidth: line.kind === "bullet" ? 10 : 18 }}>{line.marker}</Text>
            <Text style={{ ...BODY, flex: 1 }}>{line.runs.map(runText)}</Text>
          </View>
        ) : line.kind === "quote" ? (
          <View key={i} style={{ borderLeftWidth: border.selected, borderLeftColor: ui.lineStrong, paddingLeft: space[3] }}>
            <Text style={{ ...BODY, color: ui.graphite }}>{line.runs.map(runText)}</Text>
          </View>
        ) : (
          <Text key={i} style={BODY}>{line.runs.map(runText)}</Text>
        ),
      )}
    </View>
  );
}

/** marks = 标题前面显示淡淡的 # (原文查看页要: 引用区间按原文算); 文档详情的预览不显示 */
export function Heading({ block, marks = true }: { block: Extract<Block, { kind: "heading" }>; marks?: boolean }) {
  const big = block.level === 1;
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: space[2] }}>
      {marks && <Text style={{ fontFamily: font.mono, ...typo[12], color: ui.soft }}>{"#".repeat(block.level)}</Text>}
      <Text style={{ flex: 1, fontFamily: font.medium, ...(big ? typo[22] : block.level === 2 ? typo[18] : typo[16]), color: ui.ink, letterSpacing: -0.3 }}>{block.title}</Text>
    </View>
  );
}

/** 整份文档按排版显示 (没有引用高亮): 文档详情的「预览」 */
export function DocumentText({ text, blocks, markdown }: { text: string; blocks: Block[]; markdown: boolean }) {
  return (
    <>
      {blocks.map((block, i) => (
        <View key={i} style={{ marginTop: i === 0 ? 0 : block.kind === "heading" ? space[5] : space[3] }}>
          {block.kind === "heading" ? <Heading block={block} marks={false} /> : <Paragraph text={text} block={block} a={0} b={0} markdown={markdown} />}
        </View>
      ))}
    </>
  );
}
