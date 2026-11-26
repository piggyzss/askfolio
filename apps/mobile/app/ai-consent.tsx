/**
 * 登录后第一次进 App: 用 AI 之前征得同意 (规则见 src/features/consent/ai-consent.tsx).
 * 和手机号登录页同一套: 顶部淡紫头图, 大标题 + 一句话, 一张白卡三行 (发出去什么 / 发给谁 / 用来做什么),
 * 「查看隐私政策」, 底部墨黑「同意并继续」+ 灰字「暂不同意」(退出登录).
 */

import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signOut } from "@/api/client";
import { WEB_URL } from "@/config";
import { useAiConsent } from "@/features/consent/ai-consent";
import { PhoneArt } from "@/features/welcome/intro-art";
import { useT } from "@/i18n";
import { alpha, column, COLUMN_MAX, radius, space, ui } from "@/theme";
import { listCard, tint } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { OnTile, onTile } from "@/ui/on-tile";
import { T } from "@/ui/text";

const ICONS = ["file-text", "send", "shield"] as const;
const COLORS = ["butter", "sky", "mint"] as const;

export default function AiConsent() {
  const t = useT();
  const c = t.mobile.aiConsent;
  const insets = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, COLUMN_MAX);
  const { agree } = useAiConsent();

  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      <ScrollView contentContainerStyle={{ ...column, paddingBottom: space[6] }}>
        <PhoneArt width={width} height={insets.top + 170} />
        <View style={{ paddingHorizontal: space[5], paddingTop: space[6] }}>
          <T variant="display" style={{ fontSize: 28, lineHeight: 34 }}>{c.title}</T>
          <T variant="small" color={alpha(ui.ink, 0.6)} style={{ marginTop: space[1.5], fontSize: 14, lineHeight: 21 }}>{c.sub}</T>

          <View style={{ ...listCard, marginTop: space[5], paddingHorizontal: space[4] }}>
            {c.items.map((item, i) => (
              <View key={item.title} style={{ flexDirection: "row", gap: space[3], paddingVertical: space[3], borderTopWidth: i ? 1 : 0, borderColor: ui.line }}>
                <View style={{ width: 34, height: 34, borderRadius: radius.sm, backgroundColor: tint(COLORS[i], 0.45), alignItems: "center", justifyContent: "center" }}>
                  <OnTile>
                    <Feather name={ICONS[i]} size={15} color={onTile.ink} />
                  </OnTile>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T variant="body" style={{ fontSize: 15 }}>{item.title}</T>
                  <T variant="small" style={{ marginTop: space[0.5], fontSize: 13.5, lineHeight: 20 }}>{item.body}</T>
                </View>
              </View>
            ))}
          </View>

          <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/privacy`)} style={{ marginTop: space[3], alignSelf: "flex-start", paddingVertical: space[1] }}>
            <T variant="small" color={ui.brand} style={{ fontSize: 14 }}>{c.policy}</T>
          </Pressable>
        </View>
      </ScrollView>

      <View style={{ ...column, paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: insets.bottom + space[3] }}>
        <Button label={c.agree} height={54} onPress={agree} />
        <Button variant="plain" label={c.decline} onPress={signOut} />
        <T variant="small" color={ui.soft} style={{ textAlign: "center", fontSize: 12, lineHeight: 17 }}>{c.declineHint}</T>
      </View>
    </View>
  );
}
