/**
 * 知识库页的三个标签 (Documents › Ask › Learn), 以及 "上次停在哪个标签" 怎么记.
 *
 * 每个知识库单独记, 存在 cookie 里: 页面 (服务端) 读它, 直接渲染那个标签, 打开时不会先闪一下默认标签.
 * cookie 的 path 是这个知识库自己的地址 (/kb/<id>): 名字都一样, 但每个知识库各有一份,
 * 而且只在打开这个知识库时才带上, 不会随着知识库变多, 每个请求都背一串 cookie.
 *
 * 放在 lib: 页面 (服务端) 和标签栏 (客户端) 都要用; 不能放在 "use client" 的文件里给服务端用.
 */

export const KB_TABS = ["documents", "ask", "learn"] as const;
export type KbTab = (typeof KB_TABS)[number];

export const KB_TAB_COOKIE = "askfolio-kb-tab";

function isKbTab(value: string | undefined): value is KbTab {
  return (KB_TABS as readonly string[]).includes(value ?? "");
}

/**
 * 打开哪个标签: 地址里的 ?tab= (分享的链接) → 上次停在的标签 → 第一次来: 空知识库先上传, 有文档就去提问
 */
export function resolveKbTab(param: string | undefined, remembered: string | undefined, empty: boolean): KbTab {
  if (isKbTab(param)) return param;
  if (isKbTab(remembered)) return remembered;
  return empty ? "documents" : "ask";
}

/** 浏览器里记下当前标签 (客户端调用) */
export function rememberKbTab(kbPath: string, tab: KbTab) {
  document.cookie = `${KB_TAB_COOKIE}=${tab}; path=${kbPath}; max-age=31536000; samesite=lax`;
}

/**
 * 这个知识库进过 Ask 没有: 没进过, Documents 列表上方会提示 "可以提问了" (features/documents/components/ask-nudge.tsx).
 * 记在 localStorage (只是提示, 换浏览器再提示一次没关系); 隐私模式等读写失败时当作 "进过", 不提示
 */
const ASK_VISITED_KEY = (kbId: string) => `askfolio-kb-ask-visited:${kbId}`;

export function markAskVisited(kbId: string) {
  try {
    localStorage.setItem(ASK_VISITED_KEY(kbId), "1");
  } catch {}
}

export function hasVisitedAsk(kbId: string): boolean {
  try {
    return localStorage.getItem(ASK_VISITED_KEY(kbId)) === "1";
  } catch {
    return true;
  }
}
