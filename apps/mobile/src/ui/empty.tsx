/**
 * 上手引导 (规则见 src/features/onboarding.ts):
 *   EmptyState  只在「还没有任何文档」时出现: 淡紫大方块里放网页的插画 + 一句标题 + 一句说明,
 *               下面三步 (新建知识库 → 上传文件 → 提问或练习), 最下面这一步的黑色按钮
 *   Steps       三步进度: 三张贴纸卡 (奶油黄 / 天蓝 / 淡紫, 当前这一步深一档), 卡上是网页的小插画
 *   UploadTile  奶油黄的上传方块 (网页的上传插画): 空知识库里就放它, 不放引导图
 * 有了文档以后, 各页面按自己的样子显示, 不再出现引导.
 */

import { Feather } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { Art, type ArtName } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, font, radius, shadow, ui } from "@/theme";
import { Tile } from "./blocks";
import { Button } from "./button";
import { T } from "./text";
import { onTile } from "@/ui/on-tile";

/**
 * 三步进度: 三张往不同方向微微歪着的贴纸卡.
 * 每一步固定一种颜色 (奶油黄 / 天蓝 / 淡紫), 当前这一步深一档、浮起来一点, 做完的和还没到的都是浅色;
 * 卡上是网页对应的小插画; 做完的角上盖一个开心的 Folio 小章, 还没到的角上是等宽序号 (不用对勾).
 */
const STEP_LOOK = [
  { color: "butter", art: "newFolder", rot: "-3deg" },
  { color: "sky", art: "upload", rot: "2deg" },
  { color: "lilac", art: "ask", rot: "-2deg" },
] as const;

export function Steps({ step }: { step: number }) {
  const t = useT().mobile.empty;
  return (
    <View style={{ flexDirection: "row", gap: 10, paddingTop: 8, paddingBottom: 6 }}>
      {t.steps.map((label, i) => {
        const look = STEP_LOOK[i];
        const done = i < step;
        const now = i === step;
        // 黄色: 深 = 奶油黄, 浅 = 奶油黄叠 45% (插画黄太艳); 天蓝 / 淡紫: 浅 28%, 深 60%
        const bg = look.color === "butter" ? (now ? ui.cream : alpha(ui.cream, 0.45)) : alpha(ui.art[look.color], now ? 0.6 : 0.28);
        return (
          <View
            key={label}
            style={{
              flex: 1,
              minHeight: 128,
              borderRadius: radius.lg,
              padding: 10,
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
              color={done || now ? ui.ink : alpha(ui.ink, 0.55)}
              numberOfLines={2}
              style={{ marginTop: 6, fontSize: 12.5, lineHeight: 16, textAlign: "center", fontFamily: now ? font.medium : font.regular }}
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
                <View style={{ minWidth: 24, height: 24, borderRadius: radius.pill, paddingHorizontal: 6, backgroundColor: now ? ui.fill : ui.card, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontSize: 11, fontFamily: font.mono, color: now ? ui.onFill : ui.graphite }}>{`0${i + 1}`}</Text>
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
    <View style={{ marginTop: 22, gap: 12 }}>
      <Tile color="lilac" padding={22} style={{ alignItems: "center" }}>
        <Art name={art} width={170} />
        <T variant="body" style={{ marginTop: 14, fontSize: 21, lineHeight: 27, letterSpacing: -0.4, textAlign: "center" }}>{title}</T>
        <T variant="small" color={alpha(onTile.ink, 0.6)} style={{ marginTop: 6, fontSize: 14, lineHeight: 20, textAlign: "center", maxWidth: 290 }}>{body}</T>
      </Tile>
      <Steps step={step} />
      {action && onAction ? (
        <View style={{ marginTop: 4 }}>
          <Button label={action} height={52} leading={<Feather name={step === 0 ? "plus" : "arrow-up"} size={17} color={ui.onFill} />} onPress={onAction} />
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
      style={{ alignItems: "center", paddingTop: big ? 22 : 16, paddingBottom: big ? 22 : 18, opacity: busy ? 0.6 : 1 }}
    >
      <View pointerEvents="none">
        <Art name="upload" width={big ? 140 : 96} />
      </View>
      <T variant="body" style={{ marginTop: big ? 14 : 10, fontFamily: font.medium }}>{busy ? t.documents.upload.uploading : t.mobile.library.upload}</T>
      <T variant="small" color={alpha(onTile.ink, 0.6)} style={{ marginTop: 4, fontSize: 12 }}>{t.documents.upload.formats}</T>
    </Tile>
  );
}
