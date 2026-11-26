/**
 * 更多练法 (学习页右下角的天蓝方块点进来; 设计见 docs/ideas/learn/mobile-more-ways.md):
 *   返回 + 标题 + 「知识库 · 除了一节一节地练, 还可以这样学」; 一张白卡三行: 彩色小图块 + 名字 + 一句说明.
 *   现在只有知识点图谱能点; 模拟卷、编程练习写「即将推出」.
 * 参数: kb = 知识库 id, title = 知识库名.
 */

import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { Fragment } from "react";
import { Pressable, View } from "react-native";
import type { FolioColor } from "@/art/art";
import { useT } from "@/i18n";
import { iconSize, radius, space, typo, ui } from "@/theme";
import { listCard, tint } from "@/ui/blocks";
import { Divider } from "@/ui/divider";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { T } from "@/ui/text";

type Item = { key: "graph" | "exam" | "coding"; color: FolioColor; icon: React.ComponentProps<typeof Feather>["name"]; open?: () => void };

export default function More() {
  const t = useT();
  const m = t.mobile.more;
  const { kb, title } = useLocalSearchParams<{ kb: string; title?: string }>();
  const items: Item[] = [
    { key: "graph", color: "lilac", icon: "share-2", open: () => router.push({ pathname: "/graph", params: { kb, title: title ?? "" } }) },
    { key: "exam", color: "butter", icon: "file-text" },
    { key: "coding", color: "mint", icon: "code" },
  ];
  return (
    <Screen>
      <RoundButton icon="chevron-left" label={t.ui.back} />
      <T variant="display" style={{ marginTop: space[5] }}>{m.title}</T>
      <T variant="greet" style={{ marginTop: space[2] }}>{m.sub(title ?? "")}</T>
      <View style={[listCard, { marginTop: space[6] }]}>
        {items.map((it, i) => (
          <Fragment key={it.key}>
            {i > 0 && <Divider inset={space[4]} />}
            <Pressable
              accessibilityRole="button"
              disabled={!it.open}
              onPress={it.open}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[3], padding: space[4], backgroundColor: pressed ? ui.brandWash : "transparent", borderRadius: radius.lg })}
            >
              <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: tint(it.color, 0.6), alignItems: "center", justifyContent: "center" }}>
                <Feather name={it.icon} size={iconSize[20]} color={ui.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="heading" style={{ ...typo[15] }}>{m[it.key].name}</T>
                <T variant="small" style={{ marginTop: space[0.5], ...typo[13] }}>{it.open ? m[it.key].desc : `${m.soon} · ${m[it.key].desc}`}</T>
              </View>
              {it.open && <Feather name="chevron-right" size={iconSize[16]} color={ui.graphite} />}
            </Pressable>
          </Fragment>
        ))}
      </View>
    </Screen>
  );
}
