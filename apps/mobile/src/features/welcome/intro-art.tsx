/**
 * 介绍页三页的头图 (「出血大图形」, 只给介绍页和开屏用; 别的地方用网页那套插画):
 *   上半屏整块颜色 (黄 / 蓝 / 紫), 主体画得很大、冲出屏幕边缘被裁掉; Folio 和网页插画是同一个形象 (小眼睛, 粉红脸蛋, 微笑).
 *   0 上传: 文件夹 (后片深紫, 前片淡紫, 上面白色上传按钮), 后面插着 DOC / MD / PDF 文件块, 黄色 Folio 从里面探头
 *   1 提问: 白色回答卡从左边冲出来 (一行深紫标题 + 两行浅色 + 小小的黄色出处角标 1, 紧跟在第三行后面), Folio 在右下角
 *   2 练习: 蓝卡垫在后面, 白色题卡 (三个选项, 中间那个薄荷绿打勾), Folio 在左下, 黄色星星奖章
 * 画布 300 × 360, 用 slice 铺满调用方给的区域 (宽高比不同时裁掉边缘, 不留白).
 */

import Svg, { Circle, G, Path, Rect, Text } from "react-native-svg";
import { ArtGroup, folio, type FolioColor, type FolioMood } from "@/art/art";
import { font, mix, ui } from "@/theme";

const A = ui.art;
const tint = (c: string, t: number) => mix(c, "#ffffff", 1 - t);
const shade = (c: string, t: number) => mix(c, "#2a2350", 1 - t);

/** 每页的底色 (插画色往白里调 15%) */
export const INTRO_BG = [tint(A.butter, 0.15), tint(A.sky, 0.15), tint(A.lilac, 0.15)] as const;

/**
 * Folio: 就是网页插画的那一只 (apps/web/src/components/illustrations/parts.tsx, 由 pnpm gen:art 生成), 不在这里另画.
 * 它自己的画布是 84 × 100, 中心在 (42, 48); (x, y) 是它在大图里的中心.
 */
export function Folio({ x, y, s, color = "lilac", rot = 0, mood = "happy" }: { x: number; y: number; s: number; color?: FolioColor; rot?: number; mood?: FolioMood }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot}) scale(${s}) translate(-42 -48)`}>
      <ArtGroup name={folio(color, mood)} />
    </G>
  );
}

/** 胖胖的四角星 (开屏和介绍页共用) */
export function Star({ x, y, r, c, rot = 0 }: { x: number; y: number; r: number; c: string; rot?: number }) {
  return (
    <Path
      transform={`translate(${x} ${y}) rotate(${rot}) scale(${r})`}
      d="M0-1C.2-.3.3-.2 1 0 .3.2.2.3 0 1-.2.3-.3.2-1 0-.3-.2-.2-.3 0-1Z"
      fill={c}
      stroke={c}
      strokeWidth={0.12}
      strokeLinejoin="round"
    />
  );
}

/** 文件块: 圆角方块 + 右上折角 + 扩展名 */
function File({ x, y, rot, label, c, s }: { x: number; y: number; rot: number; label: string; c: string; s: number }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <Rect x={-22} y={-27} width={44} height={54} rx={10} fill={c} />
      <Path d="M8 -27H12A10 10 0 0 1 22 -17V-13H14Q8 -13 8 -19Z" fill={shade(c, 0.14)} />
      <Text y={9} textAnchor="middle" fontSize={12.5} fontFamily={font.mono} fill={A.ink} fillOpacity={0.85}>
        {label}
      </Text>
    </G>
  );
}

function Upload() {
  return (
    <>
      {/* DOC 插在文件夹最左边, 下半截被后片挡住 */}
      <File x={46} y={150} rot={-14} label="DOC" c={A.sky} s={1.45} />
      <Rect x={-30} y={170} width={260} height={190} rx={30} fill={A.lilacDeep} transform="rotate(-8 100 260)" />
      <File x={226} y={96} rot={18} label="PDF" c={A.peach} s={1.9} />
      <File x={104} y={104} rot={-10} label="MD" c="#ffffff" s={1.5} />
      <Folio x={170} y={200} s={1.35} color="butter" rot={12} mood="wow" />
      <Rect x={-40} y={236} width={310} height={200} rx={34} fill={A.lilac} transform="rotate(-8 100 300)" />
      <G transform="translate(110 292) rotate(-8)">
        <Circle r={30} fill="#fff" />
        <Path d="M0 15V-13M-12 -1 0 -13 12 -1" stroke={A.lilacDeep} strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </G>
      <Star x={40} y={60} r={22} c="#fff" rot={10} />
    </>
  );
}

function Ask() {
  const line = tint(A.sky, 0.4);
  return (
    <>
      <Path d="M-20 70H250A30 30 0 0 1 280 100V210A30 30 0 0 1 250 240H90L50 290L58 240H-20Z" fill="#fff" />
      <Rect x={20} y={104} width={150} height={20} rx={10} fill={A.lilacDeep} />
      <Rect x={20} y={140} width={210} height={16} rx={8} fill={line} />
      <Rect x={20} y={172} width={110} height={16} rx={8} fill={line} />
      <Circle cx={152} cy={180} r={15} fill={A.butter} />
      <Text x={152} y={185.5} textAnchor="middle" fontSize={15} fontFamily={font.mono} fill={A.ink}>
        1
      </Text>
      <Folio x={232} y={306} s={1.45} rot={10} />
      <Star x={250} y={40} r={18} c={A.butter} rot={12} />
    </>
  );
}

function Practice() {
  const option = tint(A.lilac, 0.65);
  return (
    <>
      <Rect x={120} y={40} width={190} height={240} rx={30} fill={A.sky} transform="rotate(14 210 160)" />
      <G transform="rotate(-8 120 200)">
        <Rect x={30} y={70} width={190} height={260} rx={30} fill="#fff" />
        <Rect x={56} y={100} width={80} height={16} rx={8} fill={A.peach} />
        <Rect x={56} y={140} width={138} height={36} rx={18} fill={option} />
        <Rect x={56} y={188} width={138} height={36} rx={18} fill={A.mint} />
        <Circle cx={76} cy={206} r={11} fill="#fff" />
        <Path d="M70.5 206l4 4 8-8" stroke={A.ink} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Rect x={56} y={236} width={138} height={36} rx={18} fill={option} />
      </G>
      <Folio x={46} y={298} s={1.2} rot={-12} />
      <G transform="translate(250 270)">
        <Circle r={34} fill={A.butter} />
        <Star x={0} y={0} r={20} c="#fff" />
      </G>
    </>
  );
}

const SCENES = [Upload, Ask, Practice] as const;

export function IntroArt({ page, width, height }: { page: 0 | 1 | 2; width: number; height: number }) {
  const Scene = SCENES[page];
  return (
    <Svg width={width} height={height} viewBox="0 0 300 360" preserveAspectRatio="xMidYMax slice">
      <Rect x={-200} y={-400} width={700} height={800} fill={INTRO_BG[page]} />
      <Scene />
    </Svg>
  );
}

/** 登录页的头图: 淡紫底, 后面错开一块蓝、一块黄, 中间一只大 Folio (和「上色下纸」开屏同一种画面). 画布 300 × 300 */
export function LoginArt({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 300 300" preserveAspectRatio="xMidYMax slice">
      <Rect x={-200} y={-400} width={700} height={800} fill={INTRO_BG[2]} />
      <Rect x={170} y={70} width={200} height={240} rx={30} fill={A.sky} transform="rotate(14 270 190)" />
      <Rect x={-80} y={190} width={220} height={180} rx={30} fill={A.butter} transform="rotate(-10 30 280)" />
      <Folio x={150} y={210} s={1.9} rot={-6} />
      <Star x={54} y={70} r={16} c="#fff" rot={10} />
      <Star x={252} y={46} r={10} c={A.butter} />
    </Svg>
  );
}

/** 手机号登录页的头图: 淡紫底 + 蓝块黄块, Folio 旁边一个「验证码」气泡 (三个点已填, 一个空着). 画布 390 × 250 */
export function PhoneArt({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 390 250" preserveAspectRatio="xMidYMax slice">
      <Rect x={-200} y={-400} width={800} height={700} fill={INTRO_BG[2]} />
      <Rect x={250} y={40} width={200} height={220} rx={30} fill={A.sky} transform="rotate(14 350 150)" />
      <Rect x={-60} y={150} width={200} height={150} rx={30} fill={A.butter} transform="rotate(-10 40 225)" />
      <Folio x={196} y={196} s={1.3} rot={-6} />
      <Rect x={236} y={70} width={110} height={44} rx={22} fill="#fff" />
      <Path d="M254 110L244 126L266 112Z" fill="#fff" />
      {[0, 1, 2, 3].map((i) => (
        <Rect key={i} x={254 + i * 20} y={86} width={12} height={12} rx={6} fill={A.lilacDeep} fillOpacity={i < 3 ? 1 : 0.25} />
      ))}
      <Star x={128} y={58} r={13} c="#fff" rot={10} />
    </Svg>
  );
}
