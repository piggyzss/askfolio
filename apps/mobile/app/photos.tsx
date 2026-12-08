/**
 * 拍照上传 (docs/ideas/rag/photo-upload.md): 从知识库标签 / 知识库的「拍照上传」进来, 盖满整屏 (transition.cover).
 *
 *   还没有页    一句说明 + 「扫描页面」(自己的拍照页 features/photos/page-camera.tsx: 按快门才拍, 可以连拍) / 「从相册选」
 *   有页了      名字输入框 → 每页一张卡 (缩略图 + 第几页 + 状态 / 认出来的字的开头);
 *              点一张展开: 大图 + 可以改的文字 (对照照片改认错的地方) + 往前挪 / 往后挪 / 删掉
 *              → 「再扫几页」/「从相册选」→ 底部黑色「放进知识库（n 页）」
 *   放进去以后  跳到这个知识库 (文档在那里显示处理中, 和普通上传一样)
 * 认不出来的页 (太糊, 没字) 显示原因, 可以重试或删掉; 确认时它们不放进去.
 * 页面底部一行小字说明照片会发给 Google Gemini 识别.
 * 参数: kb = 放进哪个知识库.
 */

import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { setCurrentLibrary } from "@/features/libraries/current";
import { useState } from "react";
import { ActivityIndicator, Image, Pressable, TextInput, View } from "react-native";
import { createPhotoDocument } from "@/api/client";
import { errorText } from "@/api/error-text";
import { reloadLibraries } from "@/features/libraries/store";
import { PageCamera, pickPhotos, scanAvailable } from "@/features/photos/capture";
import type { Shot } from "@/features/photos/page-camera";
import { confirmable, type Page, usePages } from "@/features/photos/pages";
import { useT } from "@/i18n";
import { border, font, iconSize, radius, space, typo, ui } from "@/theme";
import { listCard } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { ConfirmSheet } from "@/ui/confirm-sheet";
import { Field } from "@/ui/field";
import { Item, Layout, Reveal, Swap } from "@/ui/motion";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { T } from "@/ui/text";

const MAX_PAGES = 30;

export default function Photos() {
  const t = useT();
  const p = t.mobile.photos;
  const { kb } = useLocalSearchParams<{ kb: string }>();
  const { pages, add, retry, remove, edit, move } = usePages(kb);
  const [title, setTitle] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [camera, setCamera] = useState(false);
  const { ready, skipped, busy: reading } = confirmable(pages);
  const room = MAX_PAGES - pages.length;

  function scan() {
    setCamera(true);
  }
  function shot(shots: Shot[]) {
    setCamera(false);
    add(shots.slice(0, room).map((sh) => ({ uri: sh.uri, size: { width: sh.width, height: sh.height } })));
  }
  async function album() {
    const picked = await pickPhotos(room);
    add(picked.map((ph) => ({ uri: ph.uri, size: { width: ph.width, height: ph.height } })));
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await createPhotoDocument(kb, title.trim(), ready.map((pg) => ({ id: pg.id!, text: pg.text })));
      reloadLibraries();
      // 传完回到知识库标签, 选中这个知识库 (以前去单独的知识库详情页, 2026-11-26 删了那一页)
      setCurrentLibrary(kb);
      router.dismissTo("/library");
    } catch (e) {
      setError(errorText(e, t));
      setBusy(false);
    }
  }

  const close = () => (pages.length ? setDiscarding(true) : router.back());

  return (
    <Screen keyboard>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <RoundButton icon="x" label={t.ui.close} onPress={close} />
      </View>
      <T variant="display" style={{ marginTop: space[4] }}>{p.title}</T>

      {pages.length === 0 ? (
        <>
          <T variant="body" color={ui.graphite} style={{ marginTop: space[2] }}>{p.intro}</T>
          <View style={{ marginTop: space[6], gap: space[2] }}>
            {scanAvailable && <Button label={p.scan} height={52} leading={<Feather name="camera" size={iconSize[16]} color={ui.onFill} />} onPress={scan} />}
            <Button variant={scanAvailable ? "outline" : "primary"} label={p.album} height={52} leading={<Feather name="image" size={iconSize[16]} color={scanAvailable ? ui.ink : ui.onFill} />} onPress={album} />
            {!scanAvailable && <T variant="small" style={{ textAlign: "center" }}>{p.noScanner}</T>}
          </View>
        </>
      ) : (
        <>
          <T variant="eyebrow" style={{ marginTop: space[5] }}>{p.docTitle}</T>
          <View style={{ marginTop: space[2] }}>
            <Field value={title} onChangeText={setTitle} placeholder={p.titlePlaceholder} returnKeyType="done" />
          </View>

          <View style={{ marginTop: space[5], gap: space[2] }}>
            {pages.map((page, i) => (
              <Item key={page.key} index={i}>
              <PageCard
                page={page}
                n={i + 1}
                open={open === page.key}
                onToggle={() => setOpen(open === page.key ? null : page.key)}
                onEdit={(text) => edit(page.key, text)}
                onRetry={() => retry(page.key)}
                onRemove={() => remove(page.key)}
                onMove={(by) => move(page.key, by)}
                first={i === 0}
                last={i === pages.length - 1}
              />
              </Item>
            ))}
          </View>

          {room > 0 && (
            <View style={{ flexDirection: "row", gap: space[2], marginTop: space[3] }}>
              {scanAvailable && <Button flex variant="outline" label={p.more} height={44} leading={<Feather name="camera" size={iconSize[16]} color={ui.ink} />} onPress={scan} />}
              <Button flex variant="outline" label={p.albumShort} height={44} leading={<Feather name="image" size={iconSize[16]} color={ui.ink} />} onPress={album} />
            </View>
          )}

          <Reveal show={skipped > 0}><T variant="small" style={{ marginTop: space[4] }}>{p.skipped(skipped)}</T></Reveal>
          <Reveal show={!!error}><T variant="small" color={ui.danger} style={{ marginTop: space[3] }}>{error}</T></Reveal>
          <View style={{ marginTop: space[4] }}>
            <Button label={p.confirm(ready.length)} height={54} busy={busy} disabled={reading || ready.length === 0} onPress={confirm} />
          </View>
        </>
      )}

      <T variant="small" style={{ marginTop: space[5], ...typo[12], textAlign: "center" }}>{p.privacy}</T>

      {PageCamera && <PageCamera open={camera} limit={room} onClose={() => setCamera(false)} onDone={shot} />}

      <ConfirmSheet
        open={discarding}
        onClose={() => setDiscarding(false)}
        title={p.discardTitle}
        body={p.discardBody}
        confirm={p.discard}
        keep={p.keep}
        onConfirm={() => {
          setDiscarding(false);
          router.back();
        }}
      />
    </Screen>
  );
}

/** 一页: 收起时是一行 (缩略图 + 第几页 + 状态或文字开头), 展开后是大图 + 可以改的文字 */
function PageCard({ page, n, open, onToggle, onEdit, onRetry, onRemove, onMove, first, last }: {
  page: Page;
  n: number;
  open: boolean;
  onToggle: () => void;
  onEdit: (text: string) => void;
  onRetry: () => void;
  onRemove: () => void;
  onMove: (by: -1 | 1) => void;
  first: boolean;
  last: boolean;
}) {
  const t = useT();
  const p = t.mobile.photos;
  const failed = page.status === "failed";
  const status = page.status === "waiting" ? p.waiting : page.status === "reading" ? p.reading : failed ? errorText(page.error, t) : null;
  return (
    <Layout style={{ ...listCard, padding: space[3] }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={page.status === "done" ? onToggle : undefined} style={{ flexDirection: "row", gap: space[3] }}>
        <Image source={{ uri: page.uri }} style={{ width: 56, height: 74, borderRadius: radius.sm, backgroundColor: ui.paper }} />
        <View style={{ flex: 1, minWidth: 0, justifyContent: "center" }}>
          <T variant="body" style={{ fontFamily: font.medium }}>{p.page(n)}</T>
          {status ? (
            <Swap id={page.status} style={{ flexDirection: "row", alignItems: "center", gap: space[1.5], marginTop: space[1] }}>
              {!failed && <ActivityIndicator size="small" color={ui.brand} style={{ transform: [{ scale: 0.7 }] }} />}
              <T variant="small" color={failed ? ui.danger : ui.graphite} style={{ flexShrink: 1 }}>{status}</T>
            </Swap>
          ) : (
            <Swap id="done"><T variant="small" numberOfLines={2} style={{ marginTop: space[1] }}>{page.text}</T></Swap>
          )}
        </View>
        {page.status === "done" && <Feather name={open ? "chevron-up" : "chevron-down"} size={iconSize[20]} color={ui.soft} style={{ alignSelf: "center" }} />}
      </Pressable>

      <Reveal show={failed} style={{ flexDirection: "row", gap: space[2], marginTop: space[2] }}>
        <Button variant="outline" label={t.ui.tryAgain} height={36} onPress={onRetry} />
        <Button variant="plain" label={p.remove} height={36} onPress={onRemove} />
      </Reveal>

      <Reveal show={open} style={{ marginTop: space[3] }}>
          <Image
            source={{ uri: page.uri }}
            resizeMode="contain"
            style={{ width: "100%", aspectRatio: page.size ? page.size.width / page.size.height : 3 / 4, borderRadius: radius.md, backgroundColor: ui.paper }}
          />
          <T variant="small" style={{ marginTop: space[3] }}>{p.checkHint}</T>
          <TextInput
            value={page.text}
            onChangeText={onEdit}
            multiline
            scrollEnabled={false}
            style={{ marginTop: space[2], minHeight: 160, padding: space[3], borderRadius: radius.md, borderWidth: border.hair, borderColor: ui.line, backgroundColor: ui.card, ...typo[15], fontFamily: font.regular, color: ui.ink, textAlignVertical: "top" }}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], marginTop: space[2] }}>
            {!first && <Button variant="outline" label={p.earlier} height={36} onPress={() => onMove(-1)} />}
            {!last && <Button variant="outline" label={p.later} height={36} onPress={() => onMove(1)} />}
            <Button variant="plain" label={p.remove} height={36} color={ui.graphite} onPress={onRemove} />
          </View>
      </Reveal>
    </Layout>
  );
}
