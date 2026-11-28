/**
 * 「关于你」的三种零件 (样子是作者在设计稿里挑的: 身份 R3 贴纸卡, 用途 P1 胶囊):
 *   RoleCards      三张微微歪着的贴纸卡 (天蓝 / 奶油黄 / 薄荷绿, 和上手引导的三步贴纸同一种);
 *                  选中的颜色深一档、浮起来, 右上角盖一个 Folio 小章; 没选中的左上角写 01 / 02 / 03
 *   DetailPills    选了身份后展开的细分 (哪个阶段 / 做什么的 / 对什么感兴趣): 小胶囊, 选中用 selectable
 *   PurposeChips   用途胶囊: 没选中白底细边 + 彩色图标方块; 选中整颗变成这一项自己的颜色, 图标方块变白, 轻轻浮起.
 *                  注册页里多选, 知识库表单里单选 (multiple)
 * 用在 app/about-you.tsx (先认识一下你 / 修改) 和 features/libraries/library-form.tsx (用来做什么).
 */

import { DETAILS, type LearnerDetail, type LearnerRole, PURPOSES, type Purpose, ROLES } from "@askfolio/core/learner-profile";
import { Feather } from "@expo/vector-icons";
import { Pressable, View } from "react-native";
import { Art } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, pressedOpacity, radius, shadow, space, typo, ui } from "@/theme";
import { selectable, tint } from "@/ui/blocks";
import { OnTile, onTile } from "@/ui/on-tile";
import { T } from "@/ui/text";

const TILT = ["-3deg", "2deg", "-1.5deg"] as const;

const ICONS: Record<Purpose, "award" | "message-circle" | "book-open" | "search"> = {
  exam: "award",
  interview: "message-circle",
  learn: "book-open",
  work: "search",
};

export function RoleCards({ value, onPick }: { value: LearnerRole | null; onPick: (role: LearnerRole) => void }) {
  const t = useT().learnerProfile;
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: space[2], paddingHorizontal: space[1] }}>
      {ROLES.map((r, i) => {
        const on = r.key === value;
        return (
          <Pressable
            key={r.key}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.roles[r.key]}
            onPress={() => onPick(r.key)}
            style={({ pressed }) => ({
              flex: 1,
              height: 104,
              borderRadius: radius.lg,
              padding: space[3],
              justifyContent: "flex-end",
              backgroundColor: tint(r.color, on ? 0.6 : 0.3),
              boxShadow: on ? shadow.lifted : shadow.hairline,
              transform: [{ rotate: TILT[i] }, { translateY: on ? -space[1.5] : 0 }],
              opacity: pressed ? pressedOpacity : 1,
            })}
          >
            <OnTile>
              <T variant="body" style={{ ...typo[15], fontFamily: font.medium }}>{t.roles[r.key]}</T>
            </OnTile>
            {on ? (
              <View style={{ position: "absolute", top: -space[2], right: -space[2], width: 36, height: 36, borderRadius: radius.pill, backgroundColor: ui.card, boxShadow: shadow.badge, alignItems: "center", justifyContent: "center" }}>
                <Art name="folio_lilac_happy" width={20} />
              </View>
            ) : (
              <T variant="small" color={alpha(onTile.ink, alphas[45])} style={{ position: "absolute", top: space[3], left: space[3], fontFamily: font.mono, ...typo[12] }}>{`0${i + 1}`}</T>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export function DetailPills({ role, value, onPick }: { role: LearnerRole; value: LearnerDetail | null; onPick: (detail: LearnerDetail | null) => void }) {
  const t = useT().learnerProfile;
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
      {DETAILS[role].map((d) => {
        const on = d === value;
        return (
          <Pressable
            key={d}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onPick(on ? null : d)}
            style={({ pressed }) => ({ height: 34, paddingHorizontal: space[3], borderRadius: radius.pill, justifyContent: "center", ...selectable(on), opacity: pressed ? pressedOpacity : 1 })}
          >
            <T variant="body" color={on ? ui.brand : ui.ink} style={{ ...typo[13], fontFamily: on ? font.medium : font.regular }}>{t.details[d]}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** value: 选中的几项 (单选时最多一项); onToggle 由调用方决定是多选还是单选 */
export function PurposeChips({ value, onToggle, multiple }: { value: readonly Purpose[]; onToggle: (purpose: Purpose) => void; multiple: boolean }) {
  const t = useT().learnerProfile;
  return (
    <View accessibilityRole={multiple ? undefined : "radiogroup"} style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
      {PURPOSES.map((p) => {
        const on = value.includes(p.key);
        return (
          <Pressable
            key={p.key}
            accessibilityRole={multiple ? "checkbox" : "radio"}
            accessibilityState={multiple ? { checked: on } : { selected: on }}
            onPress={() => onToggle(p.key)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: space[2],
              height: 42,
              paddingLeft: space[1.5],
              paddingRight: space[3],
              borderRadius: radius.pill,
              borderWidth: border.hair,
              borderColor: on ? "transparent" : ui.line,
              backgroundColor: on ? tint(p.color, 0.55) : ui.card,
              boxShadow: on ? shadow.button : undefined,
              opacity: pressed ? pressedOpacity : 1,
            })}
          >
            <View style={{ width: 28, height: 28, borderRadius: radius.sm, backgroundColor: on ? alpha("#ffffff", alphas[90]) : tint(p.color, 0.45), alignItems: "center", justifyContent: "center" }}>
              <Feather name={ICONS[p.key]} size={iconSize[14]} color={onTile.ink} />
            </View>
            {/* 选中时整颗是粉彩 (两种模式一样亮), 字用浅色模式的墨色; 没选中跟着页面 */}
            <T variant="body" color={on ? onTile.ink : ui.ink} style={{ ...typo[15], fontFamily: on ? font.medium : font.regular }}>{t.purposes[p.key]}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
