/**
 * 题型 (网页是设置页的 features/settings/components/learn-preferences.tsx, 同一个接口、同一套文案 learn.questionTypes):
 *   QuestionTypeCards     四张选项卡片: 自动 (推荐: 按每节的熟悉程度安排) / 每次都用快速检查 / 用自己的话讲 / 闪卡.
 *                         放在「我的」→ Preferences (app/preferences.tsx)
 *   QuestionTypesButton   学习页紫色大方块右上角的小圆钮 (滑杆): 点了去 Preferences 页
 * 题型每个人一份, 所有知识库通用 (后端的学习设置), 从下一轮开始生效.
 */

import type { TypePreference } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, View } from "react-native";
import type { FolioColor } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, alphas, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { selectable, tint } from "@/ui/blocks";
import { T } from "@/ui/text";
import { onTile } from "@/ui/on-tile";

// 图标和小方块的颜色; 名字和说明在 locales 的 learn.questionTypes.options (不用粉色: 样式规范 12.5)
const OPTIONS: { value: TypePreference; icon: "star" | "check-square" | "edit-3" | "layers"; color: FolioColor }[] = [
  { value: "auto", icon: "star", color: "lilac" },
  { value: "quick", icon: "check-square", color: "sky" },
  { value: "explain", icon: "edit-3", color: "butter" },
  { value: "cards", icon: "layers", color: "mint" },
];

export function QuestionTypesButton() {
  const q = useT().learn.questionTypes;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={q.title}
      onPress={() => router.push("/preferences")}
      hitSlop={6}
      style={({ pressed }) => ({ width: 32, height: 32, borderRadius: radius.pill, backgroundColor: alpha(onTile.card, pressed ? alphas[90] : alphas[75]), alignItems: "center", justifyContent: "center" })}
    >
      <Feather name="sliders" size={iconSize[14]} color={onTile.ink} />
    </Pressable>
  );
}

/** saving: 正在存的那一项 (右边转圈, 别的先点不了) */
export function QuestionTypeCards({ value, saving, onPick }: { value: TypePreference; saving: TypePreference | null; onPick: (v: TypePreference) => void }) {
  const q = useT().learn.questionTypes;
  return (
    <View accessibilityRole="radiogroup" style={{ gap: space[2] }}>
      {OPTIONS.map((o) => {
        const on = o.value === value;
        const copy = q.options[o.value];
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            disabled={saving !== null}
            onPress={() => onPick(o.value)}
            style={({ pressed }) => ({ flexDirection: "row", gap: space[3], padding: space[3], borderRadius: radius.lg, ...selectable(on), opacity: pressed ? pressedOpacity : 1 })}
          >
            <View style={{ width: 34, height: 34, borderRadius: radius.sm, backgroundColor: tint(o.color, 0.4), alignItems: "center", justifyContent: "center" }}>
              <Feather name={o.icon} size={iconSize[16]} color={onTile.ink} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="body" style={{ fontFamily: font.medium }}>
                {copy.label}
                {o.value === "auto" ? <T variant="small" color={ui.brand}>{q.recommended}</T> : null}
              </T>
              <T variant="small" style={{ marginTop: space[0.5], ...typo[13] }}>{copy.text}</T>
            </View>
            {saving === o.value ? <ActivityIndicator size="small" color={ui.brand} /> : on ? <Feather name="check" size={iconSize[16]} color={ui.brand} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
