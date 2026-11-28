/**
 * 拍照上传的「拿到照片」这一步 (docs/ideas/rag/photo-upload.md):
 *   拍照    我们自己的拍照页 (page-camera.tsx): 只有按快门才拍, 可以连拍好几页. 首选
 *   相册    已经拍好的照片 (可以多选)
 * 两种拿到的都统一成 JPEG、长边不超过 2000 像素 (iOS 相册里的 HEIC 也在这里转掉), 后端再处理一遍 (不信客户端).
 *
 * 2026-11-27 以前「拍照」用的是系统的文档扫描 (react-native-document-scanner-plugin: iOS VisionKit / 安卓 ML Kit),
 * 会自动找纸边、拉正, 但 iOS 上画面一稳就自动拍, 改不成默认手动, 作者说来不及准备, 换成了自己的拍照页.
 *
 * 相机是原生模块 (expo-camera): Expo Go 和加它之前打包的 App 里没有, 一 import 就报错.
 * 所以先问系统有没有这个模块, 有了才 require (和扫码登录 app/scan.tsx 一样的做法).
 */

import { requireOptionalNativeModule } from "expo";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import type { ComponentType } from "react";
import { Image } from "react-native";
import type { Shot } from "./page-camera";

const MAX_EDGE = 2000;

type CameraProps = { open: boolean; limit: number; onClose: () => void; onDone: (shots: Shot[]) => void };

/** 拍书页的相机; 这个 App 里没有相机模块时是 null (只给「从相册选」) */
export const PageCamera: ComponentType<CameraProps> | null = requireOptionalNativeModule("ExpoCamera")
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("./page-camera") as { PageCamera: ComponentType<CameraProps> }).PageCamera
  : null;

/** 这个 App 里能不能拍照 */
export const scanAvailable = PageCamera !== null;

/** 从相册选几张; 取消了返回 [] (只要尺寸, 用来决定要不要缩) */
export async function pickPhotos(limit: number): Promise<{ uri: string; width: number; height: number }[]> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: limit, quality: 1 });
  return picked.canceled ? [] : picked.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

/** 统一成 JPEG, 长边不超过 2000 (比它小的不放大). 不知道宽高就先问一下 */
export async function toJpeg(uri: string, size?: { width: number; height: number }): Promise<string> {
  const { width, height } = size ?? (await Image.getSize(uri));
  const long = Math.max(width, height);
  const resize = long <= MAX_EDGE ? [] : [{ resize: width >= height ? { width: MAX_EDGE } : { height: MAX_EDGE } }];
  const out = await manipulateAsync(uri, resize, { compress: 0.8, format: SaveFormat.JPEG });
  return out.uri;
}
