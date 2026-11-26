/**
 * 文档详情「预览」里直接显示 PDF (不用再点「打开 PDF」):
 *   iOS     WebView (系统的网页视图) 自己就能显示 PDF: 能翻页、双指放大; 带登录令牌直接取原文件 (/documents/{id}/file)
 *   安卓    系统的 WebView 不能显示 PDF, 还是一块「打开 PDF」交给系统 (preview.ts); 以后打了开发版换成原生的 PDF 组件, 两端统一
 * 取不到 / 显示不了 (网络断了、令牌过期) 就退回「打开 PDF」那一块 (fallback).
 */

import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { WebView } from "react-native-webview";
import { documentFileRequest } from "@/api/client";
import { space, ui } from "@/theme";

export const inlinePdf = Platform.OS === "ios";

export function PdfView({ docId, fallback }: { docId: string; fallback: ReactNode }) {
  const [source, setSource] = useState<{ uri: string; headers: Record<string, string> } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    documentFileRequest(docId)
      .then(({ url, headers }) => setSource({ uri: url, headers }))
      .catch(() => setFailed(true));
  }, [docId]);

  if (failed) return <>{fallback}</>;
  return (
    <View style={{ flex: 1, backgroundColor: ui.card }}>
      {source ? (
        <WebView
          source={source}
          originWhitelist={["*"]}
          startInLoadingState
          renderLoading={() => <ActivityIndicator style={{ position: "absolute", top: 40, alignSelf: "center" }} color={ui.brand} />}
          onError={() => setFailed(true)}
          onHttpError={() => setFailed(true)}
          style={{ flex: 1, backgroundColor: ui.card }}
        />
      ) : (
        <ActivityIndicator style={{ marginTop: space[10] }} color={ui.brand} />
      )}
    </View>
  );
}
