/**
 * 全对通关的彩蛋 (手机端): 一轮做完每题都对, 收获页之前整屏放一段 Folio 的动画。
 * 网页是收获页上弹一张横版卡 (apps/web/src/features/learn/components/summary.tsx); 手机用竖版动图铺满整屏:
 *
 *   1. 动图从屏幕中间一个小圆「冲出来」, 圆越撑越大直到铺满整屏 (0.55 秒)
 *   2. 同时彩纸从中间往四周喷出去, 再往下落
 *   3. 上面的天空里浮出「10 / 10 · 节名」「全对通关！」和这一段配的一句话; 最后底部出现整宽胶囊「看看这一轮的收获」
 *   点按钮 (或安卓返回键): 整层淡出, 露出收获页。
 *
 * 动图是 assets/celebrate/*.gif, 竖版 (和手机屏幕一样的比例), 上面留了一段天空放字、下面一段地面放按钮;
 * 由 scripts/celebrate/build.cjs 生成, 场景列表在 @askfolio/core/learn 的 CELEBRATIONS。
 * 动图画的是固定的浅色场景 (深色模式也一样), 字和按钮用浅色模式的颜色 (OnTile); 迪斯科是夜里, 字和按钮反过来用白色。
 * 时长和曲线从 ui/motion.tsx 拿; 系统打开了「减弱动态效果」时不冲出来、不喷彩纸, 直接显示。
 */

import { type Celebration } from "@askfolio/core/learn";
import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Image, type ImageSourcePropType, Modal, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/i18n";
import { space, ui } from "@/theme";
import { Button } from "@/ui/button";
import { Appear, motion, usePresence, useReducedMotion } from "@/ui/motion";
import { OnTile, onTile } from "@/ui/on-tile";
import { T } from "@/ui/text";
import beach from "../../../assets/celebrate/beach.gif";
import disco from "../../../assets/celebrate/disco.gif";
import hula from "../../../assets/celebrate/hula.gif";
import icecream from "../../../assets/celebrate/icecream.gif";
import pool from "../../../assets/celebrate/pool.gif";

const GIFS: Record<Celebration, ImageSourcePropType> = { hula, beach, disco, pool, icecream };
/** 背景是深色的场景: 字和按钮用白色 */
const NIGHT: ReadonlySet<Celebration> = new Set(["disco"]);
const A = ui.art;
const CONFETTI_COLORS = [A.butter, A.peach, A.mint, A.sky, A.lilac, A.coral, "#ffffff"];

export function Celebrate({ scene, total, name, onDone }: { scene: Celebration | null; total: number; name: string; onDone: () => void }) {
  const t = useT().learn.celebrate;
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // 整层: 出来时直接在, 关的时候淡出 (usePresence 播完才卸掉 Modal)
  const { mounted, progress } = usePresence(scene !== null);
  // 关的时候 scene 已经是 null, 淡出这一小会儿还要画着刚才那一段
  const shown = useRef<Celebration | null>(null);
  if (scene) shown.current = scene;
  const current = scene ?? shown.current;

  const burst = useRef(new Animated.Value(still ? 1 : 0)).current;
  const confetti = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => {
        const angle = (i / 34) * Math.PI * 2 + (i % 3) * 0.17;
        const dist = 140 + ((i * 53) % 130);
        return { v: new Animated.Value(0), dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist * 0.85, spin: (i % 2 ? 1 : -1) * (240 + ((i * 37) % 300)), color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], round: i % 4 === 0 };
      }),
    [],
  );

  useEffect(() => {
    if (!scene || still) return;
    burst.setValue(0);
    confetti.forEach((c) => c.v.setValue(0));
    const anim = Animated.parallel([
      Animated.timing(burst, { toValue: 1, duration: 550, easing: motion.ease, useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(140),
        Animated.stagger(10, confetti.map((c) => Animated.timing(c.v, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: true }))),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [scene, still, burst, confetti]);

  if (!mounted || !current) return null;
  // 圆的直径 = 屏幕对角线: 撑满时四个角都盖住
  const D = Math.hypot(width, height);
  const night = NIGHT.has(current);
  const ink = night ? "#ffffff" : onTile.ink;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onDone}>
      <OnTile>
        <Animated.View style={{ flex: 1, opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }) }}>
          {/* 1. 竖版动图铺满整屏, 从中间一个小圆冲出来 (圆和里面的画一起放大) */}
          <Animated.View
            style={{
              position: "absolute",
              left: (width - D) / 2,
              top: (height - D) / 2,
              width: D,
              height: D,
              borderRadius: D / 2,
              overflow: "hidden",
              transform: [{ scale: burst }],
            }}
          >
            <Image
              source={GIFS[current]}
              accessibilityLabel={t.alt}
              resizeMode="cover"
              style={{ position: "absolute", left: (D - width) / 2, top: (D - height) / 2, width, height }}
            />
          </Animated.View>

          {/* 2. 彩纸: 从中间喷出去, 后半段往下落, 最后淡掉 */}
          {!still &&
            confetti.map((c, i) => (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: width / 2 - 5,
                  top: height * 0.5,
                  width: c.round ? 9 : 12,
                  height: c.round ? 9 : 6,
                  borderRadius: c.round ? 4.5 : 1.5,
                  backgroundColor: c.color,
                  opacity: c.v.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }),
                  transform: [
                    { translateX: c.v.interpolate({ inputRange: [0, 1], outputRange: [0, c.dx * 1.3] }) },
                    { translateY: c.v.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, c.dy, c.dy + 300] }) },
                    { rotate: c.v.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${c.spin}deg`] }) },
                  ],
                }}
              />
            ))}

          {/* 3. 上面的天空里放字 (动图在这一段只有天空, 没有主角) */}
          <Appear delay={still ? 0 : 420} style={{ position: "absolute", top: insets.top + height * 0.06, left: 28, right: 28, alignItems: "center" }}>
            <T variant="eyebrow" color={ink} style={{ opacity: 0.7 }}>{t.score(total, name)}</T>
            <T variant="display" color={ink} style={{ marginTop: space[2], fontSize: 38, lineHeight: 44, textAlign: "center" }}>{t.title}</T>
            <T variant="body" color={ink} style={{ marginTop: space[2], textAlign: "center", opacity: 0.8 }}>{t.lines[current]}</T>
          </Appear>

          {/* 底部按钮 (压在动图的地面上) */}
          <Appear delay={still ? 0 : 800} style={{ position: "absolute", left: 24, right: 24, bottom: insets.bottom + 20 }}>
            <View style={{ alignSelf: "stretch" }}>
              <Button label={t.cta} variant={night ? "light" : "primary"} height={54} onPress={onDone} />
            </View>
          </Appear>
        </Animated.View>
      </OnTile>
    </Modal>
  );
}
