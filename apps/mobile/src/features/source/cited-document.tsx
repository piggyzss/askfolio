/**
 * 带引用高亮的正文 (取舍见 docs/product/design-log.md): 文档详情 (app/document/[id].tsx) 带着出处区间打开时,「预览」里用它.
 * 从回答 / 讲解的出处点过来: 区间碰到的那几段完整地框进一张淡紫卡片 (句子不被拆开), 上面一行「① 回答引用了这一段」,
 * 卡片里真正被引用的字再标深一点; 打开时滚到卡片; 底部浮一条黑色胶囊「出处在某某这一节 ↑」, 点了滚回卡片.
 * 正文排版和没有高亮时同一套 (features/source/document-text.tsx), 只是这里多了卡片和底部胶囊.
 * 区间按码点算 (后端是 Python), 截取前换成 JS 下标 (@askfolio/core/offsets), 不然 emoji 后面会整体错位.
 * 区间不合法 (原文太长只给了前面一部分, 区间落在被截掉的地方) 就当没有, 从头显示.
 */

import { codePointLength, utf16Index } from "@askfolio/core/offsets";
import { Feather } from "@expo/vector-icons";
import { type ReactNode, useMemo, useRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useT } from "@/i18n";
import { alpha, column, font, radius, shadow, space, ui } from "@/theme";
import { type Block, citedSpan, sectionTitle, toBlocks } from "./blocks";
import { Heading, Paragraph } from "./document-text";

export function CitedDocument({ text, markdown, from, to, n, bottomInset, footer }: {
  text: string;
  markdown: boolean;
  from: number;
  to: number;
  /** 回答里的第几个出处 (角标上的数字), 没有就不显示 */
  n?: string;
  bottomInset: number;
  /** 正文最后 (比如「只显示了前面一部分」) */
  footer?: ReactNode;
}) {
  const s = useT().mobile.source;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardY = useRef<number | null>(null);
  const scrolled = useRef(false);

  const valid = Number.isFinite(from) && Number.isFinite(to) && from >= 0 && from < to && to <= codePointLength(text);
  const a = valid ? utf16Index(text, from) : 0;
  const b = valid ? utf16Index(text, to) : 0;
  const blocks = useMemo(() => toBlocks(text, markdown), [text, markdown]);
  const span = valid ? citedSpan(blocks, a, b) : null;
  const section = span ? sectionTitle(blocks, span[0]) : null;

  const toCard = (animated: boolean) => {
    if (cardY.current !== null) scroll.current?.scrollTo({ y: Math.max(0, cardY.current - 70), animated });
  };

  // 原文查看留着淡淡的 # (区间按原文算, 标题行也可能被引用)
  const render = (block: Block, i: number) => (
    <View key={i} style={{ marginTop: i === 0 ? 0 : block.kind === "heading" ? space[5] : space[3] }}>
      {block.kind === "heading" ? <Heading block={block} /> : <Paragraph text={text} block={block} a={a} b={b} markdown={markdown} />}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} contentContainerStyle={{ ...column, paddingHorizontal: space[6], paddingTop: space[5], paddingBottom: bottomInset + (span ? 110 : space[10]) }}>
        {span ? (
          <>
            {blocks.slice(0, span[0]).map(render)}
            {/* 引用卡片: 区间碰到的几段完整框进来; 打开时滚到这里 */}
            <View
              onLayout={(e) => {
                cardY.current = e.nativeEvent.layout.y;
                if (!scrolled.current) {
                  scrolled.current = true;
                  toCard(false);
                }
              }}
              style={{ marginTop: span[0] === 0 ? 0 : space[3], borderRadius: radius.md, backgroundColor: ui.brandWashStrong, borderWidth: 1, borderColor: alpha(ui.brand, 0.25), padding: space[3] }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: space[1.5], marginBottom: space[2] }}>
                {n ? (
                  <View style={{ minWidth: 18, height: 18, borderRadius: radius.pill, paddingHorizontal: space[1], backgroundColor: ui.brand, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: font.mono, fontSize: 10.5, color: ui.onFill }}>{n}</Text>
                  </View>
                ) : null}
                <Text style={{ fontFamily: font.mono, fontSize: 11, color: ui.brand }}>{s.cited}</Text>
              </View>
              {blocks.slice(span[0], span[1] + 1).map((block, i) => render(block, i))}
            </View>
            {blocks.slice(span[1] + 1).map((block, i) => render(block, span[1] + 1 + i))}
          </>
        ) : (
          blocks.map(render)
        )}
        {footer}
      </ScrollView>

      {/* 底部浮着一条: 出处在哪一节, 点了滚回引用卡片. 外面一层铺满宽度、贴着底部, 胶囊在里面居中: iPad 上不超过一栏宽 */}
      {span && (
        <View pointerEvents="box-none" style={{ position: "absolute", left: space[5], right: space[5], bottom: bottomInset + space[5] }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => toCard(true)}
            style={({ pressed }) => ({ ...column, height: 54, borderRadius: radius.pill, backgroundColor: ui.fill, flexDirection: "row", alignItems: "center", paddingHorizontal: space[4], gap: space[2], opacity: pressed ? 0.9 : 1, boxShadow: shadow.float })}
          >
            {n ? (
              <View style={{ minWidth: 20, height: 20, borderRadius: radius.pill, paddingHorizontal: space[1], backgroundColor: ui.art.lilac, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: font.mono, fontSize: 11, color: ui.ink }}>{n}</Text>
              </View>
            ) : null}
            <Text numberOfLines={1} style={{ flex: 1, color: ui.onFill, fontSize: 14, fontFamily: font.regular }}>{section ? s.jumpTo(section) : s.jumpBack}</Text>
            <Feather name="arrow-up" size={17} color={ui.onFill} />
          </Pressable>
        </View>
      )}
    </View>
  );
}
