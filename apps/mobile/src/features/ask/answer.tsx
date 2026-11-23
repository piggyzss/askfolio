/**
 * 回答的样子, 提问页和问答历史共用:
 *   AnswerText   回答正文: 按 Markdown 排 (标题 / 列表 / 段落, 行内加粗、代码和出处角标), 规则在 markdown.ts
 *   SourceChips  气泡下面的出处小胶囊: 点了看原文 (那一段标亮); 文档被删了变灰、划掉、点不开
 *   citedSources 回答里真正引用到的来源 (按编号)
 */

import type { AnswerSource } from "@askfolio/core/api";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useT } from "@/i18n";
import { alpha, font, radius, ui } from "@/theme";
import { CiteMark } from "@/ui/blocks";
import { citedNumbers, type Inline, lines } from "./markdown";

const ANSWER = { fontSize: 15, lineHeight: 26, fontFamily: font.regular, color: ui.ink } as const;

function Parts({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) =>
    p.kind === "cite" ? (
      <CiteMark key={i} n={p.n} />
    ) : p.kind === "gap" ? (
      " "
    ) : p.kind === "bold" ? (
      <Text key={i} style={{ fontFamily: font.medium, color: ui.ink }}>{p.text}</Text>
    ) : p.kind === "code" ? (
      <Text key={i} style={{ fontFamily: font.mono, fontSize: 13.5, backgroundColor: alpha(ui.ink, 0.06) }}>{p.text}</Text>
    ) : (
      p.text
    ),
  );
}

/** 回答正文: 按 Markdown 排 (标题 / 列表 / 段落, 行内加粗和出处角标) */
export function AnswerText({ text }: { text: string }) {
  return (
    <View>
      {lines(text).map((line, i) => {
        if (line.kind === "blank") return <View key={i} style={{ height: 8 }} />;
        if (line.kind === "heading")
          return (
            <Text key={i} style={{ ...ANSWER, fontSize: 16, fontFamily: font.medium, marginTop: i ? 4 : 0 }}>
              <Parts parts={line.parts} />
            </Text>
          );
        if (line.kind === "bullet" || line.kind === "ordered")
          return (
            <View key={i} style={{ flexDirection: "row", gap: 8, marginTop: 2 }}>
              <Text style={{ ...ANSWER, color: ui.graphite, minWidth: line.kind === "bullet" ? 10 : 18 }}>{line.kind === "bullet" ? "•" : line.marker}</Text>
              <Text style={{ ...ANSWER, flex: 1 }}>
                <Parts parts={line.parts} />
              </Text>
            </View>
          );
        return (
          <Text key={i} style={ANSWER}>
            <Parts parts={line.parts} />
          </Text>
        );
      })}
    </View>
  );
}

/** 回答里真正引用到的来源 (按编号), 一份文档的同一个编号只列一次 */
export function citedSources(text: string, sources: AnswerSource[]) {
  const used = citedNumbers(text);
  return sources.filter((s) => used.has(s.n));
}

/** onOpen: 跳去看原文之前先做的事 (在抽屉里时先关抽屉, 不然抽屉会盖在原文页上面) */
export function SourceChips({ sources, onOpen }: { sources: AnswerSource[]; onOpen?: () => void }) {
  const t = useT();
  if (!sources.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {sources.map((src) => (
        <Pressable
          key={src.n}
          accessibilityRole="button"
          accessibilityLabel={t.ask.citations.sourceLabel(src.n, src.filename)}
          disabled={src.deleted}
          onPress={() => {
            onOpen?.();
            router.push({ pathname: "/source", params: { doc: src.doc_id, from: String(src.char_start), to: String(src.char_end), n: String(src.n) } });
          }}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.pill, borderWidth: 1, borderColor: ui.line, backgroundColor: ui.card, paddingHorizontal: 9, paddingVertical: 4, opacity: src.deleted ? 0.5 : pressed ? 0.6 : 1 })}
        >
          <Text style={{ fontSize: 11, fontFamily: font.mono, color: ui.brand }}>{src.n}</Text>
          <Text numberOfLines={1} style={{ maxWidth: 180, fontSize: 11.5, fontFamily: font.mono, color: ui.graphite, textDecorationLine: src.deleted ? "line-through" : "none" }}>
            {src.deleted ? t.ask.citations.deleted : src.filename}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
