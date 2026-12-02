/**
 * 星星抽屉 (定稿 D; 用完时是 O), docs/ideas/platform/stars.md.
 *
 *   还有星星 (D):
 *     奶油黄头部: 「我的星星」+ 一共能花几颗 (大数字) + 小胶囊 (赠送 14/20 · 奖励 50 · 购买 120; 0 的不显示) + 右上开心的大星星
 *     怎么花 · 送的先用   三行: 彩色小图块 + 名字 / 说明 + 右边几颗
 *     怎么多拿            答满 n 题、练满 n 天 (小圆环进度 + 金色奖励胶囊), 练熟一份资料 (奖章)
 *     「加油包」黑色胶囊
 *
 *   用完了 (O): 淡紫场景里星星睡着了 (月亮、z), 「今天的星星用完了」+「星星在休息，0 点回满 20 颗。」
 *     + 倒计时小胶囊 +「看看加油包」/「明天再来」. 不用难过的表情: 用完是正常的, 明天还有
 *
 * 提问 / 练习时星星不够 (后端报 details.quota.kind = stars), 页面直接打开它 (outOfStars).
 */

import type { components } from "@askfolio/core/api";
import { spendable, type StarBalance, untilRefill } from "@askfolio/core/stars";
import { Feather } from "@expo/vector-icons";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { ScrollView, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { getNextMilestones } from "@/api/client";
import { type FolioColor } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, radius, space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { listCard, Sparkle, Tile, tint } from "@/ui/blocks";
import { onTile } from "@/ui/on-tile";
import { Sheet } from "@/ui/sheet";
import { Medal, StarArt, StarGlyph } from "@/ui/star";
import { T } from "@/ui/text";

type Next = components["schemas"]["LearnMilestoneNext"];

export function StarSheet({ open, onClose, balance, onPacks }: { open: boolean; onClose: () => void; balance: StarBalance | null; onPacks: () => void }) {
  const { height: screenH } = useWindowDimensions();
  if (!balance) return null;
  return (
    <Sheet open={open} onClose={onClose}>
      {spendable(balance) === 0 ? (
        <Resting balance={balance} onPacks={onPacks} onClose={onClose} />
      ) : (
        // 比屏幕还高 (小屏手机): 抽屉里能上下滚, 最下面的「加油包」才点得到
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={{ maxHeight: screenH * 0.75 - 64 }}>
          <Wallet open={open} balance={balance} onPacks={onPacks} />
        </ScrollView>
      )}
    </Sheet>
  );
}

function Wallet({ open, balance, onPacks }: { open: boolean; balance: StarBalance; onPacks: () => void }) {
  const s = useT().stars;
  const [next, setNext] = useState<Next[] | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    getNextMilestones()
      .then((n) => live && setNext(n))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [open]);
  const c = balance.costs;
  const spend: { icon: ComponentProps<typeof Feather>["name"]; color: FolioColor; row: { name: string; note: string }; n: number }[] = [
    { icon: "message-circle", color: "sky", row: s.sheet.spend.ask, n: c.ask },
    { icon: "book-open", color: "lilac", row: s.sheet.spend.learn, n: c.learn },
    { icon: "camera", color: "mint", row: s.sheet.spend.photo, n: c.photo },
  ];
  const steps = (next ?? []).filter((n) => n.target !== null);

  return (
    <View>
      {/* 头部 */}
      <View>
        <Tile color="butter" padding={18}>
          <T variant="small" color={onTile.sub} style={{ ...typo[12] }}>{s.sheet.eyebrow}</T>
          <Text style={{ marginTop: space[1], ...typo[46], fontFamily: font.mono, color: onTile.ink, letterSpacing: -1 }}>{spendable(balance)}</Text>
          <View style={{ marginTop: space[3], flexDirection: "row", gap: space[2] }}>
            <Chip icon={<Feather name="rotate-cw" size={iconSize[12]} color={onTile.graphite} />} text={s.sheet.daily(balance.daily_left, balance.daily_limit)} />
            {balance.rewarded > 0 && <Chip icon={<StarGlyph size={13} />} text={s.sheet.rewarded(balance.rewarded)} />}
            {balance.bought > 0 && <Chip icon={<StarGlyph size={13} />} text={s.sheet.bought(balance.bought)} />}
          </View>
        </Tile>
        <View pointerEvents="none" style={{ position: "absolute", top: 6, right: 8 }}>
          <StarArt size={104} tilt={12} />
        </View>
      </View>

      <T variant="eyebrow" style={{ marginTop: space[5], marginBottom: space[2], marginLeft: space[1] }}>{s.sheet.spendTitle}</T>
      <View style={listCard}>
        {spend.map((r, i) => (
          <Row key={r.icon} first={i === 0} lead={<IconTile name={r.icon} color={r.color} />} title={r.row.name} note={r.row.note}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
              <StarGlyph size={14} />
              <T variant="body" style={{ fontFamily: font.mono, ...typo[15] }}>{r.n}</T>
            </View>
          </Row>
        ))}
      </View>

      <T variant="eyebrow" style={{ marginTop: space[5], marginBottom: space[2], marginLeft: space[1] }}>{s.sheet.earnTitle}</T>
      <View style={listCard}>
        {steps.map((n, i) => (
          <Row
            key={n.kind}
            first={i === 0}
            lead={<Ring value={n.current} target={n.target ?? 1} />}
            title={n.kind === "answers" ? s.sheet.earn.answers(n.target ?? 0) : s.sheet.earn.days(n.target ?? 0)}
            note={s.sheet.earn.toGo((n.target ?? 0) - n.current, n.kind)}
          >
            {n.reward > 0 ? <Reward n={n.reward} /> : null}
          </Row>
        ))}
        <Row first={steps.length === 0} lead={<View style={{ width: 40, alignItems: "center" }}><Medal size={30} /></View>} title={s.sheet.earn.document} note={s.sheet.earn.documentNote}>
          {balance.rewards.document > 0 ? <Reward n={balance.rewards.document} /> : null}
        </Row>
      </View>

      <View style={{ marginTop: space[5] }}>
        <Button label={s.sheet.packs} height={54} onPress={onPacks} />
      </View>
    </View>
  );
}

function Resting({ balance, onPacks, onClose }: { balance: StarBalance; onPacks: () => void; onClose: () => void }) {
  const s = useT().stars;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const left = untilRefill(balance.resets_at, now);
  return (
    <View style={{ alignItems: "center" }}>
      {/* 淡紫的夜: 星星睡着了, 月亮和 z */}
      <View style={{ alignSelf: "stretch", height: 196, borderRadius: radius.xl, backgroundColor: tint("lilac", 0.45), alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <StarArt size={140} mood="sleep" tilt={-6} />
        <View style={{ position: "absolute", top: 34, right: 52 }}>
          <Feather name="moon" size={iconSize[20]} color="#ffffff" />
        </View>
        <Text style={{ position: "absolute", top: 46, right: 124, ...typo[18], fontFamily: font.medium, color: ui.art.lilacDeep }}>z</Text>
        <Text style={{ position: "absolute", top: 72, right: 112, ...typo[13], fontFamily: font.medium, color: ui.art.lilacDeep }}>z</Text>
        <View style={{ position: "absolute", top: 50, left: 64 }}><Sparkle color="lilac" size={12} /></View>
        <View style={{ position: "absolute", bottom: 40, left: 80 }}><Sparkle color="sky" size={10} /></View>
        <View style={{ position: "absolute", bottom: 46, right: 60 }}><Sparkle color="butter" size={14} /></View>
      </View>
      <T variant="title" style={{ marginTop: space[5], textAlign: "center" }}>{s.out.title}</T>
      <T variant="small" style={{ marginTop: space[1.5], textAlign: "center", ...typo[15] }}>{s.out.line(balance.daily_limit)}</T>
      <View style={{ marginTop: space[3], flexDirection: "row", alignItems: "center", gap: space[1.5], paddingHorizontal: space[3], paddingVertical: space[1.5], borderRadius: radius.pill, borderWidth: border.hair, borderColor: ui.line, backgroundColor: ui.card }}>
        <Feather name="clock" size={iconSize[12]} color={ui.graphite} />
        <T variant="small" style={{ fontFamily: font.mono, ...typo[13] }}>{s.out.countdown(left.hours, left.minutes)}</T>
      </View>
      <View style={{ alignSelf: "stretch", marginTop: space[5] }}>
        <Button label={s.out.packs} height={54} onPress={onPacks} />
      </View>
      <View style={{ alignSelf: "stretch", marginTop: space[2] }}>
        <Button label={s.out.tomorrow} variant="plain" onPress={onClose} />
      </View>
    </View>
  );
}

function Chip({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1], paddingHorizontal: space[3], paddingVertical: space[1], borderRadius: radius.pill, backgroundColor: alpha(onTile.card, alphas[75]) }}>
      {icon}
      <T variant="small" color={onTile.ink} style={{ fontFamily: font.mono, ...typo[12] }}>{text}</T>
    </View>
  );
}

function IconTile({ name, color }: { name: ComponentProps<typeof Feather>["name"]; color: FolioColor }) {
  return (
    <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: tint(color, 0.45), alignItems: "center", justifyContent: "center" }}>
      <Feather name={name} size={iconSize[16]} color={onTile.ink} />
    </View>
  );
}

function Row({ first, lead, title, note, children }: { first: boolean; lead: ReactNode; title: string; note?: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3], borderTopWidth: first ? 0 : border.hair, borderColor: ui.line }}>
      {lead}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="body" style={{ fontFamily: font.medium }} numberOfLines={1}>{title}</T>
        {note ? <T variant="small" style={{ marginTop: space[0.5], ...typo[13] }} numberOfLines={1}>{note}</T> : null}
      </View>
      {children}
    </View>
  );
}

/** 里程碑进度的小圆环: 黄色走到哪, 中间写现在的数 */
function Ring({ value, target }: { value: number; target: number }) {
  const size = 40;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const share = Math.min(1, Math.max(0, value / target));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={ui.track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={ui.art.star} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${len * share} ${len}`} />
      </Svg>
      <Text style={{ ...typo[11], fontFamily: font.mono, color: ui.graphite }}>{value}</Text>
    </View>
  );
}

/** 奖励几颗: 金色小胶囊「+20 ★」 */
export function Reward({ n }: { n: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1], paddingHorizontal: space[2], paddingVertical: space[1], borderRadius: radius.pill, backgroundColor: ui.cream }}>
      <Text style={{ ...typo[12], fontFamily: font.mono, color: ui.stateText.star }}>{`+${n}`}</Text>
      <StarGlyph size={13} />
    </View>
  );
}
