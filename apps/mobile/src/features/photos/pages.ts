/**
 * 拍照上传的「这几页」: 一个小队列, 把每页送去识别 (app/photos.tsx 用; 状态和规则在 pages-model.ts).
 *
 * 一次最多同时识别两页: 多了手机网络和后端都吃力, 一页几秒, 两页并行已经够快.
 * 服务暂时不可用 (后端说「可以重试」) 时自动再试一次, 还不行才标成失败让用户点重试.
 */

import { isApiError } from "@askfolio/core/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { addPhotoPage } from "@/api/client";
import { toJpeg } from "./capture";
import { move, nextToRead, type Page } from "./pages-model";

export type { Page } from "./pages-model";
export { confirmable } from "./pages-model";

let seq = 0;

export function usePages(kbId: string) {
  const [pages, setPages] = useState<Page[]>([]);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const patch = useCallback((key: string, change: Partial<Page>) => {
    if (alive.current) setPages((ps) => ps.map((p) => (p.key === key ? { ...p, ...change } : p)));
  }, []);

  const read = useCallback(
    async (page: Page) => {
      const attempt = async () => addPhotoPage(kbId, await toJpeg(page.uri, page.size));
      try {
        let result;
        try {
          result = await attempt();
        } catch (e) {
          if (!(isApiError(e) && e.retryable)) throw e;
          await new Promise((r) => setTimeout(r, 2000));
          result = await attempt();
        }
        patch(page.key, { status: "done", id: result.id, text: result.text, error: undefined });
      } catch (e) {
        patch(page.key, { status: "failed", error: e });
      }
    },
    [kbId, patch],
  );

  useEffect(() => {
    const batch = nextToRead(pages);
    if (!batch.length) return;
    setPages((ps) => ps.map((p) => (batch.some((b) => b.key === p.key) ? { ...p, status: "reading" } : p)));
    batch.forEach((p) => void read(p));
  }, [pages, read]);

  return {
    pages,
    add: (photos: { uri: string; size?: { width: number; height: number } }[]) =>
      setPages((ps) => [...ps, ...photos.map((ph) => ({ key: `p${seq++}`, uri: ph.uri, size: ph.size, status: "waiting" as const, text: "" }))]),
    retry: (key: string) => patch(key, { status: "waiting", error: undefined }),
    remove: (key: string) => setPages((ps) => ps.filter((p) => p.key !== key)),
    edit: (key: string, text: string) => patch(key, { text }),
    move: (key: string, by: -1 | 1) => setPages((ps) => move(ps, key, by)),
  };
}
