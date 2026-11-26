/**
 * 动效: 全 App 共用的一套时长、缓动和转场。页面里不要另写时长和曲线，从这里拿。
 *
 *   motion        时长和曲线。fast 160 (按下、小元素) / base 260 (内容进场、弹层) / slow 420 (开屏淡出、整屏)
 *   transition    页面之间怎么切 (给 Stack.Screen 的 options):
 *                   push   往里走一层 (知识库 → 文档): 从右边推进来 (iOS 原生, 安卓用同样的手势感)
 *                   fade   换「场景」(开屏 → 介绍 → 登录 → 标签页, 登录状态一变整组页面换掉): 淡入淡出
 *                   sheet  临时填个表 (新建知识库): 从底部升起, 下拉可以收
 *                   cover  专心做一件事 (做题, 扫码): 从底部升起盖满整屏
 *                   rise   从底部升起、但还是普通页面 (手机号登录)
 * 切底部标签不做动画, 点了立刻换 (和 iOS 系统 App 一样; 试过淡入淡出, 作者觉得不像原生)
 *
 * **规则: 页面上出现新内容、内容变了, 都要有过渡, 不能「啪」一下冒出来.** 用下面这几个, 不要在页面里另写:
 *   Appear        一块内容第一次出现: 淡入
 *   Swap          同一块地方换成别的内容 (切知识库, 这一题 → 下一题, 加载完 → 内容): id 一变, 新内容淡入
 *   Reveal        有时有、有时没有的一块 (出错提示, 展开的详情, 加载完才有的方块): 出现淡入, 消失淡出
 *   Item          列表里的一项 (文档, 问答, 历史, 照片页): 进来淡入, 删掉淡出, 别的项挪位置时平滑挪过去 (iOS 的列表增删就是这样)
 *   Fader         盖在最上面的一层, visible 变 false 时淡出再卸掉 (开屏)
 *   usePresence   弹层的「出现 / 消失」进度: 打开时 0 → 1, 关上时 1 → 0 播完才卸掉 (抽屉 Sheet 用它)
 * Appear / Swap / Reveal / Item 用 Reanimated 的布局动画 (在 UI 线程上跑, 不卡 JS).
 *
 * 系统打开了「减弱动态效果」时, 都直接出现 (Reanimated 默认跟随系统设置), 页面转场交给系统处理。
 */

import { type ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, type StyleProp, type ViewStyle } from "react-native";
import Reanimated, { Easing as REasing, FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";

export const motion = {
  fast: 160,
  base: 260,
  slow: 420,
  /** 一组卡片依次进场, 每张晚这么多 */
  /** 一组依次进场时每个晚多少: iOS 的列表不错开, 0 */
  stagger: 0,
  /** 进场时从下面浮上来的距离 */
  /** 进场时从下面浮上来的距离: iOS 原生的内容不浮, 只淡入, 0 */
  rise: 0,
  /** 进场 / 展开: 先快后慢, 落得很轻 */
  ease: Easing.bezier(0.2, 0.8, 0.2, 1),
  /** 退场: 先慢后快, 干脆地走 */
  exit: Easing.bezier(0.4, 0, 1, 1),
  /** 弹起来的东西 (抽屉, 庆祝卡): 不晃荡, 稍微过冲一点 */
  /** 弹起来的东西 (抽屉): 和 iOS 一样的「临界阻尼」弹簧, 不过冲、不晃 (阻尼 ≈ 2√刚度) */
  spring: { damping: 35, stiffness: 300, mass: 1 },
} as const;

export const transition = {
  push: { animation: Platform.OS === "ios" ? "default" : "ios_from_right" },
  fade: { animation: "fade", animationDuration: motion.slow },
  sheet: { presentation: "modal", animation: "slide_from_bottom" },
  cover: { presentation: "fullScreenModal", animation: "slide_from_bottom" },
  rise: { animation: "slide_from_bottom" },
  /** 整页只是一个底部抽屉 (新建 / 编辑知识库): 页面本身透明、不做转场, 动画交给里面的 Sheet, 后面的页面照常看得到 */
  overlay: { presentation: "transparentModal", animation: "none", contentStyle: { backgroundColor: "transparent" } },
} as const;

/** 系统的「减弱动态效果」开关 (全 App 共用一份, 开关一变所有用到的地方跟着变) */
let reduced = false;
const listeners = new Set<(v: boolean) => void>();
AccessibilityInfo.isReduceMotionEnabled()
  .then((v) => {
    reduced = v;
    listeners.forEach((l) => l(v));
  })
  .catch(() => {});
AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => {
  reduced = v;
  listeners.forEach((l) => l(v));
});

export function useReducedMotion() {
  const [v, setV] = useState(reduced);
  useEffect(() => {
    listeners.add(setV);
    return () => void listeners.delete(setV);
  }, []);
  return v;
}

// 照 iOS 系统的手感 (2026-11-25 作者要求「像 iOS 原生」): 进场只淡入 (不浮、不错开), 退场淡出,
// 位置变了用系统默认的 ease-in-out 平滑挪过去
const EASE_IN = REasing.bezier(0.25, 0.1, 0.25, 1);
const EASE_OUT = REasing.bezier(0.4, 0, 1, 1);
export const enter = (delay = 0) => FadeIn.duration(200).delay(delay).easing(EASE_IN);
export const exit = FadeOut.duration(motion.fast).easing(EASE_OUT);
export const layout = LinearTransition.duration(300).easing(EASE_IN);

export function Appear({ children, index = 0, delay = 0, style }: { children: ReactNode; index?: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Reanimated.View entering={enter(delay + Math.min(index, 8) * motion.stagger)} style={style}>
      {children}
    </Reanimated.View>
  );
}

export function Swap({ id, children, style }: { id: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Appear key={id} style={style}>
      {children}
    </Appear>
  );
}

/** 有时有、有时没有的一块: show 变 true 淡入上浮, 变 false 淡出再卸掉 */
export function Reveal({ show, children, style }: { show: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  if (!show) return null;
  return (
    <Reanimated.View entering={enter()} exiting={exit} style={style}>
      {children}
    </Reanimated.View>
  );
}

/** 列表里的一项: 进来淡入上浮 (index 错开, 最多错开 8 个), 删掉淡出, 别的项挪位置时平滑挪过去. key 放在 Item 上 */
export function Item({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Reanimated.View entering={enter(Math.min(index, 8) * motion.stagger)} exiting={exit} layout={layout} style={style}>
      {children}
    </Reanimated.View>
  );
}

/** 一块会变高变矮的区域 (展开 / 收起, 里面多了一行): 高度变化时下面的内容平滑挪 */
export function Layout({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Reanimated.View layout={layout} style={style}>
      {children}
    </Reanimated.View>
  );
}

/**
 * 弹层的出现 / 消失: open 变 true 时先挂上再从 0 播到 1; 变 false 时播回 0 再卸掉.
 * 返回 mounted (要不要渲染) 和 progress (0 = 藏着, 1 = 完全出来). spring = 出现时用弹簧.
 */
export function usePresence(open: boolean, { spring = false }: { spring?: boolean } = {}) {
  const still = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    if (still) {
      progress.setValue(open ? 1 : 0);
      if (!open) setMounted(false);
      return;
    }
    const anim = open
      ? spring
        ? Animated.spring(progress, { toValue: 1, ...motion.spring, useNativeDriver: true })
        : Animated.timing(progress, { toValue: 1, duration: motion.base, easing: motion.ease, useNativeDriver: true })
      : Animated.timing(progress, { toValue: 0, duration: motion.fast + 40, easing: motion.exit, useNativeDriver: true });
    anim.start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
    return () => anim.stop();
  }, [open, progress, spring, still]);
  return { mounted, progress };
}

/** 盖在最上面: visible 从 true 变 false 时, 淡出 + 轻轻放大一点再卸掉 (像一层幕布拉开) */
export function Fader({ visible, children }: { visible: boolean; children: ReactNode }) {
  const still = useReducedMotion();
  const v = useRef(new Animated.Value(1)).current;
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (visible) return;
    if (still) return setGone(true);
    const anim = Animated.timing(v, { toValue: 0, duration: motion.slow, easing: motion.ease, useNativeDriver: true });
    anim.start(({ finished }) => finished && setGone(true));
    return () => anim.stop();
  }, [visible, v, still]);
  if (gone) return null;
  return (
    <Animated.View
      pointerEvents={visible ? "auto" : "none"}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1] }) }] }}
    >
      {children}
    </Animated.View>
  );
}
