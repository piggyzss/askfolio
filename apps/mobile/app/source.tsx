/**
 * 看原文: 从回答的出处点过来 (带字符区间, 那一段标亮并滚过去), 或者从知识库里点一份文档 (不带区间, 从头看).
 * 显示的是规范文本 (索引用的那份), 不是渲染后的 Markdown / 原 PDF: 出处的区间只在这份文本上有意义 (和网页的 Indexed 视图一样).
 * 区间按码点算 (后端是 Python), 截取前换成 JS 下标 (@askfolio/core/offsets), 不然 emoji 后面会整体错位.
 * 引用的那一段在正文里就地标成淡紫底 (不拆成单独一块, 句子不会被截断换行).
 */

import type { DocumentContent } from "@askfolio/core/api";
import { codePointLength, utf16Index } from "@askfolio/core/offsets";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getDocumentContent } from "@/api/client";
import { useT } from "@/i18n";
import { font, ui } from "@/theme";
import { Cite, DocIcon } from "@/ui/paper";
import { T } from "@/ui/text";

const BODY = { fontSize: 15, lineHeight: 24, fontFamily: font.regular, color: ui.ink } as const;

export default function Source() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ doc: string; from?: string; to?: string; n?: string }>();
  const [doc, setDoc] = useState<DocumentContent | null>(null);
  const [failed, setFailed] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    getDocumentContent(params.doc).then(setDoc).catch(() => setFailed(true));
  }, [params.doc]);

  // 区间不合法 (原文太长只给了前面一部分, 区间落在被截掉的地方) 就当没有
  const text = doc?.text ?? "";
  const from = Number(params.from), to = Number(params.to);
  const valid = doc && Number.isFinite(from) && Number.isFinite(to) && from >= 0 && from < to && to <= codePointLength(text);
  const a = valid ? utf16Index(text, from) : 0;
  const b = valid ? utf16Index(text, to) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 18, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderColor: ui.line }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.mobile.phone.back}
          onPress={() => router.back()}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line }}
        >
          <Feather name="chevron-left" size={20} color={ui.ink} />
        </Pressable>
        <DocIcon color={ui.art.lilac} width={18} lines={false} />
        <T variant="body" numberOfLines={1} style={{ flex: 1, fontFamily: font.medium }}>{doc?.filename ?? ""}</T>
      </View>

      {!doc && !failed && <ActivityIndicator style={{ marginTop: 40 }} color={ui.brand} />}
      {failed && <T variant="small" style={{ marginTop: 40, textAlign: "center" }}>{t.mobile.home.loadFailed}</T>}

      {doc && (
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 22, paddingBottom: insets.bottom + 40 }}>
          {valid ? (
            <View>
              {/* 量位置: 一份看不见的「高亮之前的文字」, 同样的宽度和字号, 它的高度就是高亮开头离顶部的距离, 打开时滚过去 */}
              <Text
                style={[BODY, { position: "absolute", left: 0, right: 0, opacity: 0 }]}
                onLayout={(e) => scroll.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.height - 60), animated: false })}
              >
                {text.slice(0, a)}
              </Text>
              <Text style={BODY}>
                {text.slice(0, a)}
                <Text style={{ backgroundColor: ui.cite.bg, color: ui.ink }}>
                  {params.n ? <Cite n={Number(params.n)} /> : null}
                  {params.n ? " " : ""}
                  {text.slice(a, b)}
                </Text>
                {text.slice(b)}
              </Text>
            </View>
          ) : (
            <Text style={BODY}>{text}</Text>
          )}
          {doc.truncated && (
            <T variant="small" style={{ marginTop: 18 }}>{t.documents.detail.truncated(text.length, doc.total_chars)}</T>
          )}
        </ScrollView>
      )}
    </View>
  );
}
