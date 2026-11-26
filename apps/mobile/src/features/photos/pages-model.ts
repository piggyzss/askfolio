/**
 * 拍照上传「这几页」的纯函数 (有测试, pages-model.test.ts): 每页的状态, 下一批识别哪几页, 能不能确认, 挪顺序.
 *
 *   waiting ──▶ reading ──▶ done (识别出的文字, 用户可以改)
 *                   └──▶ failed (太糊, 没认出字, 网络断了…; 可以重试或删掉)
 */

export type PageStatus = "waiting" | "reading" | "done" | "failed";

export type Page = {
  key: string;
  /** 本机照片 (显示缩略图, 也是上传的来源) */
  uri: string;
  size?: { width: number; height: number };
  status: PageStatus;
  /** 后端草稿的 id (done 之后才有) */
  id?: string;
  /** 识别出的文字; 用户改了就是改过的 */
  text: string;
  error?: unknown;
};

export const MAX_PARALLEL = 2;

/** 下一批该开始识别的页 (按顺序, 补满到 MAX_PARALLEL 页同时在识别) */
export function nextToRead(pages: Page[]): Page[] {
  const reading = pages.filter((p) => p.status === "reading").length;
  return pages.filter((p) => p.status === "waiting").slice(0, Math.max(0, MAX_PARALLEL - reading));
}

/** 能放进知识库的页 (识别好了而且不是空的), 以及没认出来、会被跳过的页数. 还有页在排队 / 识别时不能确认 */
export function confirmable(pages: Page[]): { ready: Page[]; skipped: number; busy: boolean } {
  return {
    ready: pages.filter((p) => p.status === "done" && p.text.trim()),
    skipped: pages.filter((p) => p.status === "failed").length,
    busy: pages.some((p) => p.status === "waiting" || p.status === "reading"),
  };
}

export function move(pages: Page[], key: string, by: -1 | 1): Page[] {
  const i = pages.findIndex((p) => p.key === key);
  const j = i + by;
  if (i < 0 || j < 0 || j >= pages.length) return pages;
  const next = [...pages];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
