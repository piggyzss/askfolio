/**
 * 扫码的相机 (expo-camera). 单独放一个文件, 只在装了相机模块的 App 里才 require 它 (见 app/scan.tsx):
 * 相机是原生模块, 加它之前打包的 App 里没有, 在那些 App 里一 import 就报错.
 */

import { CameraView, useCameraPermissions } from "expo-camera";
import { View } from "react-native";
import { useT } from "@/i18n";
import { space, ui } from "@/theme";
import { Button } from "@/ui/button";
import { T } from "@/ui/text";

export function QrCamera({ onScan }: { onScan: (data: string) => void }) {
  const q = useT().mobile.qr;
  const [permission, request] = useCameraPermissions();
  if (permission?.granted) {
    return (
      <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={({ data }) => onScan(data)} />
    );
  }
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space[6], backgroundColor: ui.card }}>
      <T variant="small" style={{ textAlign: "center", fontSize: 14, lineHeight: 21 }}>{q.permission}</T>
      <View style={{ marginTop: space[4] }}>
        <Button label={q.allow} onPress={() => void request()} />
      </View>
    </View>
  );
}
