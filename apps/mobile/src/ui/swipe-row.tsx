/**
 * 左滑露出「删除」(文档列表用): 一行往左一滑, 右边露出一块和卡片同高、同圆角的很淡的砖红底按钮 (灰调砖红 ui.remove 的 9%), 没有边框
 * (以前是白底红框, 作者觉得突兀; 2026-11-25 选了方案 S1). 不用大红色块: 删除只是「要小心」, 不是报错. 点了按钮由调用方弹确认 (ui/confirm-sheet.tsx), 这里不直接删.
 *
 * 手势用 React Native 自带的 PanResponder + Animated (不另装手势库):
 *   横着拖得比竖着多才接手 (在捕获阶段抢: 行本身能点), 竖着滑照样是滚动列表
 *   松手时拖过一半就停在打开, 否则弹回去; 往右滑或点这一行 (打开时) 都会合上
 *   同一时间只开一行: 打开新的一行时, 上一行自己合上 (openRow 记着是谁开着)
 */

import { Feather } from "@expo/vector-icons";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, View } from "react-native";
import { alpha, alphas, font, iconSize, radius, space, typo, ui } from "@/theme";
import { T } from "./text";

const BUTTON = 82;
const OPEN = BUTTON + space[2]; // 按钮 + 和卡片之间的空

let openRow: (() => void) | null = null;

export function SwipeRow({ children, label, onAction }: { children: ReactNode; label: string; onAction: () => void }) {
  const x = useRef(new Animated.Value(0)).current;
  const isOpen = useRef(false);
  const [opened, setOpened] = useState(false);

  const snap = (open: boolean) => {
    isOpen.current = open;
    // 合上时遮罩晚一点撤: 网页上松开鼠标后还会来一个 click, 要让它落在遮罩上, 不然会当成点了这一行
    if (open) setOpened(true);
    else setTimeout(() => !isOpen.current && setOpened(false), 300);
    Animated.spring(x, { toValue: open ? -OPEN : 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
    if (open) {
      if (openRow && openRow !== close) openRow();
      openRow = close;
    } else if (openRow === close) {
      openRow = null;
    }
  };
  const close = () => snap(false);

  // 这一行离开列表 (删掉了) 时, 不再记着它
  useEffect(() => () => {
    if (openRow === close) openRow = null;
  });

  const pan = useMemo(
    () =>
      PanResponder.create({
        // 用 Capture: 里面那一行本身能点 (Pressable 先拿到了触摸), 横着拖时要在捕获阶段把触摸抢过来, 不然松手就成了「点一下」
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        // 一开始拖就盖上遮罩 (见 snap)
        onPanResponderGrant: () => setOpened(true),
        onPanResponderMove: (_, g) => {
          const base = isOpen.current ? -OPEN : 0;
          // 往左最多拉到比打开再多一点 (多出来的部分只走三分之一, 有拉不动的感觉); 往右不超过原位
          const raw = base + g.dx;
          x.setValue(raw < -OPEN ? -OPEN + (raw + OPEN) / 3 : Math.min(0, raw));
        },
        onPanResponderRelease: (_, g) => {
          const end = (isOpen.current ? -OPEN : 0) + g.dx;
          snap(end < -OPEN / 2 || g.vx < -0.5);
        },
        onPanResponderTerminate: () => snap(isOpen.current),
      }),
    // snap 每次渲染都是新的, 但只用到 x 和 ref, 建一次就够
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <View style={{ borderRadius: radius.lg, overflow: "hidden" }}>
      <View style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: BUTTON }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => {
            close();
            onAction();
          }}
          style={({ pressed }) => ({
            flex: 1,
            borderRadius: radius.lg,
            backgroundColor: alpha(ui.remove, pressed ? alphas[20] : alphas[8]),
            alignItems: "center",
            justifyContent: "center",
            gap: space[1],
          })}
        >
          <Feather name="trash-2" size={iconSize[16]} color={ui.remove} />
          <T variant="small" color={ui.remove} style={{ ...typo[12], fontFamily: font.medium }}>{label}</T>
        </Pressable>
      </View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
        {/* 打开时盖一层透明的: 点这一行先合上, 不触发行本身的点击 */}
        {opened && (
          <Pressable
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            onPress={close}
            style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
          />
        )}
      </Animated.View>
    </View>
  );
}
