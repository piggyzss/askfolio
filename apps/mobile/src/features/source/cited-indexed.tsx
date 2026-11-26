/**
 * 「索引文本」带引用高亮 (2026-11-26 方案 a, 和网页 viewers/text-view.tsx + shell.tsx 一样的做法):
 * 从回答 / 讲解的出处点进文档详情 (app/document/[id].tsx 带 from / to) 时, 默认停在「索引文本」, 高亮只做在这里:
 * 引用是规范文本里的字符区间, 只有规范文本能找回这个位置; 「预览」(PDF 原件、排版后的 Markdown / Word) 不动.
 *   正文      规范文本原样等宽显示 (和没高亮时的「索引文本」一样, 记号都在)
 *   引用      区间碰到的那几段完整地框进一张淡紫卡片 (句子不被拆开), 上面一行「① 回答引用了这一段」,
 *             卡片里真正被引用的字再深一档; 打开时滚到卡片
 *   底部      浮一条黑色胶囊「出处在某某这一节 ↑」, 点了滚回卡片
 *   header    卡片前面最上方的东西 (说明这份文字是什么; PDF 是「高亮的段落在第 N 页 · 在 PDF 里查看」)
 * 区间按码点算 (后端是 Python), 截取前换成 JS 下标 (@askfolio/core/offsets); 区间不合法 (原文太长只给了前面一部分) 就当没有.
 */

import { codePointLength, utf16Index } from "@askfolio/core/offsets";
import { Feather } from "@expo/vector-icons";
import { type ReactNode, useMemo, useRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useT } from "@/i18n";
import { alpha, alphas, border, column, font, iconSize, pressedOpacity, radius, shadow, space, typo, ui } from "@/theme";
import { citedSpan, sectionTitle, toBlocks } from "./blocks";

const MONO = { fontFamily: font.mono, ...typo.code, color: alpha(ui.ink, alphas[90]) } as const;

/** 区间合法就返回 JS 下标 [a, b), 否则 null */
export function citedRange(text: string, from: number, to: number): [number, number] | null {
  const ok = Number.isFinite(from) && Number.isFinite(to) && from >= 0 && from < to && to <= codePointLength(text);
  return ok ? [utf16Index(text, from), utf16Index(text, to)] : null;
}

export function CitedIndexed({ text, markdown, range, n, bottomInset, header, footer }: {
  text: string;
  markdown: boolean;
  /** citedRange 换好的 JS 下标 */
  range: [number, number];
  /** 回答里的第几个出处 (角标上的数字), 没有就不显示 */
  n?: string;
  bottomInset: number;
  header?: ReactNode;
  footer?: ReactNode;
}) {
  const s = useT().mobile.source;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardY = useRef<number | null>(null);
  const scrolled = useRef(false);
  const [a, b] = range;

  // 卡片框住区间碰到的整段 (段落边界按排版的切法找, 只是用来定框的范围; 显示还是原样的文字)
  const blocks = useMemo(() => toBlocks(text, markdown), [text, markdown]);
  const span = citedSpan(blocks, a, b);
  const start = span ? blocks[span[0]].start : a;
  const end = span ? blocks[span[1]].end : b;
  const section = span ? sectionTitle(blocks, span[0]) : null;

  const toCard = (animated: boolean) => {
    if (cardY.current !== null) scroll.current?.scrollTo({ y: Math.max(0, cardY.current - 70), animated });
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} contentContainerStyle={{ ...column, paddingHorizontal: space[6], paddingTop: space[5], paddingBottom: bottomInset + 110 }}>
        {header}
        <Text selectable style={MONO}>{text.slice(0, start).replace(/\n+$/, "")}</Text>
        {/* 引用卡片: 打开时滚到这里 */}
        <View
          onLayout={(e) => {
            cardY.current = e.nativeEvent.layout.y;
            if (!scrolled.current) {
              scrolled.current = true;
              toCard(false);
            }
          }}
          style={{ marginVertical: space[3], borderRadius: radius.md, backgroundColor: ui.brandWashStrong, borderWidth: border.hair, borderColor: alpha(ui.brand, alphas[20]), padding: space[3] }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[1.5], marginBottom: space[2] }}>
            {n ? (
              <View style={{ minWidth: 18, height: 18, borderRadius: radius.pill, paddingHorizontal: space[1], backgroundColor: ui.brand, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: font.mono, ...typo[11], color: ui.onFill }}>{n}</Text>
              </View>
            ) : null}
            <Text style={{ fontFamily: font.mono, ...typo[11], color: ui.brand }}>{s.cited}</Text>
          </View>
          <Text selectable style={MONO}>
            {text.slice(start, a)}
            <Text style={{ backgroundColor: alpha(ui.brand, alphas[20]), color: ui.ink }}>{text.slice(a, b)}</Text>
            {text.slice(b, end)}
          </Text>
        </View>
        <Text selectable style={MONO}>{text.slice(end).replace(/^\n+/, "")}</Text>
        {footer}
      </ScrollView>

      {/* 底部浮着一条: 出处在哪一节, 点了滚回引用卡片. 外面一层铺满宽度、贴着底部, 胶囊在里面居中: iPad 上不超过一栏宽 */}
      <View pointerEvents="box-none" style={{ position: "absolute", left: space[5], right: space[5], bottom: bottomInset + space[5] }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => toCard(true)}
          style={({ pressed }) => ({ ...column, height: 54, borderRadius: radius.pill, backgroundColor: ui.fill, flexDirection: "row", alignItems: "center", paddingHorizontal: space[4], gap: space[2], opacity: pressed ? pressedOpacity : 1, boxShadow: shadow.float })}
        >
          {n ? (
            <View style={{ minWidth: 20, height: 20, borderRadius: radius.pill, paddingHorizontal: space[1], backgroundColor: ui.art.lilac, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: font.mono, ...typo[11], color: ui.ink }}>{n}</Text>
            </View>
          ) : null}
          <Text numberOfLines={1} style={{ flex: 1, color: ui.onFill, ...typo[13], fontFamily: font.regular }}>{section ? s.jumpTo(section) : s.jumpBack}</Text>
          <Feather name="arrow-up" size={iconSize[16]} color={ui.onFill} />
        </Pressable>
      </View>
    </View>
  );
}
