/**
 * 回答的样子, 提问页和问答历史共用:
 *   AnswerText   回答正文: 按 Markdown 排 (标题 / 列表 / 段落, 行内加粗、代码和出处角标), 规则在 markdown.ts
 *   SourceChips  气泡下面的出处小胶囊 (淡紫小圆里的编号 + 文件图标 + 文件名, 不带扩展名): 点了看原文 (那一段标亮);
 *                文档被删了变灰、划掉、点不开
 *   ActionPill   气泡下面一排操作的小胶囊 (复制 / 考考我 / 换一个 / 收起): 白底细框, 考考我是淡紫底品牌色
 *   answerSources 回答下面列哪些出处 (规则在 core 的 citedSources)
 */

import type { AnswerSource } from "@askfolio/core/api";
import { citedSources } from "@askfolio/core/citations";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { CiteMark } from "@/ui/blocks";
import { citedNumbers, type Inline, lines } from "./markdown";
import { InlineCode } from "@/ui/inline-code";

const ANSWER = { ...typo.reading, fontFamily: font.regular, color: ui.ink } as const;

function Parts({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) =>
    p.kind === "cite" ? (
      <CiteMark key={i} n={p.n} />
    ) : p.kind === "gap" ? (
      " "
    ) : p.kind === "bold" ? (
      <Text key={i} style={{ fontFamily: font.medium, color: ui.ink }}>{p.text}</Text>
    ) : p.kind === "code" ? (
      <InlineCode key={i} text={p.text} />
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
            <Text key={i} style={{ ...ANSWER, ...typo[16], fontFamily: font.medium, marginTop: i ? space[1] : 0 }}>
              <Parts parts={line.parts} />
            </Text>
          );
        if (line.kind === "bullet" || line.kind === "ordered")
          return (
            // 子项往里缩一层 (space[4] 一层), 圆点换成空心的, 一眼看出是上一项下面的
            <View key={i} style={{ flexDirection: "row", gap: space[2], marginTop: space[0.5], marginLeft: line.level * space[4] }}>
              <Text style={{ ...ANSWER, color: ui.graphite, minWidth: line.kind === "bullet" ? 10 : 18 }}>{line.kind === "bullet" ? (line.level ? "◦" : "•") : line.marker}</Text>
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

/** 回答下面列哪些出处: 规则在 @askfolio/core/citations 的 citedSources (和网页一样: 按引用顺序; 一个都没引用时列检索到的文档) */
export function answerSources(text: string, sources: AnswerSource[]) {
  return citedSources(citedNumbers(text), sources);
}

/** onOpen: 跳去看原文之前先做的事 (在抽屉里时先关抽屉, 不然抽屉会盖在原文页上面) */
export function SourceChips({ shown, onOpen }: { shown: ReturnType<typeof answerSources>; onOpen?: () => void }) {
  const t = useT();
  if (!shown) return null;
  // 没引用任何一段时列的是「相关文档」: 前面一行小字, 胶囊不带编号 (和网页一样)
  const related = shown.kind === "related";
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[1.5] }}>
      {related && <Text style={{ ...typo[12], color: ui.graphite }}>{t.ask.citations.related}</Text>}
      {shown.sources.map((src) => (
        <Pressable
          key={related ? src.doc_id : src.n}
          accessibilityRole="button"
          accessibilityLabel={t.ask.citations.sourceLabel(src.n, src.filename)}
          disabled={src.deleted}
          onPress={() => {
            onOpen?.();
            router.push({ pathname: "/document/[id]", params: { id: src.doc_id, from: String(src.char_start), to: String(src.char_end), n: String(src.n) } });
          }}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[1.5], height: 28, borderRadius: radius.pill, borderWidth: border.hair, borderColor: ui.line, backgroundColor: ui.card, paddingLeft: space[1], paddingRight: space[3], opacity: src.deleted ? 0.5 : pressed ? 0.6 : 1 })}
        >
          {!related && (
            <View style={{ width: 20, height: 20, borderRadius: radius.pill, backgroundColor: alpha(ui.brand, alphas[12]), alignItems: "center", justifyContent: "center" }}>
              <Text style={{ ...typo[11], fontFamily: font.mono, color: ui.brand }}>{src.n}</Text>
            </View>
          )}
          <Feather name="file-text" size={iconSize[12]} color={ui.graphite} />
          <Text numberOfLines={1} style={{ maxWidth: 180, ...typo[13], fontFamily: font.regular, color: src.deleted ? ui.graphite : ui.ink, textDecorationLine: src.deleted ? "line-through" : "none" }}>
            {src.deleted ? t.ask.citations.deleted : src.filename.replace(/\.(md|markdown|txt|pdf|docx)$/i, "")}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** 回答下面一排操作里的一个小胶囊. brand: 考考我 (淡紫底品牌色, 一排里最显眼的那个) */
export function ActionPill({ icon, label, brand, onPress }: { icon: keyof typeof Feather.glyphMap; label: string; brand?: boolean; onPress: () => void }) {
  const fg = brand ? ui.brand : ui.graphite;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space[1],
        height: 30,
        paddingHorizontal: space[3],
        borderRadius: radius.pill,
        backgroundColor: brand ? alpha(ui.brand, alphas[12]) : "transparent",
        borderWidth: brand ? 0 : 1,
        borderColor: ui.line,
        opacity: pressed ? pressedOpacity : 1,
      })}
    >
      <Feather name={icon} size={iconSize[12]} color={fg} />
      <Text style={{ ...typo[13], fontFamily: font.medium, color: fg }}>{label}</Text>
    </Pressable>
  );
}
