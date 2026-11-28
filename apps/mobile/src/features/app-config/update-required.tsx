/**
 * 「请更新」整屏: 后端设的最低版本 (GET /app/config 的 min_app_version) 比这个 App 新时, 盖住所有页面.
 * 接口改得旧版用不了时才会出现 (平时接口只加不删, 旧版照常用). 只有一个按钮: 去 App Store.
 */

import { Linking, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "@/art/art";
import { APP_VERSION, STORE_URL } from "@/config";
import { useT } from "@/i18n";
import { column, space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { T } from "@/ui/text";

export function UpdateRequired() {
  const u = useT().mobile.update;
  const insets = useSafeAreaInsets();
  const store = STORE_URL;
  return (
    <View style={{ flex: 1, backgroundColor: ui.paper, justifyContent: "center", paddingTop: insets.top, paddingBottom: insets.bottom + space[6], paddingHorizontal: space[6] }}>
      <View style={{ ...column, alignItems: "center", gap: space[3] }}>
        <Art name="folio_sky_wow" width={120} />
        <T variant="section" style={{ marginTop: space[3], textAlign: "center" }}>{u.title}</T>
        <T variant="body" color={ui.graphite} style={{ textAlign: "center", ...typo[15] }}>{u.body}</T>
        {store ? (
          <View style={{ alignSelf: "stretch", marginTop: space[5] }}>
            <Button label={u.button} height={52} onPress={() => void Linking.openURL(store)} />
          </View>
        ) : null}
        <T variant="small" style={{ marginTop: space[2], ...typo[12] }}>{u.current(APP_VERSION)}</T>
      </View>
    </View>
  );
}
