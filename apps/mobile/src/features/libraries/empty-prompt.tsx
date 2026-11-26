/**
 * 当前知识库还没有文档时, 学习页和提问页最上面的一条提示 (设计稿 E-b, 2026-11-25; 以前是一张带插画和两个大按钮的白卡, 作者嫌大):
 *   一条淡紫底的长胶囊: 上传文件的线条图标 (文件轮廓右下角一个向上箭头, 作者给的参考) +「生物笔记还是空的，去上传资料」+ 右箭头, 整条可点
 *   知识库名不加引号; 后半句是品牌紫, 和前半句隔一点
 * 点了去知识库标签, 并直接弹出选文件 (app/(tabs)/library.tsx 读参数 upload); 取消的话停在知识库标签, 那里有上传方块和拍照上传.
 * 只在「已经用过一阵、这个知识库是空的」时出现; 还在上手阶段 (一份文档都没有) 用的是 ui/empty.tsx 的三步引导.
 */

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useT } from "@/i18n";
import { font, iconSize, mix, radius, space, typo, ui } from "@/theme";

/** 上传文件的线条图标 (作者给的参考): 文件的轮廓在右下角断开, 那里一个向上的箭头.
 *  线条粗细和颜色同「编辑 / 删除」小胶囊的图标 (ui/pill-button.tsx: Feather 13 号, 石墨灰): 画成 16 号, 线宽按比例缩到 1.6, 实际粗细一样 */
function UploadFileIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={ui.graphite} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M12 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6l6 6v3" />
      <Path d="M13 3v4a2 2 0 0 0 2 2h4" />
      <Path d="M17 21v-6M14.5 17.5 17 15l2.5 2.5" />
    </Svg>
  );
}

export function EmptyLibraryPrompt({ kbId, name, style }: { kbId: string; name: string; style?: object }) {
  const e = useT().mobile.emptyKb;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate({ pathname: "/library", params: { upload: `${kbId}:${Date.now()}` } })}
      style={({ pressed }) => [
        { height: 48, borderRadius: radius.pill, backgroundColor: mix(ui.brand, ui.card, pressed ? 0.14 : 0.09), flexDirection: "row", alignItems: "center", gap: space[1.5], paddingHorizontal: space[4] },
        style,
      ]}
    >
      <UploadFileIcon />
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space[1], minWidth: 0 }}>
        <Text numberOfLines={1} style={{ flexShrink: 1, ...typo[15], fontFamily: font.regular, color: ui.ink }}>{e.prompt(name)}</Text>
        <Text numberOfLines={1} style={{ ...typo[15], fontFamily: font.medium, color: ui.brand }}>{e.promptLink}</Text>
      </View>
      {/* 右箭头: 和「编辑 / 删除」小胶囊的图标一样 (Feather 13 号, 石墨灰) */}
      <Feather name="chevron-right" size={iconSize[14]} color={ui.graphite} />
    </Pressable>
  );
}
