/**
 * 拍照上传的「拿到照片」这一步 (docs/ideas/rag/photo-upload.md):
 *   扫描    系统自带的文档扫描 (iOS VisionKit / 安卓 ML Kit): 自动找纸的边、拉正、可以连拍好几页. 首选
 *   相册    已经拍好的照片 (可以多选)
 * 两种拿到的都统一成 JPEG、长边不超过 2000 像素 (iOS 相册里的 HEIC 也在这里转掉), 后端再处理一遍 (不信客户端).
 *
 * 文档扫描是原生模块 (react-native-document-scanner-plugin): Expo Go 里没有, 而且这个包一 import 就会因为
 * 找不到模块直接报错. 所以先问系统有没有这个模块, 有了才 require (和麦克风 ui/mic.tsx 一样的做法).
 */

import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { Image, TurboModuleRegistry } from "react-native";

const MAX_EDGE = 2000;

type Scanner = typeof import("react-native-document-scanner-plugin").default;

function loadScanner(): Scanner | null {
  try {
    if (!TurboModuleRegistry.get("DocumentScanner")) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require("react-native-document-scanner-plugin") as typeof import("react-native-document-scanner-plugin")).default;
  } catch {
    return null;
  }
}

const scanner = loadScanner();

/** 这个 App 里能不能用文档扫描 (Expo Go、旧版本的开发版里没有: 只给「从相册选」) */
export const scanAvailable = scanner !== null;

/** 扫描几页; 用户取消了返回 [] */
export async function scanPages(): Promise<string[]> {
  if (!scanner) return [];
  const result = await scanner.scanDocument({ croppedImageQuality: 85 });
  return result.status === "cancel" ? [] : (result.scannedImages ?? []);
}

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
