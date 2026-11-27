/**
 * 从别的 App 进来的文件, 放进哪个知识库 (分享进来 / 用其他应用打开, 见 src/features/share/incoming.ts).
 * 从底部升起 (transition.sheet): 文件一行 (格式图块 + 名字 + 格式 · 大小) → 放进哪个知识库 (和标签页同一个切换, 默认当前的)
 * → 黑色「上传」+ 灰字「取消」. 传完跳到那个知识库 (那里能看到它在处理中).
 * 在本机先查一遍格式和大小 (共用的格式表, 4 MB), 不支持的直接说, 不传; 真正的检查还是在后端.
 */

import { formatBytes } from "@askfolio/core/format";
import { FILE_FORMATS, formatOfFilename, MAX_UPLOAD_BYTES } from "@askfolio/core/formats";
import { router } from "expo-router";
import { useShareIntentContext } from "expo-share-intent";
import { useState } from "react";
import { View } from "react-native";
import { errorText } from "@/api/error-text";
import { reloadLibraries } from "@/features/libraries/store";
import { uploadFile } from "@/features/libraries/upload";
import { setCurrentLibrary } from "@/features/libraries/current";
import { useCurrentLibrary } from "@/features/libraries/use-current";
import { discardIncoming, useIncoming } from "@/features/share/incoming";
import { useT } from "@/i18n";
import { font, space, typo, ui } from "@/theme";
import { FileTile, listCard } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { LibraryPicker } from "@/ui/library-picker";
import { Screen } from "@/ui/screen";
import { T } from "@/ui/text";

export default function Share() {
  const t = useT();
  const s = t.mobile.share;
  const file = useIncoming();
  const { resetShareIntent } = useShareIntentContext();
  const { items, current } = useCurrentLibrary();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    discardIncoming();
    resetShareIntent();
    if (router.canGoBack()) router.back();
    else router.replace("/learn");
  }

  if (!file) return <Screen><View /></Screen>;
  const format = formatOfFilename(file.name);
  const supported = FILE_FORMATS.some((f) => f.ext === format.ext);
  const tooLarge = typeof file.size === "number" && file.size > MAX_UPLOAD_BYTES;
  const problem = !supported
    ? s.unsupported(FILE_FORMATS.map((f) => f.ext).join(" / "))
    : tooLarge
      ? s.tooLarge(Math.round(MAX_UPLOAD_BYTES / 1_000_000))
      : null;

  async function upload() {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      await uploadFile(current.kb.id, { uri: file!.uri, name: file!.name, mimeType: file!.mimeType });
      discardIncoming();
      resetShareIntent();
      reloadLibraries();
      // 传完回到知识库标签, 选中这个知识库 (以前去单独的知识库详情页, 2026-11-26 删了那一页)
      setCurrentLibrary(current.kb.id);
      router.dismissTo("/library");
    } catch (e) {
      setError(errorText(e, t) || s.failed);
      setBusy(false);
    }
  }

  return (
    <Screen>
      <T variant="display">{s.title}</T>

      {/* 文件 */}
      <View style={{ ...listCard, marginTop: space[5], padding: space[3], flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <FileTile name={file.name} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="body" numberOfLines={2} style={{ fontFamily: font.medium }}>{file.name}</T>
          <T variant="small" style={{ marginTop: space[0.5], ...typo[12] }}>
            {[supported ? format.ext : null, typeof file.size === "number" ? formatBytes(file.size) : null].filter(Boolean).join(" · ")}
          </T>
        </View>
      </View>
      {problem && <T variant="small" color={ui.danger} style={{ marginTop: space[2] }}>{problem}</T>}

      {/* 放进哪个知识库: 和标签页同一个切换 (选了也会变成当前知识库) */}
      {!problem && (
        <View style={{ marginTop: space[6] }}>
          <T variant="eyebrow">{s.to}</T>
          {current ? (
            <View style={{ marginTop: space[2], flexDirection: "row" }}>
              <LibraryPicker libraries={items ?? []} current={current.kb} />
            </View>
          ) : (
            <T variant="small" style={{ marginTop: space[2] }}>{s.noLibrary}</T>
          )}
        </View>
      )}

      {error && <T variant="small" color={ui.danger} style={{ marginTop: space[3] }}>{error}</T>}

      <View style={{ marginTop: space[6], gap: space[1.5] }}>
        {!problem && current && <Button label={s.upload} height={52} busy={busy} onPress={upload} />}
        {!problem && !current && <Button label={s.create} height={52} onPress={() => router.push("/new-library")} />}
        <Button variant="plain" label={t.ui.cancel} height={44} disabled={busy} onPress={close} />
      </View>
    </Screen>
  );
}
