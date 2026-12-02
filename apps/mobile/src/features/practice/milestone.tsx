/**
 * 里程碑达成的整屏庆祝 (docs/ideas/learn/milestone-share.md 的定稿): 一轮练完、看收获之前; 全对时排在全对彩蛋后面.
 *
 *   底色: 数量类 (答满 n 题 / 练满 n 天) 品牌紫, 掌握类 (一份资料全部练熟) 淡紫; 后面一圈放射光
 *   上面: 标题 + 一句话
 *   中间: 分享卡本身 (后端给的 share_url, 网页画的 PNG) 放大、微微歪着 —— 用户第一眼看到的就是要晒的那张
 *   下面: 白色「分享这张卡」+ 一行说明 +「继续」
 *
 * 分享: 先把 PNG 下载到本机, 再交给系统的分享面板 (面板里就有存储图像、X、Instagram).
 * 定稿里是四个圆钮 (存到相册 / X / Instagram / 更多), 要原生模块、得打新包, 1.0.1 再换 (见 milestone-share.md).
 * 安卓的系统分享只能发文字: 发卡片的链接.
 * 「+20 颗星星」的胶囊: 开着星星 (后端给了 reward > 0) 才显示, 在标题上面. 只在 App 里, 分享卡上不印 (星星是额度, 不是成绩).
 */

import type { LearnMilestone } from "@askfolio/core/api";
import { Directory, File, Paths } from "expo-file-system";
import { useRef, useState } from "react";
import { Animated, Image, Modal, Platform, Share, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Polygon } from "react-native-svg";
import { useT } from "@/i18n";
import { font, radius, space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { Appear, usePresence } from "@/ui/motion";
import { OnTile, onTile } from "@/ui/on-tile";
import { StarGlyph } from "@/ui/star";
import { T } from "@/ui/text";

const RAYS = 16;

function Rays({ width, height, cy, color, opacity }: { width: number; height: number; cy: number; color: string; opacity: number }) {
  const R = Math.max(width, height) * 1.2;
  const cx = width / 2;
  return (
    <Svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }} pointerEvents="none">
      {Array.from({ length: RAYS }, (_, i) => {
        const a1 = (i / RAYS) * Math.PI * 2;
        const a2 = a1 + Math.PI / RAYS;
        const pts = `${cx},${cy} ${cx + Math.cos(a1) * R},${cy + Math.sin(a1) * R} ${cx + Math.cos(a2) * R},${cy + Math.sin(a2) * R}`;
        return <Polygon key={i} points={pts} fill={color} opacity={opacity} />;
      })}
    </Svg>
  );
}

async function shareCard(url: string): Promise<boolean> {
  try {
    if (Platform.OS !== "ios") {
      await Share.share({ message: url });
      return true;
    }
    const dir = new Directory(Paths.cache, "milestones");
    if (!dir.exists) dir.create({ intermediates: true });
    const file = await File.downloadFileAsync(url, new File(dir, "askfolio-milestone.png"), { idempotent: true });
    await Share.share({ url: file.uri });
    return true;
  } catch {
    return false;
  }
}

export function MilestoneCelebration({ milestone, onDone }: { milestone: LearnMilestone | null; onDone: () => void }) {
  const t = useT().learn.milestone;
  const starsT = useT().stars;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { mounted, progress } = usePresence(milestone !== null);
  // 关的时候 milestone 已经是 null, 淡出这一小会儿还要画着刚才那一个
  const shown = useRef<LearnMilestone | null>(null);
  if (milestone) shown.current = milestone;
  const m = milestone ?? shown.current;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!mounted || !m) return null;
  const mastery = m.kind === "document";
  const light = !mastery; // 品牌紫底上用白字
  const ink = light ? "#ffffff" : onTile.ink;
  const sub = light ? "rgba(255,255,255,0.75)" : onTile.sub;
  const title = m.kind === "answers" ? t.title.answers(m.count) : m.kind === "days" ? t.title.days(m.count) : t.title.document(m.document_title ?? null);
  const line = m.kind === "answers" ? t.line.answers(m.stats.sections_mastered) : m.kind === "days" ? t.line.days : t.line.document(m.count);
  const cardW = Math.min(width * 0.68, 300);
  const cardTop = insets.top + height * 0.2;

  const share = async () => {
    if (!m.share_url) return;
    setBusy(true);
    setFailed(false);
    setFailed(!(await shareCard(m.share_url)));
    setBusy(false);
  };

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onDone}>
      <OnTile>
        <Animated.View style={{ flex: 1, backgroundColor: mastery ? ui.art.lilac : ui.brand, opacity: progress }}>
          <Rays width={width} height={height} cy={cardTop + (cardW * 5) / 8} color="#ffffff" opacity={mastery ? 0.4 : 0.07} />

          <Appear delay={120} style={{ position: "absolute", top: insets.top + (m.reward > 0 ? space[4] : space[10]), left: space[6], right: space[6], alignItems: "center" }}>
            {m.reward > 0 && (
              <View style={{ marginBottom: space[3], flexDirection: "row", alignItems: "center", gap: space[1.5], paddingHorizontal: space[3], paddingVertical: space[1.5], borderRadius: radius.pill, backgroundColor: "#ffffff" }}>
                <StarGlyph size={16} />
                <T variant="small" color={onTile.ink} style={{ ...typo[13], fontFamily: font.medium }}>{starsT.reward(m.reward)}</T>
              </View>
            )}
            <T variant="display" color={ink} style={{ textAlign: "center" }}>{title}</T>
            <T variant="body" color={sub} style={{ marginTop: space[1], textAlign: "center" }}>{line}</T>
          </Appear>

          <Appear delay={260} style={{ position: "absolute", top: cardTop, left: (width - cardW) / 2 }}>
            <View
              style={{
                width: cardW,
                height: (cardW * 5) / 4,
                borderRadius: radius.xl,
                transform: [{ rotate: "-3deg" }],
                shadowColor: "#140f32",
                shadowOpacity: 0.35,
                shadowRadius: 30,
                shadowOffset: { width: 0, height: 18 },
                elevation: 12,
              }}
            >
              {m.share_url ? (
                <Image source={{ uri: m.share_url }} accessibilityLabel={t.alt} style={{ width: cardW, height: (cardW * 5) / 4, borderRadius: radius.xl }} />
              ) : null}
            </View>
          </Appear>

          <Appear delay={420} style={{ position: "absolute", left: space[6], right: space[6], bottom: insets.bottom + space[5], alignItems: "center" }}>
            {m.share_url ? (
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t.share} variant={light ? "light" : "primary"} height={54} busy={busy} onPress={share} />
                </View>
                <T variant="small" color={failed ? (light ? "#ffffff" : ui.danger) : sub} style={{ marginTop: space[2], ...typo[12] }}>
                  {failed ? t.shareFailed : t.shareHint}
                </T>
              </>
            ) : null}
            <View style={{ alignSelf: "stretch", marginTop: space[3] }}>
              <Button label={t.continue} variant="plain" color={sub} onPress={onDone} />
            </View>
          </Appear>
        </Animated.View>
      </OnTile>
    </Modal>
  );
}
