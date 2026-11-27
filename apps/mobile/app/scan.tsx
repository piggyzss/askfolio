/**
 * 扫码登录网页: 四个标签页右上角的扫码图标进来 (ui/tab-header.tsx), 相机对准网页登录页上的二维码.
 * 二维码是 askfolio://qr/<id>; 扫到就换成确认页 (app/qr/[id].tsx), 扫码本身不登录.
 * 不是我们的码 (别的网址) 只提示一句, 继续扫.
 *
 * 相机是原生模块 (expo-camera): 加它之前打包的 App 里没有. 那时不 import 相机 (一 import 就报错),
 * 提示更新 App, 或者用 iPhone 自带的相机扫 (确认页不需要相机模块).
 */

import { requireOptionalNativeModule } from "expo";
import { router } from "expo-router";
import { type ComponentType, useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { qrIdOf } from "@/features/qr/link";
import { useT } from "@/i18n";
import { column, radius, space, typo, ui } from "@/theme";
import { RoundButton } from "@/ui/round-button";
import { T } from "@/ui/text";

type Camera = ComponentType<{ onScan: (data: string) => void }>;
// 相机模块是可选的原生模块 (Expo Go / 网页里没有): 有才加载, 所以只能用 require, 不能写在顶部 import
const QrCamera: Camera | null = requireOptionalNativeModule("ExpoCamera")
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("@/features/qr/camera") as { QrCamera: Camera }).QrCamera
  : null;

export default function Scan() {
  const t = useT();
  const q = t.mobile.qr;
  const insets = useSafeAreaInsets();
  const [wrong, setWrong] = useState(false);
  const done = useRef(false); // 一次扫码只跳一次 (相机一秒会报好几次同一个码)

  function onScan(data: string) {
    if (done.current) return;
    const id = qrIdOf(data);
    if (!id) return setWrong(true);
    done.current = true;
    router.replace(`/qr/${id}`);
  }

  return (
    <View style={{ flex: 1, backgroundColor: ui.paper, paddingTop: insets.top + space[2] }}>
      <View style={{ ...column, paddingHorizontal: space[5] }}>
        <RoundButton icon="x" label={t.ui.close} />
        <T variant="display" style={{ marginTop: space[4], ...typo[30] }}>{q.scanTitle}</T>
        <T variant="small" style={{ marginTop: space[1.5], ...typo[15] }}>{wrong ? q.notOurs : q.scanHint}</T>

        <View style={{ marginTop: space[6], aspectRatio: 1, borderRadius: radius.xl, overflow: "hidden", backgroundColor: ui.ink }}>
          {QrCamera ? (
            <QrCamera onScan={onScan} />
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space[6], backgroundColor: ui.card }}>
              <T variant="small" style={{ textAlign: "center", ...typo[15] }}>{q.needsUpdate}</T>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
