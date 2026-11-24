/**
 * 一个知识库: 淡紫大方块写知识库名和说明 (右上角两个小圆钮: 编辑 → app/edit-library.tsx, 删除 → 确认后删掉整个知识库),
 * 下面两块小方块 (问问它 → 提问, 学习报告),
 * 再下面是文档列表 (文件小图块 + 名字 + 大小 + 处理状态), 标题右边「上传」.
 * 数据就是标签页共用的那份 (features/libraries/store.ts):
 * 上传后 reloadLibraries, 还有文档在排队 / 处理时每 2 秒只重新取这一个知识库 (useProcessingPoll).
 * 点一份已就绪的文档: 看原文 (app/source.tsx); 左滑一行删除, 处理失败的在列表上方单独一块 (features/libraries/doc-actions.tsx).
 */

import { formatBytes, formatCalendarDate } from "@askfolio/core/format";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { deleteKnowledgeBase } from "@/api/client";
import { errorText } from "@/api/error-text";
import { Art, folder } from "@/art/art";
import { FailedCard, useDocActions } from "@/features/libraries/doc-actions";
import { reloadLibraries, useLibraryData } from "@/features/libraries/store";
import { pickAndUpload } from "@/features/libraries/upload";
import { useProcessingPoll } from "@/features/libraries/use-current";
import { useLocale, useT } from "@/i18n";
import { alpha, radius, ui } from "@/theme";
import { Tile, TileText } from "@/ui/blocks";
import { ConfirmSheet } from "@/ui/confirm-sheet";
import { DocRow, StatusDot } from "@/ui/doc-row";
import { SwipeRow } from "@/ui/swipe-row";
import { UploadTile } from "@/ui/empty";
import { RoundButton } from "@/ui/round-button";
import { T } from "@/ui/text";
import { Screen } from "@/ui/screen";
import { onTile } from "@/ui/on-tile";

/** 标题方块右上角的小圆钮 (半透明白底 + 墨色图标) */
function TileIconButton({ icon, label, onPress }: { icon: "edit-2" | "trash-2"; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ width: 32, height: 32, borderRadius: radius.pill, backgroundColor: alpha(onTile.card, pressed ? 0.95 : 0.75), alignItems: "center", justifyContent: "center" })}
    >
      <Feather name={icon} size={14} color={onTile.ink} />
    </Pressable>
  );
}

export default function KnowledgeBasePage() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, refreshing, refresh } = useLibraryData();
  const library = items?.find((x) => x.kb.id === id);
  const kb = library?.kb;
  const docs = library?.documents;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const locale = useLocale();
  useProcessingPoll(id, docs);
  const actions = useDocActions(id, kb?.name ?? "");
  const [removingKb, setRemovingKb] = useState(false);
  const [kbBusy, setKbBusy] = useState(false);
  const [kbError, setKbError] = useState<string | null>(null);

  async function removeKb() {
    setKbBusy(true);
    setKbError(null);
    try {
      await deleteKnowledgeBase(id);
      await reloadLibraries(); // 三个标签页共用的当前知识库会自己换成剩下的第一个
      setRemovingKb(false);
      // 这一页已经没有了: 能返回就返回, 直接打开的 (没有上一页) 回书架
      if (router.canGoBack()) router.back();
      else router.replace("/library");
    } catch (e) {
      setKbError(errorText(e, t));
    } finally {
      setKbBusy(false);
    }
  }
  // 处理失败的不放进列表, 单独在列表上方一块提示 (FailedCard)
  const failed = docs?.filter((d) => d.status === "failed") ?? [];
  const listed = docs?.filter((d) => d.status !== "failed");

  async function upload() {
    setBusy(true);
    setNote(null);
    try {
      if (await pickAndUpload(id)) await reloadLibraries();
    } catch (e) {
      setNote(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  const m = t.mobile.library;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <RoundButton icon="chevron-left" label={t.ui.back} />

      {/* 数据取到了却没有这个知识库 (删掉了, 或者换了账号): 只说一句, 不显示文档和上传 */}
      {items && !kb && <T variant="body" color={ui.graphite} style={{ marginTop: 40, textAlign: "center" }}>{t.errors.codes.kbNotFound}</T>}

      {kb && (
        <Tile color="lilac" height={176} padding={20} style={{ marginTop: 16 }}>
          <T variant="eyebrow" color={alpha(onTile.ink, 0.6)} style={{ textTransform: "none", letterSpacing: 0.2 }}>
            {formatCalendarDate(kb.created_at, locale)}
          </T>
          <View style={{ marginTop: 8, paddingRight: 110 }}>
            <TileText title={kb.name} sub={kb.description || undefined} big />
          </View>
          <View style={{ position: "absolute", right: 16, bottom: 14 }} pointerEvents="none">
            <Art name={folder("lilac", docs?.length ?? 0)} width={120} />
          </View>
          {/* 右上角两个小圆钮: 编辑 (名字和描述) 和删除整个知识库; 只有图标, 不写字 */}
          <View style={{ position: "absolute", top: 14, right: 14, flexDirection: "row", gap: 8 }}>
            <TileIconButton icon="edit-2" label={t.kb.owner.settings} onPress={() => router.push({ pathname: "/edit-library", params: { id } })} />
            <TileIconButton icon="trash-2" label={t.kb.owner.deleteLabel} onPress={() => setRemovingKb(true)} />
          </View>
        </Tile>
      )}

      {kb && (
        <View style={{ marginTop: 12, flexDirection: "row", gap: 12 }}>
          <Tile color="butter" padding={16} style={{ flex: 1 }} onPress={() => router.navigate("/ask")}>
            <TileText title={m.askIt.title} sub={m.askIt.sub} />
          </Tile>
          <Tile color="mint" padding={16} style={{ flex: 1 }} onPress={() => router.push({ pathname: "/report", params: { kb: id, title: kb.name } })}>
            <TileText title={t.learn.report.open} sub={library ? m.report(library.learn.known, library.learn.total) : " "} />
          </Tile>
        </View>
      )}

      {kb && (
        <>
      <View style={{ marginTop: 26, marginBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T variant="heading">{m.docsTitle}</T>
        <Pressable accessibilityRole="button" disabled={busy} onPress={upload} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, opacity: pressed || busy ? 0.6 : 1 })}>
          <Feather name="plus" size={14} color={ui.brand} />
          <T variant="small" color={ui.brand}>{busy ? t.documents.upload.uploading : m.upload}</T>
        </Pressable>
      </View>
      {note && <T variant="small" color={ui.danger} style={{ marginBottom: 8 }}>{note}</T>}

      <View style={{ gap: 10 }}>
        {failed.map((d) => (
          <FailedCard key={d.id} doc={d} retrying={actions.retrying === d.id} onRetry={() => actions.retry(d)} onRemove={() => actions.askRemove(d)} />
        ))}
        {listed?.map((d) => (
          <SwipeRow key={d.id} label={m.remove.action} onAction={() => actions.askRemove(d)}>
            <DocRow
              filename={d.filename}
              title={d.filename}
              meta={formatBytes(d.size_bytes)}
              mono
              // 已就绪的右边什么都不放 (列表保持干净); 排队 / 处理中才有一个小点
              right={d.status === "ready" ? undefined : <StatusDot status={d.status} />}
              disabled={d.status !== "ready"}
              onPress={() => router.push({ pathname: "/source", params: { doc: d.id } })}
            />
          </SwipeRow>
        ))}
        {docs?.length === 0 && (
          <UploadTile big busy={busy} onPress={upload} />
        )}
      </View>
        </>
      )}
      {actions.sheet}
      {kb && (
        <ConfirmSheet
          open={removingKb}
          onClose={() => {
            setRemovingKb(false);
            setKbError(null);
          }}
          title={m.removeKb.title(kb.name)}
          body={m.removeKb.body(docs?.length ?? 0)}
          confirm={m.remove.confirm}
          keep={m.remove.keep}
          busy={kbBusy}
          error={kbError}
          onConfirm={removeKb}
        />
      )}
    </Screen>
  );
}
