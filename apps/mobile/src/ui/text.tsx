/**
 * 文字. 和网页同一套字体 (Figtree, 中文落到系统字体), 字重只用 400 / 500; 强调换颜色不加粗.
 *   display  页面大标题 (学习 / 提问 / 模型和用量 / 这一轮的收获): 30px, 字距收紧
 *   greet    大标题下面那行灰色副标题
 *   title    卡片里的大字 (题目)
 *   section  页面里大一点的区块标题 (你自己的模型, 学习报告的每一块): 18px 中粗
 *   heading  页面里的小标题 (文档, 可以问问, 换一个知识库): 16px 中粗
 * 页面里直接用这些预设, 不再各写一遍字号.
 *   body     正文; small 说明; eyebrow 等宽大写小字 (日期, 卡片上的 01 UPLOAD)
 */

import { Text, type TextProps, type TextStyle } from "react-native";
import { font, ui } from "@/theme";
import { onTile, useOnTile } from "./on-tile";

type Variant = "display" | "greet" | "title" | "section" | "heading" | "body" | "small" | "eyebrow";

const SIZES: Record<Variant, TextStyle> = {
  display: { fontSize: 30, lineHeight: 36, fontFamily: font.regular, letterSpacing: -1 },
  greet: { fontSize: 18, lineHeight: 24, fontFamily: font.regular, letterSpacing: -0.2 },
  title: { fontSize: 21, lineHeight: 27, fontFamily: font.regular, letterSpacing: -0.4 },
  section: { fontSize: 18, lineHeight: 24, fontFamily: font.medium, letterSpacing: -0.2 },
  heading: { fontSize: 16, lineHeight: 22, fontFamily: font.medium },
  body: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  small: { fontSize: 13, lineHeight: 18, fontFamily: font.regular },
  eyebrow: { fontSize: 11, lineHeight: 15, fontFamily: font.mono, letterSpacing: 0.9, textTransform: "uppercase" },
};

const DEFAULT_COLOR: Record<Variant, string> = {
  display: ui.ink,
  greet: ui.soft,
  title: ui.ink,
  section: ui.ink,
  heading: ui.ink,
  body: ui.ink,
  small: ui.graphite,
  eyebrow: ui.graphite,
};

// 彩色方块上 (ui/on-tile.tsx): 方块两种模式都是浅色的粉彩, 字用浅色模式的颜色
const ON_TILE_COLOR: Record<Variant, string> = {
  display: onTile.ink,
  greet: onTile.soft,
  title: onTile.ink,
  section: onTile.ink,
  heading: onTile.ink,
  body: onTile.ink,
  small: onTile.graphite,
  eyebrow: onTile.graphite,
};

export function T({ variant = "body", color, style, ...rest }: TextProps & { variant?: Variant; color?: string }) {
  const tile = useOnTile();
  return <Text style={[SIZES[variant], { color: color ?? (tile ? ON_TILE_COLOR : DEFAULT_COLOR)[variant] }, style]} {...rest} />;
}

/** 文案里 *星号* 包住的词换颜色 (和网页的 Rich 同一个约定, 文案共用); 默认墨色 (灰色句子里的强调) */
export function Rich({ text, variant = "small", em = ui.ink, style }: { text: string; variant?: Variant; em?: string; style?: TextStyle }) {
  return (
    <T variant={variant} style={style}>
      {text.split(/(\*[^*]+\*)/).map((part, i) =>
        part.startsWith("*") && part.endsWith("*") ? (
          <Text key={i} style={{ color: em }}>
            {part.slice(1, -1)}
          </Text>
        ) : (
          part
        ),
      )}
    </T>
  );
}

/** 字标: a / f / 最后一个 o 彩色, 句点品牌紫 (和网页的 WordmarkLetters 一样) */
export function Wordmark({ size = 20 }: { size?: number }) {
  return (
    <Text style={{ fontSize: size, fontFamily: font.medium, letterSpacing: -0.03 * size, color: ui.ink }}>
      <Text style={{ color: ui.mark.lilac }}>a</Text>sk<Text style={{ color: ui.mark.butter }}>f</Text>oli
      <Text style={{ color: ui.mark.sky }}>o</Text>
      <Text style={{ color: ui.brand }}>.</Text>
    </Text>
  );
}
