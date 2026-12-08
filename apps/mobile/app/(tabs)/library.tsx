/**
 * 知识库标签 (理由见 docs/product/design-log.md). 一次看一个知识库 (2026-11-26 定):
 *   头部: 统一的 TabHeader:「知识库」+ 标题下面和学习、提问页一样的小切换入口 (ui/library-picker.tsx,
 *         抽屉最下面「+ 新建知识库」); 右上角扫码. 卡片和标题的间距和学习页一样 (space[5])
 *   当前知识库的一张卡 (features/libraries/library-card.tsx): 名字、简介、几份文档, 右上角「···」→ 抽屉里编辑 / 删除 (ui/menu-sheet.tsx)
 *   下面「文档」小标题 + 文档列表
 *   还在上手阶段 (一份文档都没有, @askfolio/core/documents 的 onboardingStep): 三步进度;
 *   后端开了公共知识库时, 空状态下面有同一张「浏览公共知识库」卡 (A1, 和切换抽屉共用)
 *   文档: 每份一行 (文件小图块 + 文件名 + 大小 + 右边上传和索引的状态胶囊: 排队中 / 处理中 / 已就绪 / 失败); 刚上传的每 2 秒刷新一次.
 *         不显示学习状态 (在学 / 熟悉 / 已掌握): 那是学习页关心的事, 知识库这里只关心文件传上去、能用了没有
 *   奶油黄的上传方块: 空知识库时占一大块, 有文档时矮一点放在最下面; 下面两行: 拍照上传, 从网页导入 (点了弹出贴网址的抽屉)
 * 数据来自几个标签页共用的知识库数据 (features/libraries/store.ts): 知识库 + 文档和处理状态, 不含学习数据.
 * 选中的是公共知识库 (kb.catalog, 平台收录的开源文档) 时只读: 卡片下面是来源卡片 (features/libraries/public.tsx),
 *   文档不能左滑删除, 没有上传 / 拍照 / 网页入口; 「···」里是「从我的知识库移除」和「移除并删除我的记录」.
 */

import { groupDocuments } from "@askfolio/core/documents";
import { formatBytes } from "@askfolio/core/format";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { deleteKnowledgeBase, removePublicLibrary } from "@/api/client";
import { errorText } from "@/api/error-text";
import { pickAndUpload } from "@/features/libraries/upload";
import { reloadLibraries } from "@/features/libraries/store";
import { setCurrentLibrary } from "@/features/libraries/current";
import { FailedCard, useDocActions } from "@/features/libraries/doc-actions";
import { LibraryCard, libraryColor } from "@/features/libraries/library-card";
import { LibraryPicker } from "@/ui/library-picker";
import { useCurrentLibrary, useProcessingPoll } from "@/features/libraries/use-current";
import { useT } from "@/i18n";
import { space, ui } from "@/theme";
import { MenuSheet } from "@/ui/menu-sheet";
import { DocRow, StatusPill } from "@/ui/doc-row";
import { SwipeRow } from "@/ui/swipe-row";
import { EmptyState, PhotoEntry, Steps, UploadTile, WebEntry } from "@/ui/empty";
import { useImportQuotas } from "@/features/libraries/import-quotas";
import { leftToday } from "@askfolio/core/api";
import { useFeatures } from "@/features/app-config/app-config";
import { useStarCost } from "@/features/stars/store";
import { WebImportSheet } from "@/features/libraries/web-import-sheet";
import { BrowseCard, SourceCard } from "@/features/libraries/public";
import { Item, Layout, Reveal, Swap } from "@/ui/motion";
import { ConfirmSheet } from "@/ui/confirm-sheet";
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
  const [webOpen, setWebOpen] = useState(false);
  const features = useFeatures();
  const photoUpload = features.photo_upload;
  const publicLibraries = features.public_libraries;
  // 开着星星: 拍照花星星, 不再有每天几页的上限, 入口上不写「今天还剩 7 / 10」, 写每页花几颗
  const starsOn = features.stars;
  const photoCost = useStarCost("photo"); // 开着星星: 入口写「每页 1 颗星星」
  // 拍照、网页导入今天还剩多少: 入口上显示, 用完之前就知道
  const quotas = useImportQuotas();
  useProcessingPoll(current?.kb.id, current?.documents);
  const actions = useDocActions(current?.kb.id ?? "", current?.kb.name ?? "");

  // 删除当前知识库 (和知识库详情页同一套: 先确认, 删完重新取; 三个标签页共用的当前知识库自己换成剩下的第一个)
  const [removingKb, setRemovingKb] = useState(false);
  const [kbBusy, setKbBusy] = useState(false);
  const [kbError, setKbError] = useState<string | null>(null);
  // 公共库: 移除 (记录保留) / 移除并删除我的记录
  const [leaving, setLeaving] = useState<"keep" | "erase" | null>(null);
  const catalog = current?.kb.catalog ?? null;
  // 没读成功的单独放最上面 (要动手处理); 公共资源库不分组 (规则 core documents.ts 的 groupDocuments)
  const groups = groupDocuments(current?.documents ?? [], { catalog: !!catalog });
  async function removeKb() {
    if (!current) return;
    setKbBusy(true);
    setKbError(null);
    try {
      if (catalog) await removePublicLibrary(current.kb.id, leaving === "erase");
      else await deleteKnowledgeBase(current.kb.id);
      await reloadLibraries();
      setRemovingKb(false);
      setLeaving(null);
    } catch (e) {
      setKbError(errorText(e, t));
    } finally {
      setKbBusy(false);
    }
  }

  // 从学习 / 提问页的「还是空的，去上传资料」过来 (features/libraries/empty-prompt.tsx): 参数 upload = 知识库 id + 时间戳,
  // 切到那个知识库, 等标签切过来再直接弹出选文件. 记着处理过哪一次, 回到这个标签不会再弹
  const { upload: wantUpload } = useLocalSearchParams<{ upload?: string }>();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!wantUpload || handled.current === wantUpload) return;
    const kbId = wantUpload.split(":")[0];
    if (current?.kb.id !== kbId) {
      setCurrentLibrary(kbId);
      return;
    }
    handled.current = wantUpload;
    setTimeout(upload, 350);
    // 只在参数或当前知识库变了时处理一次; upload 每次渲染都是新函数, 放进依赖会每次都跑 (靠 handled 也会多排一次 setTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantUpload, current?.kb.id]);

  const [menuOpen, setMenuOpen] = useState(false);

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
      {/* 标题下面: 和学习、提问页一样的小切换入口; 新建知识库在切换抽屉的最下面 */}
      <TabHeader title={l.shelf} library={current ? <LibraryPicker libraries={items} current={current.kb} /> : undefined} />

      <Reveal show={!!libs.error && !libs.items}>
        <T variant="small" style={{ marginTop: space[8], textAlign: "center" }}>{t.mobile.home.loadFailed}</T>
      </Reveal>

      <Reveal show={step === 0}>
        <EmptyState art="newFolder" title={t.mobile.empty.library.title} body={t.mobile.empty.library.body} action={t.kb.create.button} onAction={() => router.push("/new-library")} step={0} />
        {/* A1: 新用户还没有知识库时也能直接逛公共库; 和切换抽屉里用同一张 BrowseCard (后端开关关着时不显示) */}
        {publicLibraries && (
          <View style={{ marginTop: space[3] }}>
            <BrowseCard onPress={() => router.push("/public-libraries")} />
          </View>
        )}
      </Reveal>

      {current && (
        <Swap id={current.kb.id} style={{ marginTop: space[5] }}>
          {/* 当前这个知识库的卡片 (features/libraries/library-card.tsx): 名字、简介、几份文档, 右上角「···」编辑 / 删除 */}
          <LibraryCard library={current} color={libraryColor(Math.max(0, items.findIndex((x) => x.kb.id === current.kb.id)))} onMore={() => setMenuOpen(true)} />

          {/* 公共库: 来源卡片 (代替下面的上传入口) */}
          {catalog && (
            <View style={{ marginTop: space[3] }}>
              <SourceCard name={current.kb.name} catalog={catalog} />
            </View>
          )}

          {/* 上手阶段: 三步走到哪了 (刚新建完知识库跳过来, 在第 2 步) */}
          <Reveal show={step === 1 && !catalog} style={{ marginTop: space[3] }}>
            <Steps step={1} />
          </Reveal>

          {/* 卡片下面:「文档」小标题, 再往下是文档列表 */}
          {current.documents.length > 0 && <T variant="heading" style={{ marginTop: space[6] }}>{l.docsTitle}</T>}
          <View style={{ gap: space[1.5], marginTop: space[3] }}>
            {/* 自己的知识库: 处理失败的不放进列表, 单独一块提示, 能重试 / 删除 (features/libraries/doc-actions.tsx).
                公共库的文档是平台的: 失败的照常放在列表里 (状态胶囊写着失败), 没有这两个操作, 也不能左滑删除 */}
            {groups.failed.map((d) => (
                  <Item key={d.id}>
                    <FailedCard doc={d} retrying={actions.retrying === d.id} onRetry={() => actions.retry(d)} onRemove={() => actions.askRemove(d)} />
                  </Item>
                ))}
            {groups.rest.map((d, i) => {
                const row = (
                  <DocRow
                    filename={d.filename}
                    title={d.filename}
                    meta={formatBytes(d.size_bytes)}
                    mono
                    // 知识库这边只关心文件传上去、能用了没有 (学得怎么样是学习页的事)
                    right={<StatusPill status={d.status} />}
                    disabled={d.status !== "ready"}
                    // 知识库管资料: 点进去是文档详情 (预览 / 索引文本)
                    onPress={() => router.push({ pathname: "/document/[id]", params: { id: d.id, kb: current.kb.id } })}
                  />
                );
                return (
                  <Item key={d.id} index={i}>
                    {catalog ? row : <SwipeRow label={t.ui.delete} onAction={() => actions.askRemove(d)}>{row}</SwipeRow>}
                  </Item>
                );
              })}
            {!catalog && <Layout style={{ gap: space[2] }}>
              <UploadTile big={current.documents.length === 0} busy={uploading} onPress={upload} />
              {/* 线上没开拍照上传 (后端的功能开关) 就不显示入口, 免得点进去才看到「暂时不可用」 */}
              {photoUpload && (
                <PhotoEntry
                  left={photoCost !== null ? t.stars.perPhotoPage(photoCost) : quotas && !starsOn ? leftToday(quotas.photo_pages, t) : null}
                  onPress={() => router.push({ pathname: "/photos", params: { kb: current.kb.id } })}
                />
              )}
              <WebEntry onPress={() => setWebOpen(true)} />
              {/* 建好了知识库、还没传文件时也给出另一条路 (A1) */}
              {publicLibraries && current.documents.length === 0 && <BrowseCard onPress={() => router.push("/public-libraries")} />}
            </Layout>}
            <Reveal show={!!note}>
              <T variant="small" color={ui.danger}>{note}</T>
            </Reveal>
          </View>
        </Swap>
      )}

      {actions.sheet}
      {current && <WebImportSheet kbId={current.kb.id} open={webOpen} onClose={() => setWebOpen(false)} />}
      {current && (
        <MenuSheet
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          title={current.kb.name}
          items={
            catalog
              ? [
                  { icon: "log-out", label: t.publicLibraries.remove, onPress: () => (setLeaving("keep"), setRemovingKb(true)) },
                  { icon: "trash-2", label: t.publicLibraries.removeAndErase, tone: "remove", onPress: () => (setLeaving("erase"), setRemovingKb(true)) },
                ]
              : [
                  { icon: "edit-3", label: l.editKb, onPress: () => router.push({ pathname: "/edit-library", params: { id: current.kb.id } }) },
                  { icon: "trash-2", label: l.removeKbShort, tone: "remove", onPress: () => setRemovingKb(true) },
                ]
          }
        />
      )}
      {current && (
        <ConfirmSheet
          open={removingKb}
          onClose={() => {
            setRemovingKb(false);
            setLeaving(null);
            setKbError(null);
          }}
          title={catalog ? t.publicLibraries.removeTitle : l.removeKb.title(current.kb.name)}
          body={
            catalog
              ? leaving === "erase"
                ? t.publicLibraries.eraseBody
                : t.publicLibraries.removeBody
              : l.removeKb.body(current.documents.length)
          }
          confirm={catalog && leaving !== "erase" ? t.publicLibraries.removeConfirm : t.ui.delete}
          keep={l.remove.keep}
          busy={kbBusy}
          error={kbError}
          onConfirm={removeKb}
        />
      )}
    </Screen>
  );
}
