/**
 * 输入框: 白底 (ui.card) + 细边框 + 圆角 radius.md, 聚焦时边框换品牌紫.
 *   (2026-12-06 从纸色底改成白底: 纸色页面 / 抽屉上纸色的框只剩一圈细线, 真机上看不清哪里能输入)
 * prefix: 框里左边的固定文字 (手机号的 +86); trailing: 框里右边的按钮 (获取验证码).
 * multiline: 长一点的文字 (知识库描述、记忆): 框跟着内容长高, 最多 MAX_LINES 行, 再多在框里滚动;
 *   按键盘的「完成」收起键盘, 不换行 (这些内容本来就是一段话).
 * 框的高度至少 52、不写死: 文字再长也包在框里, 不会溢出到边框外面.
 */

import { type ReactNode, useState } from "react";
import { Text, TextInput, type TextInputProps, View } from "react-native";
import { border, font, radius, space, typo, ui } from "@/theme";

const MIN_HEIGHT = 52;
const MAX_LINES = 5;

export function Field({ prefix, trailing, multiline, ...input }: TextInputProps & { prefix?: string; trailing?: ReactNode }) {
  const [focused, setFocused] = useState(false);
  const line = typo[16].lineHeight ?? 22;
  return (
    <View
      style={{
        minHeight: MIN_HEIGHT,
        flexDirection: "row",
        alignItems: multiline ? "flex-start" : "center",
        borderRadius: radius.md,
        borderWidth: border.hair,
        borderColor: focused ? ui.brand : ui.line,
        backgroundColor: ui.card,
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
        multiline={multiline}
        submitBehavior={multiline ? "blurAndSubmit" : undefined}
        returnKeyType={multiline ? "done" : undefined}
        style={{
          flex: 1,
          alignSelf: "stretch",
          minHeight: MIN_HEIGHT - border.hair * 2,
          maxHeight: multiline ? line * MAX_LINES + space[3] * 2 : undefined,
          paddingVertical: multiline ? space[3] : 0,
          textAlignVertical: multiline ? "top" : "center",
          ...typo[16],
          fontFamily: font.regular,
          color: ui.ink,
          outlineWidth: 0,
        }}
        {...input}
      />
      {trailing}
    </View>
  );
}
