/**
 * 「真的要这样做吗」的确认 (删除文档这类收不回来的操作): 底部抽屉, 居中一张淡紫圆底的插画,
 * 一句标题 + 一句说明, 下面整宽墨黑按钮 + 一行灰字「先不删」. 不用红色: 已经确认到这一步, 不需要再吓人.
 * 出错时错误写在按钮上面, 抽屉不关, 可以再点一次.
 */

import { ActivityIndicator, Pressable, View } from "react-native";
import { Art, type ArtName } from "@/art/art";
import { font, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { tint } from "./blocks";
import { Sheet } from "./sheet";
import { T } from "./text";
import { OnTile } from "./on-tile";

export function ConfirmSheet({
  open,
  onClose,
  title,
  body,
  confirm,
  keep,
  busy,
  error,
  art = "emptyBox",
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body: string;
  confirm: string;
  keep: string;
  busy?: boolean;
  error?: string | null;
  art?: ArtName;
  onConfirm: () => void;
}) {
  return (
    <Sheet open={open} onClose={busy ? () => {} : onClose}>
      <View style={{ alignItems: "center", marginTop: space[4], paddingHorizontal: space[1] }}>
        <View style={{ width: 92, height: 92, borderRadius: radius.pill, backgroundColor: tint("lilac", 0.3), alignItems: "center", justifyContent: "center" }}>
          <OnTile>
            <Art name={art} width={70} />
          </OnTile>
        </View>
        <T variant="section" numberOfLines={2} style={{ marginTop: space[4], textAlign: "center" }}>{title}</T>
        <T variant="small" style={{ marginTop: space[1.5], ...typo[15], textAlign: "center" }}>{body}</T>
      </View>
      {error ? <T variant="small" color={ui.danger} style={{ marginTop: space[3], textAlign: "center" }}>{error}</T> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={onConfirm}
        style={({ pressed }) => ({ marginTop: error ? space[3] : space[6], height: 52, borderRadius: radius.pill, backgroundColor: ui.fill, alignItems: "center", justifyContent: "center", opacity: pressed ? pressedOpacity : 1 })}
      >
        {busy ? <ActivityIndicator color={ui.onFill} /> : <T variant="body" color={ui.onFill} style={{ fontFamily: font.medium }}>{confirm}</T>}
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} style={{ marginTop: space[1.5], paddingVertical: space[2] }}>
        <T variant="body" color={ui.graphite} style={{ textAlign: "center", ...typo[15] }}>{keep}</T>
      </Pressable>
    </Sheet>
  );
}
