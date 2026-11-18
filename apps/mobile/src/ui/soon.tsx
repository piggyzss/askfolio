/** 还没做的标签页: 背景 + 标题 + 一句「马上就来」(Day 18 接着做) */

import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "@/art/art";
import { useT } from "@/i18n";
import { AppBackground } from "@/ui/backgrounds";
import { T } from "@/ui/text";

export function Soon({ title, children }: { title: string; children?: React.ReactNode }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top + 12, paddingHorizontal: 24 }}>
      <AppBackground />
      <T variant="display">{title}</T>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingBottom: 120 }}>
        <Art name="emptyBox" width={180} />
        <T variant="small">{t.mobile.soon}</T>
        {children}
      </View>
    </View>
  );
}
