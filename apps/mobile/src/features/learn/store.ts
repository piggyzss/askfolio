/**
 * 学习模块自己的数据: 每个知识库一份学习总览 (掌握几节、下一节、没做完的一轮), 按知识库 id 存.
 * 和知识库模块的数据 (features/libraries/store.ts: 知识库 + 文件和处理状态) 分开:
 *   - 知识库标签只关心文件传上去、索引好了没有, 不取学习总览; 学习接口出错也不影响它
 *   - 依赖方向只有一个: 学习模块可以知道「有哪些知识库」(传进来的 kb), 知识库模块不引用这里
 *     (features/libraries/boundaries.test.ts 守着这条)
 *
 *   useLearnLibrary(kb, readyDocs)  读一个知识库的学习总览; 切到用它的页面、换知识库、
 *                                    这个知识库「已就绪的文档数」变了 (新上传的处理好了 / 删了一份) 都会重新取
 *   refreshLearn(kbId)              只有 id 时用 (改了题型设置之后): 已经取过的才重新取
 * 按 id 存、同一个知识库同一时间只有一次请求在跑 (几个页面同时要就共用这一次): api/keyed-store.ts.
 */

import type { KnowledgeBase } from "@askfolio/core/api";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { createKeyedStore } from "@/api/keyed-store";
import { getLearnOverview } from "@/api/client";
import { type Library, summarize } from "./summary";

const store = createKeyedStore<Library>();

function reloadLearn(kb: KnowledgeBase): Promise<void> {
  return store.load(kb.id, () => getLearnOverview(kb.id).then((overview) => summarize(kb, overview)));
}

export function refreshLearn(kbId: string): Promise<void> {
  const kb = store.get(kbId)?.value?.kb;
  return kb ? reloadLearn(kb) : Promise.resolve();
}

export function useLearnLibrary(kb: KnowledgeBase | null | undefined, readyDocs: number) {
  const id = kb?.id;
  const entry = store.use(id);
  // kb 对象每次知识库数据重新取都会换, 只在 id / 名字变了时才重新取 (名字显示在学习页上); 取的时候用最新的那个对象
  const latest = useRef(kb);
  latest.current = kb;
  const name = kb?.name;
  useEffect(() => {
    if (latest.current) void reloadLearn(latest.current);
  }, [id, name, readyDocs]);
  useFocusEffect(
    useCallback(() => {
      if (id && latest.current) void reloadLearn(latest.current);
    }, [id]),
  );
  // 换了知识库, 新的还没取到时不拿旧知识库的数据充数
  const library = entry.value && entry.value.kb.id === id ? entry.value : null;
  return { library, error: entry.error, refresh: () => (latest.current ? reloadLearn(latest.current) : Promise.resolve()) };
}
