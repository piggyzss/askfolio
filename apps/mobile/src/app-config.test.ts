/**
 * 打包配置守门: iOS 的权限说明 (Info.plist 里的 NS…UsageDescription) 一条都不能少, 少了苹果直接拒收上传的包
 * (2026-11-28 构建版本 5 被拒: ITMS-90683, 缺相机和麦克风的说明).
 *
 * 那次的原因: 插件选项写成 false 的意思是「把这条说明删掉」, 而且插件改 Info.plist 是从后往前执行的 (列表里越靠前越晚执行),
 * expo-image-picker 的 cameraPermission: false、expo-camera 的 microphonePermission: false 把别的插件写好的说明又删了;
 * 以前是被删掉的文档扫描插件把相机说明写回来, 它一换掉就露馅了.
 * 规则: App 用到的权限 (相机: 扫码、拍书页; 麦克风: 语音作答; 语音识别; 相册), 任何插件都不许设成 false, 一律写同一句说明.
 * 真正生成出来的结果可以这样看: npx expo config --type introspect --json, 看 ios.infoPlist.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type Plugin = string | [string, Record<string, unknown>];
const config = JSON.parse(readFileSync(join(__dirname, "..", "app.json"), "utf8")) as {
  expo: { ios: { infoPlist: Record<string, unknown> }; plugins: Plugin[] };
};

// App 真的会用到的权限: 插件选项名 → Info.plist 里的键
const USED = {
  cameraPermission: "NSCameraUsageDescription",
  microphonePermission: "NSMicrophoneUsageDescription",
  speechRecognitionPermission: "NSSpeechRecognitionUsageDescription",
  photosPermission: "NSPhotoLibraryUsageDescription",
} as const;

describe("iOS 权限说明", () => {
  it("没有插件把 App 用到的权限说明设成 false (false = 删掉这条, 会让苹果拒收)", () => {
    const offenders = config.expo.plugins.flatMap((p) => {
      if (typeof p === "string") return [];
      const [name, options] = p;
      return Object.keys(USED)
        .filter((key) => options[key] === false)
        .map((key) => `${name}.${key}`);
    });
    expect(offenders).toEqual([]);
  });

  it("麦克风和语音识别的说明也直接写在 ios.infoPlist 里 (不只靠插件)", () => {
    expect(config.expo.ios.infoPlist.NSMicrophoneUsageDescription).toEqual(expect.any(String));
    expect(config.expo.ios.infoPlist.NSSpeechRecognitionUsageDescription).toEqual(expect.any(String));
  });
});
