/**
 * 一个知识库: 从知识库页点一张卡进来. 页面头部 (几个文件 → 知识库名 → 描述), 黑色「Upload file」+「学习报告」,
 * 下面每份文档一张索引卡.
 * 上传: 系统的文件选择器 (expo-document-picker) 选一个文件 → 传给后端 → 列表里马上出现「排队中」;
 * 还有文档在排队 / 处理时每 2 秒取一次列表, 都好了就停 (和网页的 AutoRefresh 一样的思路, 只是没有状态指纹).
 * 点一份已就绪的文档: 看原文 (app/source.tsx).
 */

import type { Document, DocumentStatus, KnowledgeBase } from "@askfolio/core/api";
import { errorMessage, isApiError } from "@askfolio/core/api";
import { formatBytes } from "@askfolio/core/format";
import { Feather } from "@expo/vector-icons";
import { getDocumentAsync } from "expo-document-picker";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, listDocuments, unwrap, uploadDocument } from "@/api/client";
import { useT } from "@/i18n";
import { font, ui } from "@/theme";
import { Button } from "@/ui/button";
import { ART_COLORS, DocIcon, IndexCard } from "@/ui/paper";
import { EmptyState } from "@/ui/empty";
import { T } from "@/ui/text";

// 和网页的 upload-rules.ts 一致: 选择器里只给能传的格式 (真正的检查在后端)
const ACCEPT = ["text/markdown", "text/x-markdown", "text/plain", "application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

const STATUS_COLOR: Record<DocumentStatus, string> = { pending: "#b7791f", processing: ui.brand, ready: ui.ok, failed: ui.danger };

export default function KnowledgeBasePage() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [kb, setKb] = useState<KnowledgeBase | null>(null);
  const [docs, setDocs] = useState<Document[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [k, d] = await Promise.all([
      unwrap(await api.GET("/knowledge-bases/{kb_id}", { params: { path: { kb_id: id } } })),
      listDocuments(id),
    ]);
    setKb(k);
    setDocs(d.items);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => null);
    }, [load]),
  );

  // 还有文档在排队 / 处理: 每 2 秒取一次, 都好了就停
  const inFlight = docs?.some((d) => d.status === "pending" || d.status === "processing") ?? false;
  useEffect(() => {
    if (!inFlight) return;
    const timer = setInterval(() => load().catch(() => null), 2000);
    return () => clearInterval(timer);
  }, [inFlight, load]);

  async function upload() {
    const picked = await getDocumentAsync({ type: ACCEPT, copyToCacheDirectory: true });
    const file = picked.canceled ? null : picked.assets[0];
    if (!file) return;
    setBusy(true);
    setNote(null);
    try {
      await uploadDocument(id, { uri: file.uri, name: file.name, mimeType: file.mimeType, file: file.file });
      await load();
    } catch (e) {
      setNote({ text: isApiError(e) ? errorMessage(e, t) : t.auth.errors.failed, error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: ui.paper }}
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 22, paddingBottom: insets.bottom + 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load().catch(() => null); setRefreshing(false); }} tintColor={ui.brand} />}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.mobile.phone.back}
        onPress={() => router.back()}
        style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line }}
      >
        <Feather name="chevron-left" size={20} color={ui.ink} />
      </Pressable>

      <T variant="eyebrow" style={{ marginTop: 22 }}>{docs ? t.mobile.library.files(docs.length) : " "}</T>
      <T variant="display" style={{ marginTop: 8, fontSize: 32, lineHeight: 36 }}>{kb?.name ?? ""}</T>
      {kb?.description ? <T variant="greet" style={{ marginTop: 8 }}>{kb.description}</T> : null}

      <View style={{ marginTop: 22, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Button
          label={busy ? t.documents.upload.uploading : t.documents.upload.button}
          busy={busy}
          disabled={busy}
          height={44}
          leading={busy ? undefined : <Feather name="arrow-up" size={16} color="#fff" />}
          onPress={upload}
        />
        {/* 学习报告: 这个知识库学到哪了 (app/report.tsx) */}
        <Button
          variant="outline"
          label={t.learn.report.open}
          height={44}
          leading={<Feather name="star" size={15} color={ui.ink} />}
          onPress={() => router.push({ pathname: "/report", params: { kb: id, title: kb?.name ?? "" } })}
        />
      </View>
      <T variant="small" style={{ marginTop: 8 }}>{t.documents.upload.formats}</T>
      {note && <T variant="small" color={note.error ? ui.danger : ui.graphite} style={{ marginTop: 8 }}>{note.text}</T>}

      <View style={{ marginTop: 30, gap: 24 }}>
        {docs?.map((d, i) => {
          const color = ART_COLORS[i % ART_COLORS.length];
          const ready = d.status === "ready";
          return (
            <Pressable key={d.id} accessibilityRole="button" disabled={!ready} onPress={() => router.push({ pathname: "/source", params: { doc: d.id } })}>
              <IndexCard tab={ui.tab[color]} padding={14}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <DocIcon color={ui.art[color]} width={30} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium }}>{d.filename}</T>
                    <T variant="small" numberOfLines={2} style={{ marginTop: 2 }}>
                      {d.status === "failed" && d.error ? t.documents.detail.indexingFailed(d.error) : formatBytes(d.size_bytes)}
                    </T>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: STATUS_COLOR[d.status] }} />
                    <T variant="small" color={STATUS_COLOR[d.status]}>{t.ui.status[d.status]}</T>
                    {ready && <Feather name="chevron-right" size={16} color={ui.off} />}
                  </View>
                </View>
              </IndexCard>
            </Pressable>
          );
        })}
        {docs?.length === 0 && (
          <EmptyState art="upload" title={t.mobile.empty.files.title} body={t.mobile.empty.files.body} action={t.mobile.empty.upload} onAction={upload} step={1} />
        )}
      </View>
    </ScrollView>
  );
}
