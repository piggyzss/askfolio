/**
 * 知识库标签: 书架 (理由见 docs/product/design-log.md). 一次看一个知识库:
 *   头部: 统一的 TabHeader:「书架」+ 右边知识库胶囊 (三页共用的当前知识库, ui/library-picker.tsx);
 *         只有书架的列表里多一个「新建知识库」
 *   淡紫大方块: 知识库名, 几份文档 · 掌握几节, 每节一段的掌握度条, 右下角网页的文件夹插画; 点了进知识库详情
 *   还在上手阶段 (一份文档都没有, src/features/onboarding.ts): 三步进度
 *   文档: 每份一行 (文件小图块 + 名字 + 几节 / 处理状态 + 掌握状态); 刚上传的显示排队中 / 处理中, 每 2 秒刷新一次.
 *         还没练过的文档不显示掌握状态 (写「未开始」和处理状态在同一个位置, 容易误会成文档没处理好)
 *   奶油黄的上传方块: 空知识库时占一大块, 有文档时矮一点放在最下面
 * 数据来自四个标签页共用的知识库数据 (features/libraries/store.ts): 文档列表给处理状态, 学习总览给章节和掌握状态, 两份按文档 id 对上.
 */

import { documentState } from "@askfolio/core/learn";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Art, folder } from "@/art/art";
import { errorText } from "@/api/error-text";
import { pickAndUpload } from "@/features/libraries/upload";
import { reloadLibraries } from "@/features/libraries/store";
import { FailedCard, useDocActions } from "@/features/libraries/doc-actions";
import { useCurrentLibrary, useProcessingPoll } from "@/features/libraries/use-current";
import { useT } from "@/i18n";
import { ui } from "@/theme";
import { StatePill, Tile, TileText } from "@/ui/blocks";
import { DocRow, StatusDot } from "@/ui/doc-row";
import { SwipeRow } from "@/ui/swipe-row";
import { EmptyState, Steps, UploadTile } from "@/ui/empty";
import { LibraryPicker } from "@/ui/library-picker";
import { Segments } from "@/ui/marks";
import { TabHeader } from "@/ui/tab-header";
import { T } from "@/ui/text";
import { Screen } from "@/ui/screen";


export default function Library() {
  const t = useT();
  const l = t.mobile.library;
  const libs = useCurrentLibrary();
  const { items, current, step } = { ...libs, items: libs.items ?? [] };
  const [uploading, setUploading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const learned = current?.learn;
  const sections = learned?.documents.flatMap((d) => d.sections) ?? [];
  useProcessingPoll(current?.kb.id, current?.documents);
  const actions = useDocActions(current?.kb.id ?? "", current?.kb.name ?? "");

  async function upload() {
    if (!current) return;
    setUploading(true);
    setNote(null);
    try {
      // 传完重新取一遍: 学习、提问页也跟着看到新文档
      if (await pickAndUpload(current.kb.id)) await reloadLibraries();
    } catch (e) {
      setNote(errorText(e, t));
    } finally {
      setUploading(false);
    }
  }

  return (
    <Screen tab refreshing={libs.refreshing} onRefresh={libs.refresh}>
      <TabHeader
        title={l.shelf}
        right={
          <LibraryPicker
            libraries={items}
            current={current?.kb ?? null}
            onCreate={() => router.push("/new-library")}
          />
        }
      />

      {libs.error && !libs.items && <T variant="small" style={{ marginTop: 30, textAlign: "center" }}>{t.mobile.home.loadFailed}</T>}

      {step === 0 && (
        <EmptyState art="newFolder" title={t.mobile.empty.library.title} body={t.mobile.empty.library.body} action={t.kb.create.button} onAction={() => router.push("/new-library")} step={0} />
      )}

      {current && (
        <>
          <Tile color="lilac" height={170} padding={20} style={{ marginTop: 20 }} onPress={() => router.push({ pathname: "/kb/[id]", params: { id: current.kb.id } })}>
            <View style={{ paddingRight: 120 }}>
              <TileText title={current.kb.name} sub={l.shelfMeta(current.documents.length, learned?.known ?? 0, learned?.total ?? 0)} />
            </View>
            {sections.length > 0 && (
              <View style={{ position: "absolute", left: 20, bottom: 20, width: 150 }}>
                <Segments states={sections.map((s) => s.state)} height={7} />
              </View>
            )}
            <View style={{ position: "absolute", right: 16, bottom: 14 }} pointerEvents="none">
              <Art name={folder("lilac", current.documents.length)} width={130} />
            </View>
          </Tile>

          {/* 上手阶段: 三步走到哪了 (刚新建完知识库跳过来, 在第 2 步) */}
          {step === 1 && (
            <View style={{ marginTop: 12 }}>
              <Steps step={1} />
            </View>
          )}

          {current.documents.length > 0 && (
            <T variant="heading" style={{ marginTop: 26, marginBottom: 12 }}>{l.docsTitle}</T>
          )}
          <View style={{ gap: 10, marginTop: current.documents.length ? 0 : 12 }}>
            {/* 处理失败的不放进列表, 单独一块提示 (features/libraries/doc-actions.tsx) */}
            {current.documents
              .filter((d) => d.status === "failed")
              .map((d) => (
                <FailedCard key={d.id} doc={d} retrying={actions.retrying === d.id} onRetry={() => actions.retry(d)} onRemove={() => actions.askRemove(d)} />
              ))}
            {current.documents
              .filter((d) => d.status !== "failed")
              .map((d) => {
                const doc = learned?.documents.find((x) => x.id === d.id);
                const review = doc?.sections.filter((x) => x.state === "review").length ?? 0;
                const state = doc?.sections.length ? documentState(doc) : null;
                return (
                  <SwipeRow key={d.id} label={l.remove.action} onAction={() => actions.askRemove(d)}>
                    <DocRow
                      filename={d.filename}
                      title={doc?.title ?? d.filename}
                      meta={doc ? l.docMeta(doc.sections.length, review) : d.filename}
                      // 处理好了显示掌握状态; 还没练过 (new) 不显示: 写「未开始」容易被看成文档没处理好
                      right={d.status === "ready" && state ? state === "new" ? null : <StatePill state={state} /> : <StatusDot status={d.status} />}
                      disabled={!doc?.sections.length}
                      // 先进文档页 (看每节学到哪, 挑一节练); 练整份在文档页上
                      onPress={() => doc && router.push({ pathname: "/doc/[id]", params: { id: doc.id, kb: current.kb.id } })}
                    />
                  </SwipeRow>
                );
              })}
            <UploadTile big={current.documents.length === 0} busy={uploading} onPress={upload} />
            {note && <T variant="small" color={ui.danger}>{note}</T>}
          </View>
        </>
      )}

      {actions.sheet}
    </Screen>
  );
}
