/**
 * 用系统自带的预览打开原文件 (iOS 的「快速查看」, 安卓交给能打开它的 App): 文档详情里 PDF 的「预览」.
 * 先把原文件下载到本机缓存 (带登录令牌), 再交给系统. 同一份文档再开一次覆盖下载, 不会越积越多.
 * 打不开 (系统不支持, 网络断了) 返回 false, 页面上提示一句.
 */

import { Directory, File, Paths } from "expo-file-system";
import { documentFileRequest } from "@/api/client";

export async function previewOriginal(docId: string, filename: string, mimeType: string): Promise<boolean> {
  try {
    const dir = new Directory(Paths.cache, "documents");
    if (!dir.exists) dir.create({ intermediates: true });
    const { url, headers } = await documentFileRequest(docId);
    const safe = filename.replace(/[/\\:]/g, "_") || "document.pdf";
    const file = await File.downloadFileAsync(url, new File(dir, `${docId}-${safe}`), { headers, idempotent: true });
    await File.preview(file, { title: filename, mimeType });
    return true;
  } catch {
    return false;
  }
}
