/**
 * 学习报告页顶部 (品牌紫海报) 右边的插画: 一叠歪着的报告纸 + Folio.
 *   后面一张: 只有标题条 (往左歪)
 *   前面一张: 标题条 + 一行灰条 + 四根彩色柱子 (薄荷 / 天蓝 / 奶油黄 / 蜜桃) = 一份有数字的报告 (往右歪)
 *   左下角: Folio (比上次进步了是惊喜脸, 否则开心脸), 旁边两颗四角闪光
 * 纸和柱子用插画色 (ui.art), 不随深色模式变: 插画在两种模式下一样.
 */

import { View } from "react-native";
import { Art } from "@/art/art";
import { radius, ui } from "@/theme";
import { Sparkle } from "@/ui/blocks";

function Sheet({ width, rotate, bars }: { width: number; rotate: number; bars: boolean }) {
  const pad = width * 0.12;
  const bar = (height: string, color: string) => <View style={{ flex: 1, height: height as `${number}%`, borderRadius: radius.xs, backgroundColor: color }} />;
  return (
    <View
      style={{
        width,
        height: width * 1.25,
        borderRadius: width * 0.09,
        backgroundColor: "#ffffff",
        padding: pad,
        gap: width * 0.06,
        transform: [{ rotate: `${rotate}deg` }],
        shadowColor: "#2e2c45",
        shadowOpacity: 0.14,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 8 },
        elevation: 4,
      }}
    >
      <View style={{ height: width * 0.07, width: "55%", borderRadius: radius.pill, backgroundColor: ui.art.lilac }} />
      <View style={{ height: width * 0.045, width: "80%", borderRadius: radius.pill, backgroundColor: ui.art.rule }} />
      {bars && (
        <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", gap: width * 0.07 }}>
          {bar("55%", ui.art.mint)}
          {bar("90%", ui.art.sky)}
          {bar("38%", ui.art.butter)}
          {bar("70%", ui.art.peach)}
        </View>
      )}
    </View>
  );
}

export function ReportArt({ wow }: { wow: boolean }) {
  return (
    <View style={{ width: 150, height: 170 }} pointerEvents="none">
      <View style={{ position: "absolute", left: 0, top: 18 }}>
        <Sheet width={84} rotate={-12} bars={false} />
      </View>
      <View style={{ position: "absolute", left: 36, top: 0 }}>
        <Sheet width={96} rotate={7} bars />
      </View>
      <View style={{ position: "absolute", left: -18, top: 84 }}>
        <Art name={wow ? "folio_lilac_wow" : "folio_lilac_happy"} width={66} />
      </View>
      <View style={{ position: "absolute", left: 16, top: -4 }}>
        <Sparkle color="butter" size={16} />
      </View>
      <View style={{ position: "absolute", right: -6, top: -6 }}>
        <Sparkle color="sky" size={12} />
      </View>
    </View>
  );
}
