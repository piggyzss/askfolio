/**
 * 一个对象的几项操作 (比如一个知识库的「编辑」「删除」): 从底部升起我们自己的抽屉 (ui/sheet.tsx), 里面一张白卡, 每项一行.
 * 点了一项: 先收起抽屉, 等它完全滑下去 (onClosed) 再执行 — 要接着弹另一个抽屉或者跳页时, 不会两个叠在一起.
 * tone="remove": 删除这类要小心的操作, 图标和字用灰调砖红 (ui.remove), 和左滑删除同一个颜色.
 */

import { Feather } from "@expo/vector-icons";
import { useRef } from "react";
import { Pressable, Text, View } from "react-native";
import { font, iconSize, space, typo, ui } from "@/theme";
import { listCard } from "./blocks";
import { Sheet } from "./sheet";
import { Divider } from "./divider";

export type MenuItem = { icon: React.ComponentProps<typeof Feather>["name"]; label: string; tone?: "remove"; onPress: () => void };

export function MenuSheet({ open, onClose, title, items }: { open: boolean; onClose: () => void; title?: string; items: MenuItem[] }) {
  const pending = useRef<(() => void) | null>(null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      onClosed={() => {
        const run = pending.current;
        pending.current = null;
        run?.();
      }}
    >
      <View style={{ ...listCard, overflow: "hidden" }}>
        {items.map((it, i) => {
          const color = it.tone === "remove" ? ui.remove : ui.ink;
          return (
            <Pressable
              key={it.label}
              accessibilityRole="button"
              onPress={() => {
                pending.current = it.onPress;
                onClose();
              }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[3], height: 52, paddingHorizontal: space[4], backgroundColor: pressed ? ui.brandWash : "transparent" })}
            >
              {i > 0 && <Divider inset={space[4]} />}
              <Feather name={it.icon} size={iconSize[16]} color={color} />
              <Text style={{ ...typo[15], fontFamily: font.medium, color }}>{it.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}
