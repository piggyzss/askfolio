/**
 * 从底部滑上来的抽屉, 所有底部弹出的列表共用 (换知识库, 问答历史):
 *   纸色底, 只有上面两个角是圆的 (radius.xl), 顶部一根小横条提示「可以往下收」;
 *   标题一行: 左边标题, 右边一行灰色小字 (可以没有).
 *   点外面的暗色背景, 或者安卓的返回键, 都会关上.
 * tall: 固定占屏幕的大半 (内容会变多的列表, 比如问答历史); 不传就按内容高度, 最多 75%.
 */

import type { ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { alpha, radius, ui, column } from "@/theme";
import { T } from "./text";

export function Sheet({
  open,
  onClose,
  title,
  meta,
  tall = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** 不传就不要标题行 (内容自己排, 比如删除确认) */
  title?: string;
  meta?: string;
  tall?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      {/* 暗色背景铺满整屏, 抽屉压在上面: 只铺在抽屉上方的话, 圆角外面露出的是下面同样纸色的页面, 看起来就是直角 */}
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessibilityLabel={title} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: alpha(ui.ink, 0.3) }} onPress={onClose} />
        <View
          style={{
            ...(tall ? { height: "88%" } : { maxHeight: "75%" }),
            ...column, // iPad 上抽屉也是居中的一栏
            backgroundColor: ui.paper,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingHorizontal: 20,
            paddingTop: 10,
            paddingBottom: insets.bottom + 12,
          }}
        >
          <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: radius.pill, backgroundColor: ui.lineStrong }} />
          {title ? (
            <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginTop: 14, marginBottom: 12 }}>
              <T variant="heading">{title}</T>
              {meta ? <T variant="small" numberOfLines={1} style={{ flexShrink: 1, fontSize: 12 }}>{meta}</T> : null}
            </View>
          ) : null}
          {tall ? <View style={{ flex: 1 }}>{children}</View> : children}
        </View>
      </View>
    </Modal>
  );
}
