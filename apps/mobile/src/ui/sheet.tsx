/**
 * 从底部滑上来的抽屉, 所有底部弹出的列表共用 (换知识库, 问答历史):
 *   纸色底, 只有上面两个角是圆的 (radius.xl), 顶部一根小横条提示「可以往下收」;
 *   标题一行: 左边标题, 右边一行灰色小字 (可以没有).
 *   点外面的暗色背景, 或者安卓的返回键, 都会关上.
 * tall: 固定占屏幕的大半 (内容会变多的列表, 比如问答历史); 不传就按内容高度, 最多 75%.
 * keyboard: 里面有输入框 (新建 / 编辑知识库、网页导入): 键盘弹起时抽屉跟着往上顶, 不被挡住;
 *   点抽屉里的空白处收起键盘 (抽屉里没有滚动区, 系统不会自己收). 整页的输入见 screen.tsx, 两处一起保证「点空白收键盘」.
 * footer: 固定在抽屉底部的按钮 (表单的主按钮 + 取消). 传了它, 内容放进滚动区: 内容比屏幕高时 (新建知识库: 插画 + 两个输入框 + 用途胶囊)
 *   内容在中间滚, 按钮一直看得见; 抽屉最多占 90%. 没传就和以前一样按内容高度, 最多 75% (2026-12-06: 以前「创建」被挤到屏幕下面, 只露出一半).
 * onClosed: 抽屉完全滑下去、卸掉以后再通知 (整页就是一个抽屉的路由, 等动画播完再退回上一页).
 * 动效 (motion.tsx 的 usePresence): 暗色背景淡入, 抽屉用和 iOS 一样不过冲的弹簧升上来; 关上时先滑下去、背景淡掉, 播完才卸掉.
 * 和 iOS 的抽屉一样能往下拖: 按住顶部 (小横条和标题那一截) 往下拖, 抽屉跟着手走、背景跟着变淡;
 * 拖过三分之一或者往下甩, 就收起; 不够就弹回去. 只在顶部那一截拖, 不和里面列表的上下滚动抢手势.
 * (以前用 Modal 自带的 slide, 暗色背景会跟着抽屉一起从底下滑上来.)
 */

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Keyboard, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { alpha, alphas, column, radius, space, typo, ui } from "@/theme";
import { usePresence } from "./motion";
import { keyboardTaps } from "./screen";
import { T } from "./text";

export function Sheet({
  open,
  onClose,
  title,
  meta,
  tall = false,
  keyboard = false,
  onClosed,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** 不传就不要标题行 (内容自己排, 比如删除确认) */
  title?: string;
  meta?: string;
  tall?: boolean;
  keyboard?: boolean;
  onClosed?: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { mounted, progress } = usePresence(open, { spring: true });
  // 出现过、又卸掉了 = 关完了
  const shown = useRef(false);
  const closed = useRef(onClosed);
  closed.current = onClosed;
  useEffect(() => {
    if (mounted) shown.current = true;
    else if (shown.current) {
      shown.current = false;
      closed.current?.();
    }
  }, [mounted]);
  const { height: screenH } = useWindowDimensions();
  // 抽屉藏在屏幕下沿以下: 量到自己的高度之前先按整屏高度算
  const [panelH, setPanelH] = useState(screenH);
  const appear = progress.interpolate({ inputRange: [0, 1], outputRange: [panelH, 0], extrapolate: "clamp" }); // 弹簧过冲时不露出抽屉下沿
  // 手往下拖了多少 (只能往下, 往上拖不动)
  const drag = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (open) drag.setValue(0);
  }, [open, drag]);
  const slide = Animated.add(appear, drag);
  const dim = Animated.multiply(
    progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }),
    drag.interpolate({ inputRange: [0, panelH], outputRange: [1, 0], extrapolate: "clamp" }),
  );
  const close = useRef(onClose);
  close.current = onClose;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > panelH / 3 || g.vy > 0.8) {
            // 顺着手的方向滑出去, 再告诉外面「关了」
            Animated.timing(drag, { toValue: panelH, duration: 180, useNativeDriver: true }).start(() => close.current());
          } else {
            Animated.spring(drag, { toValue: 0, damping: 35, stiffness: 300, mass: 1, useNativeDriver: true }).start();
          }
        },
        onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, damping: 35, stiffness: 300, mass: 1, useNativeDriver: true }).start(),
      }),
    [drag, panelH],
  );
  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      {/* 暗色背景铺满整屏, 抽屉压在上面: 只铺在抽屉上方的话, 圆角外面露出的是下面同样纸色的页面, 看起来就是直角 */}
      <KeyboardAvoidingView enabled={keyboard} behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: dim }}>
          <Pressable accessibilityLabel={title} style={{ flex: 1, backgroundColor: alpha(ui.ink, alphas[30]) }} onPress={onClose} />
        </Animated.View>
        <Animated.View
          onLayout={(e) => setPanelH(e.nativeEvent.layout.height)}
          style={{
            transform: [{ translateY: slide }],
            ...(tall ? { height: "88%" } : { maxHeight: footer ? "90%" : "75%" }),
            ...column, // iPad 上抽屉也是居中的一栏
            backgroundColor: ui.paper,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingHorizontal: space[5],
            paddingTop: space[2],
            paddingBottom: insets.bottom + space[3],
          }}
        >
          {/* 能拖的那一截: 小横条 + 标题 (往上多留一点, 手指好按) */}
          <View {...pan.panHandlers} style={{ marginTop: -space[2], paddingTop: space[2], marginHorizontal: -space[5], paddingHorizontal: space[5], paddingBottom: title ? 0 : space[2] }}>
            <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: radius.pill, backgroundColor: ui.lineStrong }} />
            {title ? (
              <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space[3], marginTop: space[3], marginBottom: space[3] }}>
                <T variant="heading">{title}</T>
                {meta ? <T variant="small" numberOfLines={1} style={{ flexShrink: 1, ...typo[12] }}>{meta}</T> : null}
              </View>
            ) : null}
          </View>
          {/* 有输入框时, 点内容区的空白处 (没被按钮、输入框接住的点按) 收起键盘.
              只包内容、不包上面能拖的那一截: 外层一旦接住点按, 里面的拖动手势就收不到了.
              accessible=false: 读屏不把整块当成一个按钮 */}
          {footer ? (
            <>
              {/* 滚动区自己会收键盘 (点空白处 / 往下拖), 不用外面再包一层点按 */}
              <ScrollView {...keyboardTaps} style={{ flexGrow: 0, flexShrink: 1 }} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
                {children}
              </ScrollView>
              <View style={{ paddingTop: space[3] }}>{footer}</View>
            </>
          ) : (
            <Pressable accessible={false} disabled={!keyboard} onPress={Keyboard.dismiss} style={tall ? { flex: 1 } : undefined}>
              {children}
            </Pressable>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
