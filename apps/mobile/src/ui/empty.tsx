/**
 * 上手引导 (规则见 @askfolio/core/documents 的 onboardingStep):
 *   EmptyState  只在「还没有任何文档」时出现: 淡紫大方块里放网页的插画 + 一句标题 + 一句说明,
 *               下面三步 (新建知识库 → 上传文件 → 提问或练习), 最下面这一步的黑色按钮
 *   Steps       三步进度: 三张贴纸卡 (奶油黄 / 天蓝 / 淡紫, 当前这一步深一档), 卡上是网页的小插画
 *   UploadTile  奶油黄的上传方块 (网页的上传插画): 空知识库里就放它, 不放引导图
 *   PhotoEntry / WebEntry  上传方块下面的两行白卡: 拍照上传, 从网页导入
 * 有了文档以后, 各页面按自己的样子显示, 不再出现引导.
 */

import { MAX_DOCUMENTS_PER_USER, MAX_PAGES_PER_USER } from "@askfolio/core/formats";
import { Feather } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { Art, type ArtName } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, alphas, font, iconSize, pressedOpacity, radius, shadow, space, typo, ui } from "@/theme";
import { listCard, Tile } from "./blocks";
import { Button } from "./button";
import { T } from "./text";
import { onTile } from "@/ui/on-tile";
import { WebPageIcon } from "./web-page-icon";

/**
 * 三步进度: 三张往不同方向微微歪着的贴纸卡.
 * 每一步固定一种颜色 (奶油黄 / 天蓝 / 淡紫), 当前这一步深一档、浮起来一点, 做完的和还没到的都是浅色;
 * 卡上是网页对应的小插画; 做完的角上盖一个开心的 Folio 小章, 还没到的角上是等宽序号 (不用对勾).
 */
const STEP_LOOK = [
  { color: "butter", art: "newFolder", rot: "-3deg" },
  { color: "sky", art: "upload", rot: "2deg" },
  { color: "mint", art: "ask", rot: "-2deg" }, // 第三步用薄荷绿: 上面的大方块已经是淡紫, 不重复 (2026-11-26)
] as const;

export function Steps({ step }: { step: number }) {
  const t = useT().mobile.empty;
  return (
    <View style={{ flexDirection: "row", gap: space[2], paddingTop: space[2], paddingBottom: space[1.5] }}>
      {t.steps.map((label, i) => {
        const look = STEP_LOOK[i];
        const done = i < step;
        const now = i === step;
        // 黄色: 深 = 奶油黄, 浅 = 奶油黄叠 45% (插画黄太艳); 天蓝 / 淡紫: 浅 28%, 深 60%
        const bg = look.color === "butter" ? (now ? ui.cream : alpha(ui.cream, alphas[45])) : alpha(ui.art[look.color], now ? alphas[60] : alphas[30]);
        return (
          <View
            key={label}
            style={{
              flex: 1,
              minHeight: 128,
              borderRadius: radius.lg,
              padding: space[2],
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: bg,
              transform: [{ rotate: look.rot }, { translateY: now ? -6 : 0 }],
              boxShadow: now ? shadow.lifted : undefined,
            }}
          >
            <View style={{ opacity: done || now ? 1 : 0.55 }}>
              <Art name={look.art} width={66} />
            </View>
            <T
              variant="small"
              color={done || now ? ui.ink : alpha(ui.ink, alphas[60])}
              numberOfLines={2}
              style={{ marginTop: space[1.5], ...typo[13], textAlign: "center", fontFamily: now ? font.medium : font.regular }}
            >
              {label}
            </T>
            {/* 角标: 做完了盖一个开心的 Folio 小章, 还没做完写序号 */}
            <View style={{ position: "absolute", top: -8, right: -6 }}>
              {done ? (
                <View style={{ width: 32, height: 32, borderRadius: radius.pill, backgroundColor: ui.card, alignItems: "center", justifyContent: "center", transform: [{ rotate: "12deg" }], boxShadow: shadow.badge }}>
                  <Art name="folio_lilac_wow" width={20} />
                </View>
              ) : (
                <View style={{ minWidth: 24, height: 24, borderRadius: radius.pill, paddingHorizontal: space[1.5], backgroundColor: now ? ui.fill : ui.card, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ ...typo[11], fontFamily: font.mono, color: now ? ui.onFill : ui.graphite }}>{`0${i + 1}`}</Text>
                </View>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function EmptyState({
  art,
  title,
  body,
  action,
  onAction,
  step,
}: {
  art: ArtName;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
  /** 三步里现在在第几步 (0 = 新建知识库, 1 = 上传文件) */
  step: number;
}) {
  return (
    <View style={{ marginTop: space[5], gap: space[3] }}>
      {/* 三个标签页的空状态大方块一样高、内容一样位置 (插画放在固定高的一格里, 底边对齐; 字最多三行): 切标签时不跳 */}
      <Tile color="lilac" padding={22} height={300} style={{ alignItems: "center", justifyContent: "center" }}>
        <View style={{ height: 140, justifyContent: "flex-end", alignItems: "center" }}>
          <Art name={art} width={170} />
        </View>
        <T variant="body" style={{ marginTop: space[3], ...typo[22], letterSpacing: -0.4, textAlign: "center" }}>{title}</T>
        <T variant="small" color={alpha(onTile.ink, alphas[60])} style={{ marginTop: space[1.5], ...typo[15], textAlign: "center", maxWidth: 290 }}>{body}</T>
      </Tile>
      <Steps step={step} />
      {action && onAction ? (
        <View style={{ marginTop: space[1] }}>
          <Button label={action} height={52} leading={<Feather name={step === 0 ? "plus" : "arrow-up"} size={iconSize[16]} color={ui.onFill} />} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

/** 奶油黄的上传方块: big = 空知识库 (插画大一点); 否则小一点, 放在文档列表下面. 插画和字上下排开, 中间留出空 */
export function UploadTile({ onPress, busy, big = false }: { onPress: () => void; busy?: boolean; big?: boolean }) {
  const t = useT();
  return (
    <Tile
      color="butter"
      padding={0}
      onPress={busy ? undefined : onPress}
      accessibilityLabel={t.mobile.library.upload}
      style={{ alignItems: "center", paddingTop: big ? space[5] : space[4], paddingBottom: big ? space[5] : space[4], opacity: busy ? 0.6 : 1 }}
    >
      <View pointerEvents="none">
        <Art name="upload" width={big ? 140 : 96} />
      </View>
      <T variant="body" style={{ marginTop: big ? space[3] : space[2], fontFamily: font.medium }}>{busy ? t.documents.upload.uploading : t.mobile.library.upload}</T>
      {/* 格式, 下一行是每人一共能存多少 (上传前就告诉用户, 数字在 @askfolio/core/formats) */}
      <T variant="small" color={alpha(onTile.ink, alphas[60])} style={{ marginTop: space[1], ...typo[12], textAlign: "center" }}>
        {`${t.documents.upload.formats}\n${t.documents.upload.storageLimit(MAX_DOCUMENTS_PER_USER, MAX_PAGES_PER_USER)}`}
      </T>
    </Tile>
  );
}

/**
 * 拍照上传的入口: 上传方块下面一行白卡 (薄荷绿圆底的相机 + 「拍照上传」+ 一行「课本、讲义、手写笔记」+ 小箭头).
 * 和上传方块放在一起 (知识库标签, 知识库详情), 点了进 app/photos.tsx.
 */
export function PhotoEntry({ onPress, left }: { onPress: () => void; /** 「今天还剩 7 / 10」(取到了才有) */ left?: string | null }) {
  const p = useT().mobile.photos;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p.entry}
      onPress={onPress}
      style={({ pressed }) => ({ ...listCard, flexDirection: "row", alignItems: "center", gap: space[3], padding: space[3], opacity: pressed ? pressedOpacity : 1 })}
    >
      <View style={{ width: 40, height: 40, borderRadius: radius.pill, backgroundColor: alpha(ui.art.mint, alphas[30]), alignItems: "center", justifyContent: "center" }}>
        <Feather name="camera" size={iconSize[20]} color={ui.ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="body" style={{ fontFamily: font.medium }}>{p.entry}</T>
        <T variant="small" style={{ marginTop: space[0.5], ...typo[12] }}>{left ? `${p.entrySub} · ${left}` : p.entrySub}</T>
      </View>
      <Feather name="chevron-right" size={iconSize[20]} color={ui.soft} />
    </Pressable>
  );
}

/**
 * 从网页导入的入口: 拍照上传下面同样的一行白卡 (淡天蓝圆底的「浏览器窗口 + 向下箭头」+「从网页导入」+ 一行说明 + 小箭头).
 * 点了从底部弹出贴网址的抽屉 (features/libraries/web-import-sheet.tsx).
 */
export function WebEntry({ onPress }: { onPress: () => void }) {
  const w = useT().documents.webImport;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={w.entry}
      onPress={onPress}
      style={({ pressed }) => ({ ...listCard, flexDirection: "row", alignItems: "center", gap: space[3], padding: space[3], opacity: pressed ? pressedOpacity : 1 })}
    >
      <View style={{ width: 40, height: 40, borderRadius: radius.pill, backgroundColor: alpha(ui.art.sky, alphas[30]), alignItems: "center", justifyContent: "center" }}>
        <WebPageIcon size={iconSize[20]} color={ui.ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="body" style={{ fontFamily: font.medium }}>{w.entry}</T>
        <T variant="small" style={{ marginTop: space[0.5], ...typo[12] }}>{w.entrySub}</T>
      </View>
      <Feather name="chevron-right" size={iconSize[20]} color={ui.soft} />
    </Pressable>
  );
}
