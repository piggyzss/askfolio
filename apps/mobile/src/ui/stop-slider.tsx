/**
 * 只能停在几个固定位置的滑块 (模型参数的 temperature: 模型默认 · 0 · 0.3 · 0.5 · 0.7 · 1):
 *   几个停点在轨道上等距排开, 每个停点下面写它的值; 拖的时候圆点跳到离手指最近的停点, 点轨道也一样;
 *   松手才 onChange (改一下存一次, 不是拖的路上每一格都存)
 *   左边到当前停点那一段是品牌紫, 其余是浅灰轨道; 停点是小圆点, 走过的变紫
 * 读屏: 当成可调节的控件, 上下滑一格一格地调 (accessibilityActions increment / decrement).
 * 手势用 React Native 自带的 PanResponder, 不装滑块的原生库 (那要重新打开发版 App).
 */

import { useMemo, useRef, useState } from "react";
import { type LayoutChangeEvent, PanResponder, Text, View } from "react-native";
import { font, radius, shadow, space, ui } from "@/theme";

const THUMB = 26;

export type Stop<T> = { value: T; label: string };

export function StopSlider<T>({ stops, value, onChange, label }: { stops: Stop<T>[]; value: T; onChange: (value: T) => void; label: string }) {
  const current = Math.max(0, stops.findIndex((s) => s.value === value));
  // 拖的路上显示的停点 (松手前还没存); null = 没在拖, 跟着 value
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? current;
  const width = useRef(0);
  const last = stops.length - 1;

  // 手指在轨道上的横坐标 → 最近的停点 (圆点占的那一截不算轨道: 两端的停点在圆点中心)
  const nearest = (x: number) => {
    const usable = Math.max(1, width.current - THUMB);
    return Math.min(last, Math.max(0, Math.round(((x - THUMB / 2) / usable) * last)));
  };

  const ref = useRef({ nearest, onChange, stops });
  ref.current = { nearest, onChange, stops };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => setDragging(ref.current.nearest(e.nativeEvent.locationX)),
        onPanResponderMove: (e) => setDragging(ref.current.nearest(e.nativeEvent.locationX)),
        onPanResponderRelease: (e) => {
          const i = ref.current.nearest(e.nativeEvent.locationX);
          setDragging(null);
          ref.current.onChange(ref.current.stops[i].value);
        },
        onPanResponderTerminate: () => setDragging(null),
      }),
    [],
  );

  // 停点 i 的圆心离轨道左端多远 (百分比算不准圆点宽度, 用量到的宽度算)
  const at = (i: number) => THUMB / 2 + (last ? (i / last) * Math.max(0, width.current - THUMB) : 0);
  const [, relayout] = useState(0);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: stops[shown].label }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => {
        const next = e.nativeEvent.actionName === "increment" ? Math.min(last, current + 1) : Math.max(0, current - 1);
        if (next !== current) onChange(stops[next].value);
      }}
    >
      <View
        {...pan.panHandlers}
        onLayout={(e: LayoutChangeEvent) => {
          width.current = e.nativeEvent.layout.width;
          relayout((n) => n + 1);
        }}
        style={{ height: 34, justifyContent: "center" }}
      >
        {/* 轨道 + 走过的那一段 */}
        <View pointerEvents="none" style={{ marginHorizontal: THUMB / 2, height: 6, borderRadius: radius.pill, backgroundColor: ui.track }} />
        <View pointerEvents="none" style={{ position: "absolute", left: THUMB / 2, width: Math.max(0, at(shown) - THUMB / 2), height: 6, borderRadius: radius.pill, backgroundColor: ui.brand }} />
        {/* 停点 */}
        {stops.map((_, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={{ position: "absolute", left: at(i) - 3, width: 6, height: 6, borderRadius: radius.pill, backgroundColor: i <= shown ? ui.brand : ui.lineStrong }}
          />
        ))}
        {/* 圆点 */}
        <View
          pointerEvents="none"
          style={{ position: "absolute", left: at(shown) - THUMB / 2, width: THUMB, height: THUMB, borderRadius: radius.pill, backgroundColor: ui.card, borderWidth: 2, borderColor: ui.brand, boxShadow: shadow.button }}
        />
      </View>
      {/* 每个停点下面的值, 和停点对齐 */}
      <View pointerEvents="none" style={{ height: 18, marginTop: space[1] }}>
        {stops.map((s, i) => (
          <Text
            key={i}
            numberOfLines={1}
            // 两头的值靠边对齐 (居中会伸出轨道外面), 中间的对着停点居中
            style={{
              position: "absolute",
              ...(i === 0 ? { left: 0, textAlign: "left" } : i === last ? { right: 0, textAlign: "right" } : { left: at(i) - 30, width: 60, textAlign: "center" }),
              fontFamily: i === 0 ? font.regular : font.mono,
              fontSize: 11.5,
              color: i === shown ? ui.brand : ui.graphite,
            }}
          >
            {s.label}
          </Text>
        ))}
      </View>
    </View>
  );
}
