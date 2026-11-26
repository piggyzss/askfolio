/**
 * 输入框: 纸色底 + 细边框 + 14 圆角, 聚焦时边框换品牌紫.
 * prefix: 框里左边的固定文字 (手机号的 +86); trailing: 框里右边的按钮 (获取验证码).
 */

import { type ReactNode, useState } from "react";
import { Text, TextInput, type TextInputProps, View } from "react-native";
import { border, font, radius, space, typo, ui } from "@/theme";

export function Field({ prefix, trailing, ...input }: TextInputProps & { prefix?: string; trailing?: ReactNode }) {
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={{
        height: 52,
        flexDirection: "row",
        alignItems: "center",
        borderRadius: radius.md,
        borderWidth: border.hair,
        borderColor: focused ? ui.brand : ui.line,
        backgroundColor: ui.paper,
        paddingLeft: space[4],
        paddingRight: trailing ? space[1.5] : space[4],
        gap: space[2],
      }}
    >
      {prefix && <Text style={{ ...typo[15], fontFamily: font.regular, color: ui.graphite }}>{prefix}</Text>}
      <TextInput
        placeholderTextColor={ui.soft}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{ flex: 1, height: "100%", ...typo[16], fontFamily: font.regular, color: ui.ink, outlineWidth: 0 }}
        {...input}
      />
      {trailing}
    </View>
  );
}
