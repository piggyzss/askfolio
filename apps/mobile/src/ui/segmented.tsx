/**
 * 分段按钮 (和 iOS 的分段控件一样): 浅灰底的长胶囊, 选中的那段是白色小胶囊.
 * 白色小胶囊会滑到新选的那段 (弹簧, 和全 App 的动效同一套参数, ui/motion.tsx); 系统开了「减弱动态效果」直接跳过去.
 * 宽度按文字来, 不撑满一行. 文档详情的「预览 / 索引文本」在用.
 */

import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { font, radius, space, ui } from "@/theme";
import { motion, useReducedMotion } from "./motion";

type Box = { x: number; w: number };

export function Segmented<K extends string>({ options, value, onChange }: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}) {
  const reduced = useReducedMotion();
  const [boxes, setBoxes] = useState<Partial<Record<K, Box>>>({});
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const box = boxes[value];

  useEffect(() => {
    if (!box) return;
    // 第一次量好: 直接放到位置上, 不从左边滑过来
    if (!placed.current || reduced) {
      placed.current = true;
      x.setValue(box.x);
      w.setValue(box.w);
      return;
    }
    // 宽度不能走原生动画, 两个值都用 JS 驱动 (只有一个小胶囊, 不费事)
    Animated.parallel([
      Animated.spring(x, { toValue: box.x, ...motion.spring, useNativeDriver: false }),
      Animated.spring(w, { toValue: box.w, ...motion.spring, useNativeDriver: false }),
    ]).start();
  }, [box, reduced, x, w]);

  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", padding: space[0.5], borderRadius: radius.pill, backgroundColor: ui.paper }}>
      {box && (
        <Animated.View
          pointerEvents="none"
          style={{ position: "absolute", top: 2, bottom: 2, left: x, width: w, borderRadius: radius.pill, backgroundColor: ui.card, boxShadow: "0 1px 3px rgba(22, 21, 26, 0.12)" }}
        />
      )}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            onLayout={(e) => {
              const { x: bx, width } = e.nativeEvent.layout;
              setBoxes((b) => ({ ...b, [o.key]: { x: bx, w: width } }));
            }}
            style={{ height: 28, paddingHorizontal: space[3], alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ fontSize: 12.5, fontFamily: font.medium, color: on ? ui.ink : ui.graphite }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
