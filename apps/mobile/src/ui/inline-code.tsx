/**
 * 正文里的一小段 `代码` (回答、文档预览共用).
 * 文字的底色会撑满整行的行高 (正文行高放宽到 26, 灰底就成了高高的一块), 字号档位又自带行高 (会把整行压矮).
 * 所以: 短的 (一个名字、一个属性, 不超过 24 个字) 做成嵌在文字里的小块 (View): 灰底只有字那么高, 圆角, 不会被拆开;
 * 长的 (一整串) 小块放不下又不能折行, 就不加底色, 只换成等宽字 + 稍淡的墨色. 两种都只设字号, 行高跟着正文走.
 */

import { Text, View } from "react-native";
import { alpha, alphas, font, radius, space, typo, ui } from "@/theme";

const SHORT = 24;
const SIZE = typo[13].fontSize;

export function InlineCode({ text }: { text: string }) {
  if (text.length > SHORT || text.includes("\n")) {
    return <Text style={{ fontFamily: font.mono, fontSize: SIZE, color: alpha(ui.ink, alphas[75]) }}>{text}</Text>;
  }
  return (
    // 文字里嵌的小块底边对着基线: 往下挪一点, 里面的字和两边的字在同一条基线上
    <View style={{ height: 20, paddingHorizontal: space[1], borderRadius: radius.xs, backgroundColor: alpha(ui.ink, alphas[8]), justifyContent: "center", transform: [{ translateY: 4 }] }}>
      <Text style={{ fontFamily: font.mono, ...typo[13], color: ui.ink }}>{text}</Text>
    </View>
  );
}
