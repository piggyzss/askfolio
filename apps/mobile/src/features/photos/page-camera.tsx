/**
 * 拍书页的相机 (拍照上传「扫描页面」): 盖满整屏, **只有按快门才拍** (2026-11-27 换掉了系统的文档扫描:
 * 苹果的扫描界面默认画面一稳就自动拍, 作者说根本来不及准备好, 而且这个行为改不了).
 *
 *   上面   左边关闭 (×); 右边「完成 (n)」, 一页都没拍时不能点
 *   中间   取景
 *   下面   拍好的页排成一排缩略图 (点一张删掉) + 白色大快门; 第一页之前在快门上面一行提示
 * 每拍一张, 画面闪一下白 (知道拍到了). 拍满 limit 张快门变灰.
 * 不做系统扫描那样的找纸边、拉正: 照片里带一点桌面不影响识别文字 (识别是整张照片交给模型).
 *
 * 相机是原生模块 (expo-camera), 只在装了它的 App 里才 require 这个文件 (见 capture.ts).
 * 取景框和相机界面一样永远是黑底白字, 不跟深浅色主题走.
 */

import { Feather } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef, useState } from "react";
import { Animated, Image, Linking, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, pressedOpacity, radius, space, typo } from "@/theme";
import { Button } from "@/ui/button";

const BLACK = "#000000";
const WHITE = "#ffffff";
const SHUTTER = 72;
const THUMB = 52;

export type Shot = { uri: string; width: number; height: number };

export function PageCamera({ open, limit, onClose, onDone }: { open: boolean; limit: number; onClose: () => void; onDone: (shots: Shot[]) => void }) {
  return (
    <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      {open && <Body limit={limit} onClose={onClose} onDone={onDone} />}
    </Modal>
  );
}

function Body({ limit, onClose, onDone }: { limit: number; onClose: () => void; onDone: (shots: Shot[]) => void }) {
  const c = useT().mobile.photos.camera;
  const insets = useSafeAreaInsets();
  const [permission, request] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [taking, setTaking] = useState(false);
  const flash = useRef(new Animated.Value(0)).current;
  const full = shots.length >= limit;

  async function shoot() {
    if (!camera.current || taking || full) return;
    setTaking(true);
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: 250, useNativeDriver: true }).start();
    try {
      const pic = await camera.current.takePictureAsync({ quality: 0.85 });
      if (pic) setShots((s) => [...s, { uri: pic.uri, width: pic.width, height: pic.height }]);
    } finally {
      setTaking(false);
    }
  }

  const close = (
    <Pressable accessibilityRole="button" accessibilityLabel={c.close} hitSlop={12} onPress={onClose} style={({ pressed }) => ({ opacity: pressed ? pressedOpacity : 1 })}>
      <Feather name="x" size={iconSize[20]} color={WHITE} />
    </Pressable>
  );

  if (!permission?.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: BLACK, paddingTop: insets.top + space[3], paddingHorizontal: space[5] }}>
        {close}
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space[4] }}>
          <Text style={{ ...typo[15], fontFamily: font.regular, color: WHITE, textAlign: "center" }}>{c.permission}</Text>
          {/* 第一次: 系统弹窗问; 拒绝过: 系统不会再弹, 改成去「设置」里打开 */}
          {permission && !permission.canAskAgain ? (
            <Button label={c.openSettings} onPress={() => void Linking.openSettings()} />
          ) : (
            <Button label={c.allow} onPress={() => void request()} />
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: BLACK }}>
      <View style={{ paddingTop: insets.top + space[3], paddingHorizontal: space[5], paddingBottom: space[3], flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {close}
        <Pressable
          accessibilityRole="button"
          disabled={shots.length === 0}
          onPress={() => onDone(shots)}
          style={({ pressed }) => ({ opacity: shots.length === 0 ? alphas[45] : pressed ? pressedOpacity : 1, paddingVertical: space[1.5], paddingHorizontal: space[4], borderRadius: radius.pill, backgroundColor: WHITE })}
        >
          <Text style={{ ...typo[15], fontFamily: font.medium, color: BLACK }}>{c.done(shots.length)}</Text>
        </Pressable>
      </View>

      <View style={{ flex: 1 }}>
        <CameraView ref={camera} style={{ flex: 1 }} facing="back" />
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: WHITE, opacity: flash }} />
      </View>

      <View style={{ paddingTop: space[3], paddingBottom: insets.bottom + space[4], gap: space[3] }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space[5], gap: space[2], minHeight: THUMB }}>
          {shots.map((s, i) => (
            <Pressable key={s.uri} accessibilityRole="button" accessibilityLabel={c.removeShot(i + 1)} onPress={() => setShots((all) => all.filter((x) => x.uri !== s.uri))}>
              <Image source={{ uri: s.uri }} style={{ width: THUMB, height: THUMB, borderRadius: radius.sm }} />
              <View style={{ position: "absolute", top: space[0.5], right: space[0.5], borderRadius: radius.pill, backgroundColor: alpha(BLACK, alphas[60]), padding: space[0.5] }}>
                <Feather name="x" size={iconSize[10]} color={WHITE} />
              </View>
            </Pressable>
          ))}
        </ScrollView>
        <Text style={{ ...typo[13], fontFamily: font.regular, color: alpha(WHITE, alphas[75]), textAlign: "center" }}>
          {full ? c.full(limit) : shots.length === 0 ? c.hint : c.tapToRemove}
        </Text>
        <View style={{ alignItems: "center" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={c.shutter}
            disabled={taking || full}
            onPress={() => void shoot()}
            style={({ pressed }) => ({
              width: SHUTTER,
              height: SHUTTER,
              borderRadius: radius.pill,
              borderWidth: border.selected * 2,
              borderColor: WHITE,
              alignItems: "center",
              justifyContent: "center",
              opacity: full ? alphas[30] : pressed ? pressedOpacity : 1,
            })}
          >
            <View style={{ width: SHUTTER - space[3], height: SHUTTER - space[3], borderRadius: radius.pill, backgroundColor: WHITE }} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
