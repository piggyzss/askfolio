/**
 * 文字. 手机端定下来的规则: Inter (中文落到系统字体), 标题 400, 小字 300, 不加粗; 强调换颜色不加粗.
 */

import { Text, type TextProps, type TextStyle } from "react-native";
import { font, ui } from "@/theme";

type Variant = "display" | "title" | "section" | "body" | "small" | "tiny";

const SIZES: Record<Variant, TextStyle> = {
  display: { fontSize: 30, lineHeight: 38, fontFamily: font.regular, letterSpacing: -0.3 },
  title: { fontSize: 20, lineHeight: 26, fontFamily: font.regular, letterSpacing: -0.2 },
  section: { fontSize: 16, lineHeight: 22, fontFamily: font.regular },
  body: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  small: { fontSize: 12.5, lineHeight: 18, fontFamily: font.light },
  tiny: { fontSize: 11.5, lineHeight: 16, fontFamily: font.light },
};

export function T({ variant = "body", color, style, ...rest }: TextProps & { variant?: Variant; color?: string }) {
  const fallback = variant === "small" || variant === "tiny" ? ui.graphite : ui.text;
  return <Text style={[SIZES[variant], { color: color ?? fallback }, style]} {...rest} />;
}

/** 文案里 *星号* 包住的词用品牌紫 (和网页的 Rich 同一个约定, 文案共用) */
export function Rich({ text, variant = "body", style }: { text: string; variant?: Variant; style?: TextStyle }) {
  return (
    <T variant={variant} style={style}>
      {text.split(/(\*[^*]+\*)/).map((part, i) =>
        part.startsWith("*") && part.endsWith("*") ? (
          <Text key={i} style={{ color: ui.brand }}>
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
    <Text style={{ fontSize: size, fontFamily: font.medium, letterSpacing: -0.03 * size, color: ui.text }}>
      <Text style={{ color: "#7b68e0" }}>a</Text>sk<Text style={{ color: "#e0a422" }}>f</Text>oli
      <Text style={{ color: "#4a90e2" }}>o</Text>
      <Text style={{ color: ui.brand }}>.</Text>
    </Text>
  );
}
