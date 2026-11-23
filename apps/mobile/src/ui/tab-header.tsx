/**
 * 四个标签页统一的头部 (各页头部不一样会很割裂): 左边大标题 + 下面一行灰色小字 (可以没有), 右边一个槽
 * (学习 / 提问 / 书架放知识库胶囊 LibraryPicker, 我的不放). 标题和胶囊垂直居中对齐.
 */

import type { ReactNode } from "react";
import { View } from "react-native";
import { T } from "./text";

export function TabHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 40 }}>
        <T variant="display" numberOfLines={1} style={{ flexShrink: 1 }}>{title}</T>
        {right}
      </View>
      {sub ? <T variant="small" numberOfLines={1} style={{ marginTop: 4 }}>{sub}</T> : null}
    </View>
  );
}
