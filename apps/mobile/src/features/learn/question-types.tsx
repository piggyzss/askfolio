/**
 * 题型设置 (网页是 features/learn/components/home/question-types.tsx, 同一个接口、同一套文案 learn.questionTypes):
 * 学习页紫色大方块右上角一个只有图标的小圆钮 (滑杆) → 从底部升起的抽屉, 四张选项卡片:
 *   自动 (推荐: 按每节的熟悉程度安排) / 每次都用快速检查 / 每次都用自己的话讲 / 每次都用闪卡
 * 选了立刻保存 (每个知识库各一份), 抽屉关上; 从下一轮开始生效 (开一轮时后端按它出题).
 * 开练之前不用选: 这里只给「总想用某一种」的人.
 */

import type { TypePreference } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { saveLearnPreference } from "@/api/client";
import { errorText } from "@/api/error-text";
import type { FolioColor } from "@/art/art";
import { refreshLearn } from "@/features/learn/store";
import { useT } from "@/i18n";
import { alpha, alphas, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { selectable, tint } from "@/ui/blocks";
import { Sheet } from "@/ui/sheet";
import { T } from "@/ui/text";
import { onTile } from "@/ui/on-tile";

// 图标和小方块的颜色; 名字和说明在 locales 的 learn.questionTypes.options (不用粉色: 样式规范 12.5)
const OPTIONS: { value: TypePreference; icon: "star" | "check-square" | "edit-3" | "layers"; color: FolioColor }[] = [
  { value: "auto", icon: "star", color: "lilac" },
  { value: "quick", icon: "check-square", color: "sky" },
  { value: "explain", icon: "edit-3", color: "butter" },
  { value: "cards", icon: "layers", color: "mint" },
];

export function QuestionTypesButton({ kbId, preference }: { kbId: string; preference: TypePreference }) {
  const t = useT();
  const q = t.learn.questionTypes;
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<TypePreference | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(value: TypePreference) {
    if (value === preference) return setOpen(false);
    setSaving(value);
    setError(null);
    try {
      await saveLearnPreference(kbId, value);
      await refreshLearn(kbId);
      setOpen(false);
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setSaving(null);
    }
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={q.title}
        onPress={() => setOpen(true)}
        hitSlop={6}
        style={({ pressed }) => ({ width: 32, height: 32, borderRadius: radius.pill, backgroundColor: alpha(onTile.card, pressed ? alphas[90] : alphas[75]), alignItems: "center", justifyContent: "center" })}
      >
        <Feather name="sliders" size={iconSize[14]} color={onTile.ink} />
      </Pressable>

      <Sheet open={open} onClose={() => setOpen(false)} title={q.title} meta={q.switchHint.replace(/[。.]$/, "")}>
        <View style={{ gap: space[2] }}>
          {OPTIONS.map((o) => {
            const on = o.value === preference;
            const copy = q.options[o.value];
            return (
              <Pressable
                key={o.value}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                disabled={saving !== null}
                onPress={() => choose(o.value)}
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
        {error ? <T variant="small" color={ui.danger} style={{ marginTop: space[3] }}>{error}</T> : null}
      </Sheet>
    </>
  );
}
