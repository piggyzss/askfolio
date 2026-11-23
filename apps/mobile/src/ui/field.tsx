/**
 * 输入框: 纸色底 + 细边框 + 14 圆角, 聚焦时边框换品牌紫.
 * prefix: 框里左边的固定文字 (手机号的 +86); trailing: 框里右边的按钮 (获取验证码).
 */

import { type ReactNode, useState } from "react";
import { Text, TextInput, type TextInputProps, View } from "react-native";
import { font, radius, ui } from "@/theme";

export function Field({ prefix, trailing, ...input }: TextInputProps & { prefix?: string; trailing?: ReactNode }) {
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={{
        height: 52,
        flexDirection: "row",
        alignItems: "center",
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: focused ? ui.brand : ui.line,
        backgroundColor: ui.paper,
        paddingLeft: 16,
        paddingRight: trailing ? 6 : 16,
        gap: 10,
      }}
    >
      {prefix && <Text style={{ fontSize: 15, fontFamily: font.regular, color: ui.graphite }}>{prefix}</Text>}
      <TextInput
        placeholderTextColor={ui.soft}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{ flex: 1, height: "100%", fontSize: 16, fontFamily: font.regular, color: ui.ink, outlineWidth: 0 }}
        {...input}
      />
      {trailing}
    </View>
  );
}
