/**
 * 文档的删除和重试, 知识库标签和知识库详情两页共用:
 *   useDocActions   左滑「删除」先弹确认 (ui/confirm-sheet.tsx), 确认后删掉并刷新这个知识库; 失败的文档「再试一次」
 *   FailedCard      处理失败的文档不放进列表里标红, 而是列表上方一张白卡 (不用粉色底, 见样式规范 12.5):
 *                   为难的 Folio + 一句人话说原因 + 墨黑「再试一次」和灰字「删掉它」
 *
 * 失败原因: 后端存的是一句英文 (worker 的 PermanentJobError), 常见的两种翻成人话, 其他的原样附在文件名后面.
 */

import { type Document, limitMessage } from "@askfolio/core/api";
import { failureReason } from "@askfolio/core/documents";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { deleteDocument, retryDocument } from "@/api/client";
import { errorText } from "@/api/error-text";
import { Art } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, alphas, font, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { listCard } from "@/ui/blocks";
import { ConfirmSheet } from "@/ui/confirm-sheet";
import { T } from "@/ui/text";
import { reloadLibrary } from "./store";

export function useDocActions(kbId: string, kbName: string) {
  const t = useT();
  const r = t.mobile.library.remove;
  const [target, setTarget] = useState<Document | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);

  async function remove() {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await deleteDocument(target.id);
      await reloadLibrary(kbId);
      setTarget(null);
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  async function retry(doc: Document) {
    setRetrying(doc.id);
    try {
      await retryDocument(doc.id);
      await reloadLibrary(kbId); // 状态变回排队中, 页面的轮询 (useProcessingPoll) 接着盯
    } catch {
      // 重试本身失败 (网络断了): 卡片还在, 再点一次就好
    } finally {
      setRetrying(null);
    }
  }

  const sheet = (
    <ConfirmSheet
      open={target !== null}
      onClose={() => {
        setTarget(null);
        setError(null);
      }}
      title={target ? r.title(target.filename) : ""}
      body={r.body(kbName)}
      confirm={t.ui.delete}
      keep={r.keep}
      busy={busy}
      error={error}
      onConfirm={remove}
    />
  );

  return { askRemove: setTarget, retry, retrying, sheet };
}

/** 后端的失败原因 → 一句人话 (怎么归类在 core documents.ts 的 failureReason, 和网页一样); 卡片上没有文件名, 句子里带 */
function reason(doc: Document, t: ReturnType<typeof useT>): string {
  const f = t.mobile.library.failed;
  const r = failureReason(doc);
  if (r.kind === "limit") return `${doc.filename}: ${limitMessage(r.failure, t)}`;
  if (r.kind === "noText") return f.reason.noText(doc.filename);
  if (r.kind === "missing") return f.reason.missing(doc.filename);
  return f.reason.other(doc.filename, r.error);
}

export function FailedCard({ doc, retrying, onRetry, onRemove }: { doc: Document; retrying: boolean; onRetry: () => void; onRemove: () => void }) {
  const t = useT();
  const f = t.mobile.library.failed;
  return (
    <View style={{ ...listCard, padding: space[4], flexDirection: "row", gap: space[3] }}>
      <Art name="folio_peach_sad" width={46} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="body" style={{ fontFamily: font.medium }}>{f.title}</T>
        <T variant="small" color={alpha(ui.ink, alphas[60])} style={{ marginTop: space[0.5], ...typo[13] }}>{reason(doc, t)}</T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[4], marginTop: space[3] }}>
          <Pressable
            accessibilityRole="button"
            disabled={retrying}
            onPress={onRetry}
            style={({ pressed }) => ({ height: 32, paddingHorizontal: space[3], borderRadius: radius.pill, backgroundColor: ui.fill, flexDirection: "row", alignItems: "center", gap: space[1.5], opacity: pressed ? pressedOpacity : 1 })}
          >
            {retrying && <ActivityIndicator size="small" color={ui.onFill} />}
            <T variant="small" color={ui.onFill} style={{ ...typo[13], fontFamily: font.medium }}>{retrying ? f.retrying : f.retry}</T>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={retrying} onPress={onRemove} hitSlop={8}>
            <T variant="small" color={alpha(ui.ink, alphas[60])} style={{ ...typo[13] }}>{f.remove}</T>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
