/**
 * 页面数据还没到时占的位置: 在取 → 转圈; 没取到 → 一句话 + 「再试一次」.
 * 配合 api/use-load.ts (或共用 store 的 error) 用; 有数据时页面照常画, 不用它.
 */

import { ActivityIndicator, type StyleProp, View, type ViewStyle } from "react-native";
import { useT } from "@/i18n";
import { space, typo, ui } from "@/theme";
import { Button } from "./button";
import { T } from "./text";

export function LoadState({ failed, onRetry, style }: { failed: boolean; onRetry: () => void; style?: StyleProp<ViewStyle> }) {
  const t = useT();
  if (!failed) return <ActivityIndicator style={[{ marginTop: space[10] }, style]} color={ui.brand} />;
  return (
    <View style={[{ marginTop: space[10], alignItems: "center", gap: space[4] }, style]}>
      <T variant="small" style={{ ...typo[15], textAlign: "center" }}>{t.ui.loadFailed}</T>
      <Button variant="outline" label={t.ui.tryAgain} height={44} onPress={onRetry} />
    </View>
  );
}
