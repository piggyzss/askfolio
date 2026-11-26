/**
 * 「正在想」后面的三个小点: 依次变亮再变暗, 一圈 1.2 秒 (网页是依次跳起, 这里只变亮暗, 不位移:
 * 系统开了「减弱动态效果」时也能用, 不会让人晕). 点的大小和文字里的句点差不多, 贴着文字基线.
 */

import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { alphas, radius, space, ui } from "@/theme";

export function TypingDots({ color = ui.graphite }: { color?: string }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <View style={{ flexDirection: "row", gap: space[1], marginLeft: space[1], paddingBottom: space[1] }}>
      {[0, 1, 2].map((i) => {
        // 每个点错开三分之一圈: 轮到它时用 0.15 圈亮起、再用 0.15 圈暗下去. 最后一个点从 2/3 开始, 0.97 圈时结束,
        // 不能超过 1 (inputRange 要从小到大且在 0–1 里, 超过了会报错, 整个提问页都画不出来)
        const a = i / 3;
        const opacity = t.interpolate({ inputRange: [0, a, a + 0.15, a + 0.3, 1], outputRange: [alphas[30], alphas[30], 1, alphas[30], alphas[30]], extrapolate: "clamp" });
        return <Animated.View key={i} style={{ width: 4, height: 4, borderRadius: radius.pill, backgroundColor: color, opacity }} />;
      })}
    </View>
  );
}
