/**
 * 文档详情: 从知识库里点一份文档进来 (知识库标签、知识库详情). 内容和网页的文档抽屉同一套:
 *   头部       返回 + 文件小图块 + 文件名; 下面一行等宽小字: 类型 · 大小 · 字数 · 添加于某天 (还没处理好时加一个状态胶囊)
 *   两个标签   预览 / 索引文本 (和网页一样的叫法)
 *     预览       Markdown / Word / 纯文本: 按排版显示 (features/source/document-text.tsx)
 *                PDF: iOS 直接显示在页面里 (WebView, features/documents/pdf-view.tsx, 能翻页、放大);
 *                     安卓 (以及 iOS 显示不了时) 一块「打开 PDF」, 交给系统预览 (features/documents/preview.ts)
 *                拍照上传的: 一页一页的原照片
 *     索引文本   Askfolio 检索和引用的那份文字 (规范文本), 原样显示
 *   从回答 / 讲解的出处点进来 (带 from / to / n): 引用的那几段框成淡紫卡片并滚过去 (features/source/cited-indexed.tsx):
 *     Markdown / Word / 纯文本  默认停在「预览」, 排版好的正文里框出来 (2026-11-27 起; 之前只在索引文本里框)
 *     PDF / 拍照上传            预览是原件, 找不回引用的位置: 默认停在「索引文本」;
 *                               PDF 上方一行「高亮的段落在第 N 页 · 在 PDF 里查看」
 *     「索引文本」标签里两种文档都框出来.
 *     以前单独一页 app/source.tsx, 2026-11-26 合进来
 *   切换旁边   白色小按钮「练习」→ 这份文档的学习页 (app/learn-doc/[id].tsx); 还没处理好、没切出章节时不显示
 * 「看」是这一页的主角, 练习只是顺手的入口; 学习的入口在学习标签的「你的文档」.
 * 参数: id = 文档 id, kb = 所在知识库.
 * 这一页同时用到两个模块: 文件和内容来自知识库模块 / 文档接口; 「能不能练习」问学习模块 (features/learn/store.ts),
 * 两个模块彼此不知道对方, 是这一页把它们放在一起.
 */

import type { Document, DocumentContent } from "@askfolio/core/api";
import { formatCalendarDate, formatDate, urlHost } from "@askfolio/core/format";
import { formatBytes } from "@askfolio/core/format";
import { formatOf } from "@askfolio/core/formats";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Image, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { documentPhotoSource, getDocument, getDocumentContent } from "@/api/client";
import { inlinePdf, PdfView } from "@/features/documents/pdf-view";
import { previewOriginal } from "@/features/documents/preview";
import { useLearnLibrary } from "@/features/learn/store";
import { useLibraryData } from "@/features/libraries/store";
import { toBlocks } from "@askfolio/core/source-blocks";
import { CitedIndexed, citedRange } from "@/features/source/cited-indexed";
import { pageAt } from "@askfolio/core/pdf-pages";
import { DocumentText } from "@/features/source/document-text";
import { useLocale, useT } from "@/i18n";
import { alpha, alphas, border, column, font, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { FileTile } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { StatusPill } from "@/ui/doc-row";
import { motion, Reveal, useReducedMotion } from "@/ui/motion";
import { Segmented } from "@/ui/segmented";
import { TabIcon } from "@/ui/tab-icons";
import { RoundButton } from "@/ui/round-button";
import { T } from "@/ui/text";
import { useLoad } from "@/api/use-load";
import { LoadState } from "@/ui/load-state";

const PHOTOS = "application/vnd.askfolio.photos";
type Tab = "preview" | "indexed";

export default function DocumentDetail() {
  const t = useT();
  const d = t.mobile.document;
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  // from / to / n: 从回答或讲解的出处点进来时带着引用区间, 引用的那几段高亮 (features/source/cited-indexed.tsx)
  const { id, kb, from, to, n } = useLocalSearchParams<{ id: string; kb?: string; from?: string; to?: string; n?: string }>();
  const cite = from != null && to != null;
  // 换了文档 (id 变了) 会先清掉旧的再取, 先后两次请求只认最后一次 (api/use-load.ts)
  const metaLoad = useLoad<Document>(() => getDocument(id), [id]);
  const contentLoad = useLoad<DocumentContent>(() => getDocumentContent(id), [id]);
  const meta = metaLoad.data ?? null;
  const content = contentLoad.data ?? null;
  const [opening, setOpening] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const libraries = useLibraryData();

  const text = content?.text ?? "";
  const markdown = content?.text_format === "markdown";
  const blocks = useMemo(() => toBlocks(text, markdown), [text, markdown]);
  // 这份文档的学习数据 (切好的章节): 有了才给「练习这份文档」
  // 从出处点进来没带知识库: 按文档 id 找它在哪个知识库
  const library = libraries.items?.find((x) => (kb ? x.kb.id === kb : x.documents.some((doc) => doc.id === id)));
  const ready = library?.documents.filter((d) => d.status === "ready").length ?? 0;
  const learnDoc = useLearnLibrary(library?.kb, ready).library?.documents.find((d) => d.id === id);
  const canPractice = meta?.status === "ready" && !!learnDoc && learnDoc.sections.length > 0;
  const type = meta?.content_type ?? content?.content_type ?? "";
  const isPdf = type === "application/pdf";
  const isPhotos = type === PHOTOS;
  const pageCount = content?.pages?.length ?? 0;
  // 默认停在哪个标签: 带着引用进来、预览又是原件 (PDF / 拍照) 时停在「索引文本」, 其他都停在「预览」; 点过切换就按点的来
  const autoTab: Tab = cite && (isPdf || isPhotos) ? "indexed" : "preview";
  const [chosen, setChosen] = useState<Tab | null>(null);
  const tab = chosen ?? autoTab;

  // 切换: 第一次切到「索引文本」时才把它排出来; fade 0 = 预览, 1 = 索引文本
  const [seen, setSeen] = useState({ indexed: cite });
  const fade = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    if (chosen === null) fade.setValue(autoTab === "indexed" ? 1 : 0);
  }, [autoTab, chosen, fade]);
  function show(next: Tab) {
    if (next === tab) return;
    if (next === "indexed") setSeen({ indexed: true });
    setChosen(next);
    const to = next === "indexed" ? 1 : 0;
    if (reduced) fade.setValue(to);
    else Animated.timing(fade, { toValue: to, duration: motion.base, easing: motion.ease, useNativeDriver: true }).start();
  }
  // 引用区间 (合法才有); PDF 的话算出在第几页 (content.pages 是每页在规范文本里的起点, 按码点算)
  const range = cite && content ? citedRange(text, Number(from), Number(to)) : null;
  const citedPage = range && isPdf && content?.pages?.length ? pageAt(content.pages, Number(from)) : null;
  const [pdfPage, setPdfPage] = useState<number | null>(null);
  const pad = { ...column, paddingHorizontal: space[6], paddingTop: space[5], paddingBottom: insets.bottom + space[10] };
  const truncated = content?.truncated ? <T variant="small" style={{ marginTop: space[4] }}>{t.documents.detail.truncated(text.length, content.total_chars)}</T> : null;

  // 安卓 (和 iOS 显示不了时): 一块「打开 PDF」交给系统预览
  const pdfButton = (
    <>
      <View style={{ alignItems: "center", paddingVertical: space[6], gap: space[3], borderRadius: radius.lg, backgroundColor: ui.paper }}>
        <FileTile type="application/pdf" size={56} />
        <T variant="small" style={{ textAlign: "center", paddingHorizontal: space[5] }}>{d.originalHint}</T>
        <Button label={d.openOriginal} height={44} busy={opening} onPress={openPdf} />
      </View>
      <Reveal show={openFailed}>
        <T variant="small" color={ui.danger} style={{ marginTop: space[3], textAlign: "center" }}>{d.openFailed}</T>
      </Reveal>
    </>
  );

  async function openPdf() {
    setOpening(true);
    setOpenFailed(false);
    const ok = await previewOriginal(id, meta?.filename ?? "document.pdf", "application/pdf");
    setOpening(false);
    setOpenFailed(!ok);
  }

  const metaLine = meta
    ? [isPhotos ? d.photoCount(pageCount) : formatOf(type).ext, formatBytes(meta.size_bytes), meta.stats ? t.documents.chars(meta.stats.chars) : null, t.documents.added(formatDate(meta.created_at, locale))]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <View style={{ flex: 1, backgroundColor: ui.card }}>
      <View style={{ paddingTop: insets.top + space[2], paddingHorizontal: space[4], paddingBottom: space[3], borderBottomWidth: border.hair, borderColor: ui.line }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
          <RoundButton icon="chevron-left" label={t.ui.back} />
          <FileTile name={meta?.filename ?? ""} type={isPhotos ? undefined : type || undefined} size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium }}>{meta?.filename ?? ""}</T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], marginTop: space[0.5] }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.mono, ...typo[11], color: ui.graphite }}>{metaLine}</Text>
              {meta && meta.status !== "ready" && <StatusPill status={meta.status} />}
            </View>
            {/* 从网页导入的: 出处一行「来自 docs.example.org · 抓取于某天 · 许可证」, 点网站名在浏览器里打开原网页 */}
            {meta?.source && (
              <Text numberOfLines={1} style={{ marginTop: space[0.5], ...typo[11], fontFamily: font.regular, color: ui.graphite }}>
                {`${t.documents.webImport.from} `}
                <Text
                  accessibilityRole="link"
                  accessibilityLabel={t.documents.webImport.openSource(urlHost(meta.source.url))}
                  onPress={() => meta.source && WebBrowser.openBrowserAsync(meta.source.url)}
                  style={{ color: ui.ink, fontFamily: font.medium, textDecorationLine: "underline" }}
                >
                  {urlHost(meta.source.url)}
                </Text>
                {` · ${t.documents.webImport.retrieved(formatCalendarDate(meta.source.fetched_at, locale))}`}
                {meta.source.license ? ` · ${meta.source.license}` : ""}
              </Text>
            )}
          </View>
        </View>
        {/* 预览 / 索引文本: 一条小的浅灰底分段按钮 (和 iOS 的分段控件一样), 右边「练习」小按钮 */}
        <View style={{ ...column, flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space[3] }}>
        <Segmented
          options={[{ key: "preview", label: t.documents.viewer.preview }, { key: "indexed", label: t.documents.viewer.indexed }]}
          value={tab}
          onChange={show}
        />
        <Reveal show={canPractice}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={d.practiceLabel}
            onPress={() => library && router.push({ pathname: "/learn-doc/[id]", params: { id, kb: library.kb.id } })}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[1], height: 32, paddingHorizontal: space[3], borderRadius: radius.pill, borderWidth: border.hair, borderColor: ui.lineStrong, backgroundColor: ui.card, opacity: pressed ? pressedOpacity : 1 })}
          >
            <TabIcon name="learn" size={17} color={ui.ink} fill={ui.card} />
            <Text style={{ ...typo[13], fontFamily: font.medium, color: ui.ink }}>{d.practice}</Text>
          </Pressable>
        </Reveal>
        </View>
      </View>

      {!content && (
        <LoadState
          failed={contentLoad.failed}
          onRetry={() => {
            void contentLoad.reload();
            if (!meta) void metaLoad.reload();
          }}
        />
      )}

      {content && (
        <View style={{ flex: 1 }}>
        {/* 两个标签各自一个滚动区, 看过一次就留着 (切回来不用重新排一遍长文档, 也记得滚到哪了); 切换时交叉淡入淡出 */}
        {seen.indexed && range ? (
          // 从出处点进来: 索引文本原样显示, 引用的那几段框成淡紫卡片并滚过去; PDF 上方一行「高亮的段落在第 N 页 · 在 PDF 里查看」
          <Animated.View pointerEvents={tab === "indexed" ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: fade }}>
            <CitedIndexed
              text={text}
              markdown={markdown}
              range={range}
              n={n}
              bottomInset={insets.bottom}
              footer={truncated}
              header={
                <>
                  <T variant="small" style={{ marginBottom: space[3] }}>{t.documents.viewer.indexedHint}</T>
                  {citedPage ? (
                    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space[2], marginBottom: space[3] }}>
                      <T variant="small">{t.documents.viewer.pdfCitedPage(citedPage)}</T>
                      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { setPdfPage(citedPage); show("preview"); }}>
                        <T variant="small" color={ui.brand} style={{ fontFamily: font.medium }}>{t.documents.viewer.pdfViewPage}</T>
                      </Pressable>
                    </View>
                  ) : null}
                </>
              }
            />
          </Animated.View>
        ) : seen.indexed ? (
          <Animated.ScrollView pointerEvents={tab === "indexed" ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: fade }} contentContainerStyle={pad}>
            <T variant="small" style={{ marginBottom: space[4] }}>{t.documents.viewer.indexedHint}</T>
            <Text selectable style={{ fontFamily: font.mono, ...typo.code, color: alpha(ui.ink, alphas[90]) }}>{text}</Text>
            {truncated}
          </Animated.ScrollView>
        ) : null}
        {range && !isPdf && !isPhotos ? (
          // 从出处点进来的 Markdown / Word / 纯文本: 预览按排版显示, 引用的那几段框成淡紫卡片并滚过去
          <Animated.View pointerEvents={tab === "preview" ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: Animated.subtract(1, fade) }}>
            <CitedIndexed text={text} markdown={markdown} formatted range={range} n={n} bottomInset={insets.bottom} footer={truncated} />
          </Animated.View>
        ) : isPdf && inlinePdf ? (
          // iOS: PDF 直接显示在页面里 (自己能滚动、放大), 不套滚动区
          <Animated.View pointerEvents={tab === "preview" ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: Animated.subtract(1, fade) }}>
            <PdfView docId={id} page={pdfPage} fallback={<View style={pad}>{pdfButton}</View>} />
          </Animated.View>
        ) : (
        <Animated.ScrollView pointerEvents={tab === "preview" ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: Animated.subtract(1, fade) }} contentContainerStyle={pad}>
            {isPdf ? (
              pdfButton
            ) : isPhotos ? (
              <>
                <T variant="small" style={{ marginBottom: space[3] }}>{d.photosHint}</T>
                <View style={{ gap: space[3] }}>
                  {Array.from({ length: pageCount }, (_, i) => (
                    <View key={i}>
                      <T variant="eyebrow" style={{ marginBottom: space[1.5] }}>{t.mobile.photos.page(i + 1)}</T>
                      <Image source={documentPhotoSource(id, i + 1)} resizeMode="contain" style={{ width: "100%", aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: ui.paper }} />
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <DocumentText text={text} blocks={blocks} markdown={markdown} />
            )}
            {truncated}
        </Animated.ScrollView>
        )}
        </View>
      )}

    </View>
  );
}
