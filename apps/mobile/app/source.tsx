/**
 * 看原文 (取舍见 docs/product/design-log.md):
 * 从回答的出处点过来 (带字符区间, 引用的那一段框出来并滚过去), 或者从知识库里点一份文档 (不带区间, 从头看).
 *   头部: 返回 + 文件小图块 + 文件名
 *   正文: 按段落排 (features/source/blocks.ts); Markdown 的标题行变大, 前面的 # 缩小变淡 (不删: 区间是按原文算的)
 *   引用: 区间碰到的那几段完整地框进一张淡紫卡片 (句子不被拆开), 上面一行「① 回答引用了这一段」,
 *         卡片里真正被引用的字再标深一点; 底部浮一条黑色胶囊「出处在某某这一节 ↑」, 点了滚回卡片
 * 显示的是规范文本 (索引用的那份), 不是渲染后的 Markdown / 原 PDF: 出处的区间只在这份文本上有意义 (和网页的 Indexed 视图一样).
 * 区间按码点算 (后端是 Python), 截取前换成 JS 下标 (@askfolio/core/offsets), 不然 emoji 后面会整体错位.
 */

import type { DocumentContent } from "@askfolio/core/api";
import { codePointLength, utf16Index } from "@askfolio/core/offsets";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getDocumentContent } from "@/api/client";
import { type Block, citedSpan, sectionTitle, toBlocks } from "@/features/source/blocks";
import { useT } from "@/i18n";
import { alpha, font, radius, shadow, ui } from "@/theme";
import { FileTile } from "@/ui/blocks";
import { T } from "@/ui/text";
import { RoundButton } from "@/ui/round-button";

const BODY = { fontSize: 15.5, lineHeight: 27, fontFamily: font.regular, color: alpha(ui.ink, 0.86) } as const;
const MARK = alpha(ui.brand, 0.18); // 卡片里真正被引用的字: 比卡片底色深一档

/** 一段正文; 落在 [a, b) 里的字标深一点 */
function Paragraph({ text, block, a, b }: { text: string; block: Block; a: number; b: number }) {
  const s = block.start, e = block.end;
  const from = Math.max(s, Math.min(e, a));
  const to = Math.max(s, Math.min(e, b));
  return (
    <Text style={BODY}>
      {text.slice(s, from)}
      {to > from ? <Text style={{ backgroundColor: MARK, color: ui.ink }}>{text.slice(from, to)}</Text> : null}
      {text.slice(to, e)}
    </Text>
  );
}

function Heading({ block }: { block: Extract<Block, { kind: "heading" }> }) {
  const big = block.level === 1;
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
      <Text style={{ fontFamily: font.mono, fontSize: 12, color: ui.soft }}>{"#".repeat(block.level)}</Text>
      <Text style={{ flex: 1, fontFamily: font.medium, fontSize: big ? 24 : block.level === 2 ? 19 : 17, lineHeight: big ? 31 : 26, color: ui.ink, letterSpacing: -0.3 }}>{block.title}</Text>
    </View>
  );
}

export default function Source() {
  const t = useT();
  const s = t.mobile.source;
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ doc: string; from?: string; to?: string; n?: string }>();
  const [doc, setDoc] = useState<DocumentContent | null>(null);
  const [failed, setFailed] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const cardY = useRef<number | null>(null);
  const scrolled = useRef(false);

  useEffect(() => {
    getDocumentContent(params.doc).then(setDoc).catch(() => setFailed(true));
  }, [params.doc]);

  // 区间不合法 (原文太长只给了前面一部分, 区间落在被截掉的地方) 就当没有
  const text = doc?.text ?? "";
  const from = Number(params.from), to = Number(params.to);
  const valid = !!doc && Number.isFinite(from) && Number.isFinite(to) && from >= 0 && from < to && to <= codePointLength(text);
  const a = valid ? utf16Index(text, from) : 0;
  const b = valid ? utf16Index(text, to) : 0;
  const blocks = useMemo(() => toBlocks(text, doc?.text_format === "markdown"), [text, doc?.text_format]);
  const span = valid ? citedSpan(blocks, a, b) : null;
  const section = span ? sectionTitle(blocks, span[0]) : null;

  const toCard = (animated: boolean) => {
    if (cardY.current !== null) scroll.current?.scrollTo({ y: Math.max(0, cardY.current - 70), animated });
  };

  const render = (block: Block, i: number) => (
    <View key={i} style={{ marginTop: i === 0 ? 0 : block.kind === "heading" ? 22 : 12 }}>
      {block.kind === "heading" ? <Heading block={block} /> : <Paragraph text={text} block={block} a={a} b={b} />}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: ui.card }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 18, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderColor: ui.line }}>
        <RoundButton icon="chevron-left" label={t.ui.back} />
        <FileTile name={doc?.filename ?? ""} size={36} />
        <T variant="body" numberOfLines={1} style={{ flex: 1, fontFamily: font.medium }}>{doc?.filename ?? ""}</T>
      </View>

      {!doc && !failed && <ActivityIndicator style={{ marginTop: 40 }} color={ui.brand} />}
      {failed && <T variant="small" style={{ marginTop: 40, textAlign: "center" }}>{t.mobile.home.loadFailed}</T>}

      {doc && (
        <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: insets.bottom + (span ? 110 : 40) }}>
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
                style={{ marginTop: span[0] === 0 ? 0 : 14, borderRadius: radius.md, backgroundColor: ui.brandWashStrong, borderWidth: 1, borderColor: alpha(ui.brand, 0.25), padding: 14 }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  {params.n ? (
                    <View style={{ minWidth: 18, height: 18, borderRadius: radius.pill, paddingHorizontal: 4, backgroundColor: ui.brand, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontFamily: font.mono, fontSize: 10.5, color: ui.onFill }}>{params.n}</Text>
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
          {doc.truncated && <T variant="small" style={{ marginTop: 18 }}>{t.documents.detail.truncated(text.length, doc.total_chars)}</T>}
        </ScrollView>
      )}

      {/* 底部浮着一条: 出处在哪一节, 点了滚回引用卡片 */}
      {span && (
        <Pressable
          accessibilityRole="button"
          onPress={() => toCard(true)}
          style={({ pressed }) => ({
            position: "absolute",
            left: 20,
            right: 20,
            bottom: insets.bottom + 20,
            height: 54,
            borderRadius: radius.pill,
            backgroundColor: ui.fill,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 18,
            gap: 10,
            opacity: pressed ? 0.9 : 1,
            boxShadow: shadow.float,
          })}
        >
          {params.n ? (
            <View style={{ minWidth: 20, height: 20, borderRadius: radius.pill, paddingHorizontal: 4, backgroundColor: ui.art.lilac, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: font.mono, fontSize: 11, color: ui.ink }}>{params.n}</Text>
            </View>
          ) : null}
          <Text numberOfLines={1} style={{ flex: 1, color: ui.onFill, fontSize: 14, fontFamily: font.regular }}>{section ? s.jumpTo(section) : s.jumpBack}</Text>
          <Feather name="arrow-up" size={17} color={ui.onFill} />
        </Pressable>
      )}
    </View>
  );
}
