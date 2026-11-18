/**
 * 磨砂玻璃 (设计稿里所有白色的卡片, 头像, 标签栏): 半透明白 + 背景模糊 + 半透明白描边 + 上沿一道细高光.
 * 后面的背景颜色和插画透出来, 再被模糊. iOS 用系统的模糊; 安卓用 expo-blur 的实验实现.
 */

import { BlurView } from "expo-blur";
import type { ReactNode } from "react";
import { Platform, type StyleProp, View, type ViewStyle } from "react-native";
import { shadow } from "@/theme";

export function Frost({ children, radius = 24, style, tint = 0.58 }: { children?: ReactNode; radius?: number; style?: StyleProp<ViewStyle>; tint?: number }) {
  return (
    <View style={[{ borderRadius: radius, boxShadow: shadow.card }, style]}>
      <View style={{ position: "absolute", inset: 0, borderRadius: radius, overflow: "hidden" }}>
        <BlurView
          intensity={40}
          tint="light"
          experimentalBlurMethod={Platform.OS === "android" ? "dimezisBlurView" : undefined}
          style={{ position: "absolute", inset: 0 }}
        />
        <View
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: radius,
            backgroundColor: `rgba(255,255,255,${tint})`,
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.75)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.9)",
          }}
        />
      </View>
      {children}
    </View>
  );
}
