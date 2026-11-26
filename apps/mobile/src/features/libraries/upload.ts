/**
 * 往一个知识库里传一个文件: 系统的文件选择器 (expo-document-picker) 选一个 → 传给后端.
 * 知识库标签 (app/(tabs)/library.tsx) 和知识库详情 (app/kb/[id].tsx) 共用; 从别的 App 分享进来的文件 (app/share.tsx) 也走 uploadFile.
 */

import { UPLOAD_MIME_TYPES } from "@askfolio/core/formats";
import { type DocumentPickerAsset, getDocumentAsync } from "expo-document-picker";
import { uploadDocument } from "@/api/client";
import { readableName } from "@/features/share/incoming";

/** 选一个文件 (选择器里只给能传的格式, 来自共用的格式表; 真正的检查在后端); 用户取消了返回 null */
async function pickFile(): Promise<DocumentPickerAsset | null> {
  const picked = await getDocumentAsync({ type: UPLOAD_MIME_TYPES, copyToCacheDirectory: true });
  return picked.canceled ? null : (picked.assets[0] ?? null);
}

/** 传一个本机文件 (uri + 名字 + 类型); 名字先还原编码 (中文变成 %E5%AE%8C... 的情况), 后端存的就是能看懂的名字 */
export async function uploadFile(kbId: string, file: { uri: string; name: string; mimeType?: string; file?: File }): Promise<void> {
  await uploadDocument(kbId, { ...file, name: readableName(file.name) });
}

async function uploadPicked(kbId: string, file: DocumentPickerAsset): Promise<void> {
  await uploadFile(kbId, { uri: file.uri, name: file.name, mimeType: file.mimeType, file: file.file });
}

/** 选一个就传; 用户取消了返回 false */
export async function pickAndUpload(kbId: string): Promise<boolean> {
  const file = await pickFile();
  if (!file) return false;
  await uploadPicked(kbId, file);
  return true;
}
