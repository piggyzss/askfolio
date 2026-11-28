/**
 * 偏好页最上面「关于你」的一张卡: 左边一张小贴纸卡 (身份的颜色, 盖着 Folio 小章, 不写字), 右边「学生 · 大学」+「主要用来：…」, 右箭头.
 * 点了去 app/about-you.tsx?edit=1 改. 还没选过: 浅灰的空贴纸 +「还没选」+ 一句说明.
 */

import type { LearnerProfile } from "@askfolio/core/api";
import { ROLES } from "@askfolio/core/learner-profile";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Art } from "@/art/art";
import { useT } from "@/i18n";
import { font, iconSize, pressedOpacity, radius, shadow, space, typo, ui } from "@/theme";
import { listCard, tint } from "@/ui/blocks";
import { T } from "@/ui/text";

export function AboutYouCard({ profile }: { profile: LearnerProfile }) {
  const t = useT().learnerProfile;
  const role = ROLES.find((r) => r.key === profile.role) ?? null;
  const title = role
    ? [t.roles[role.key], profile.detail && profile.detail !== "other" ? t.details[profile.detail] : null].filter(Boolean).join(" · ")
    : t.notSet;
  const uses = profile.uses ?? [];
  const sub = uses.length ? t.usesSummary(uses.map((u) => t.purposes[u]).join(t.listSeparator)) : role ? null : t.notSetHint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.section}: ${title}. ${t.edit}`}
      onPress={() => router.push({ pathname: "/about-you", params: { edit: "1" } })}
      style={({ pressed }) => ({ ...listCard, padding: space[4], flexDirection: "row", alignItems: "center", gap: space[4], opacity: pressed ? pressedOpacity : 1 })}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.md,
          padding: space[2],
          justifyContent: "flex-end",
          backgroundColor: role ? tint(role.color, 0.6) : ui.track,
          boxShadow: role ? shadow.lifted : undefined,
          transform: [{ rotate: "-3deg" }],
        }}
      >
        {/* 贴纸上不写字: 旁边的标题已经写着身份 (英文写不下, 会被截断) */}
        {role ? (
          <>
            <View style={{ position: "absolute", top: -space[2], right: -space[2], width: 24, height: 24, borderRadius: radius.pill, backgroundColor: ui.card, boxShadow: shadow.badge, alignItems: "center", justifyContent: "center" }}>
              <Art name="folio_lilac_happy" width={13} />
            </View>
          </>
        ) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="body" style={{ ...typo[16], fontFamily: font.medium }}>{title}</T>
        {sub ? <T variant="small" style={{ marginTop: space[1], ...typo[13] }}>{sub}</T> : null}
      </View>
      <Feather name="chevron-right" size={iconSize[16]} color={ui.off} />
    </Pressable>
  );
}
