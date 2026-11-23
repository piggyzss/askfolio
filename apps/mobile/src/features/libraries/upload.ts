/**
 * 往一个知识库里传一个文件: 系统的文件选择器 (expo-document-picker) 选一个 → 传给后端.
 * 书架 (app/(tabs)/library.tsx) 和知识库详情 (app/kb/[id].tsx) 共用.
 */

import { UPLOAD_MIME_TYPES } from "@askfolio/core/formats";
import { type DocumentPickerAsset, getDocumentAsync } from "expo-document-picker";
import { uploadDocument } from "@/api/client";

/** 选一个文件 (选择器里只给能传的格式, 来自共用的格式表; 真正的检查在后端); 用户取消了返回 null */
async function pickFile(): Promise<DocumentPickerAsset | null> {
  const picked = await getDocumentAsync({ type: UPLOAD_MIME_TYPES, copyToCacheDirectory: true });
  return picked.canceled ? null : (picked.assets[0] ?? null);
}

/** 编码过的名字 (%E5%AE%8C...) 还原; 不是合法的编码就原样返回 */
function readableName(name: string): string {
  if (!/%[0-9A-Fa-f]{2}/.test(name)) return name;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

async function uploadPicked(kbId: string, file: DocumentPickerAsset): Promise<void> {
  // iOS 的选择器有时给的是编码过的名字 (中文变成 %E5%AE%8C...): 先还原再传, 后端存的就是能看懂的名字
  await uploadDocument(kbId, { uri: file.uri, name: readableName(file.name), mimeType: file.mimeType, file: file.file });
}

/** 选一个就传; 用户取消了返回 false */
export async function pickAndUpload(kbId: string): Promise<boolean> {
  const file = await pickFile();
  if (!file) return false;
  await uploadPicked(kbId, file);
  return true;
}
