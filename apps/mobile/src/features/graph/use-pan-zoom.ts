/**
 * 全屏地图的双指缩放 + 单指拖动 (app/graph/map.tsx 用). 只用 React Native 自带的 PanResponder (不另装手势库: Expo Go 也能用).
 *
 *   const pz = usePanZoom({ view, center, kMin, kMax, onCommit: setView });
 *   <View {...pz.panHandlers}><Animated.View style={pz.style}>…图…</Animated.View></View>
 *   pz.zoomBy(1.5)   右下角的 + / − 按钮: 绕画面中心缩放
 *
 * 手势过程中只给整张图加一层临时变换 (Animated 的位移 + 缩放), 不重新排; 松手后 onCommit(新镜头) 让页面按新倍数重画,
 * 重画完 (useLayoutEffect) 才把临时变换清零: 中间不会有一帧「旧图 + 没有变换」跳回去. 换算和三个闪跳的原因见 pan-zoom.ts.
 *
 * PanResponder 只建一次; 它要用的最新值 (镜头、画面中心、onCommit) 都放在 ref 里, 回调里读 ref:
 * 不会读到建它那一刻的旧值 (以前用 useMemo + 关掉 hooks 依赖检查, 靠碰巧都是 ref 才没出错).
 */

import type { View } from "@askfolio/core/concept-map";
import { useLayoutEffect, useRef } from "react";
import { Animated, type GestureResponderEvent, PanResponder } from "react-native";
import { anchorOf, applyTo, compose, type GestureStart, IDENTITY, segment, type Touch, type Transform } from "./pan-zoom";

type Options = { view: View; center: Touch; kMin: number; kMax: number; onCommit: (next: View) => void };

const touchesOf = (e: GestureResponderEvent): Touch[] => e.nativeEvent.touches.map((t) => ({ x: t.pageX, y: t.pageY }));

export function usePanZoom(options: Options) {
  const opts = useRef(options);
  opts.current = options;

  const scale = useRef(new Animated.Value(1)).current;
  const shift = useRef(new Animated.ValueXY()).current;
  const done = useRef(IDENTITY); // 这次手势里已经走过的几段 (手指数变过)
  const live = useRef(IDENTITY); // 当前这一段
  const start = useRef<GestureStart | null>(null);
  const resetPending = useRef(false);

  // 页面按新镜头重画完了, 才把临时变换清零
  useLayoutEffect(() => {
    if (!resetPending.current) return;
    resetPending.current = false;
    scale.setValue(1);
    shift.setValue({ x: 0, y: 0 });
  }, [options.view, scale, shift]);

  const commit = (t: Transform) => {
    done.current = IDENTITY;
    live.current = IDENTITY;
    start.current = null;
    if (t.s === 1 && t.tx === 0 && t.ty === 0) return;
    resetPending.current = true;
    const { view, center, onCommit } = opts.current;
    onCommit(applyTo(view, t, center));
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;

  const responder = useRef(
    PanResponder.create({
      // 只在真的拖起来 / 两根手指时接手: 轻点留给图上能点的东西
      onMoveShouldSetPanResponder: (e, g) => e.nativeEvent.touches.length >= 2 || Math.abs(g.dx) + Math.abs(g.dy) > 6,
      onPanResponderGrant: (e) => {
        done.current = IDENTITY;
        live.current = IDENTITY;
        start.current = anchorOf(touchesOf(e));
      },
      onPanResponderMove: (e) => {
        const ts = touchesOf(e);
        if (!ts.length) return;
        // 手指数变了: 前一段并进「已经走过的」, 从现在的位置重新开始一段
        if (!start.current || start.current.count !== ts.length) {
          done.current = compose(done.current, live.current);
          live.current = IDENTITY;
          start.current = anchorOf(ts);
          return;
        }
        // 总倍数卡在 kMin–kMax: 这一段最多还能缩放多少
        const { view, center, kMin, kMax } = opts.current;
        const sofar = view.k * done.current.s;
        live.current = segment(start.current, ts, center, kMin / sofar, kMax / sofar);
        const t = compose(done.current, live.current);
        scale.setValue(t.s);
        shift.setValue({ x: t.tx, y: t.ty });
      },
      onPanResponderRelease: () => commitRef.current(compose(done.current, live.current)),
      onPanResponderTerminate: () => commitRef.current(compose(done.current, live.current)),
    }),
  ).current;

  return {
    panHandlers: responder.panHandlers,
    style: { flex: 1, transform: [{ translateX: shift.x }, { translateY: shift.y }, { scale }] },
    /** 绕画面中心缩放 f 倍 (倍数卡在范围里) */
    zoomBy(f: number) {
      const { view, kMin, kMax } = opts.current;
      commit({ s: Math.min(kMax / view.k, Math.max(kMin / view.k, f)), tx: 0, ty: 0 });
    },
  };
}
