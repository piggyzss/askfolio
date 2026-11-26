/**
 * 标签页头部、扫码旁边的「浅色 / 深色」切换 (2026-11-26 作者要求放这里).
 * 现在是浅色就显示月亮 (点了换深色), 深色就显示太阳. 选的记在本机 (theme.ts 的 SCHEME_KEY),
 * 颜色是打开 App 时定下来的, 所以记下后重新加载一次 App (一瞬间, 停在当前页).
 */

import { reloadAppAsync } from "expo";
import * as SecureStore from "expo-secure-store";
import { Appearance, Platform } from "react-native";
import { useT } from "@/i18n";
import { scheme, SCHEME_KEY } from "@/theme";
import { HeaderButton } from "./header-button";

export function ThemeButton() {
  const t = useT().mobile.appearance;
  const next = scheme === "dark" ? "light" : "dark";
  return (
    <HeaderButton
      icon={scheme === "dark" ? "sun" : "moon"}
      label={next === "dark" ? t.toDark : t.toLight}
      onPress={() => {
        if (Platform.OS === "web") globalThis.localStorage?.setItem(SCHEME_KEY, next);
        else {
          SecureStore.setItem(SCHEME_KEY, next);
          Appearance.setColorScheme(next);
        }
        void reloadAppAsync();
      }}
    />
  );
}
