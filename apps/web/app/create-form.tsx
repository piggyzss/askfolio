"use client";

/**
 * 客户端组件。
 *
 * "use client" 是一条**边界**，不是一个开关：从这个文件开始，
 * 它和它 import 的东西都会被打进客户端 bundle。
 *
 * 但注意：标了 "use client" 的组件**仍然会在服务端预渲染一次**，
 * 生成首屏 HTML，然后在浏览器里 hydrate。
 * 「客户端组件」指的是「它会在客户端运行」，不是「它只在客户端运行」。
 */

import { useFormStatus } from "react-dom";
import { createKnowledgeBaseAction } from "./actions";

function SubmitButton() {
  // useFormStatus 必须在 <form> 的子组件里用，不能在同一层
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      {pending ? "创建中…" : "创建"}
    </button>
  );
}

export function CreateForm() {
  return (
    <form action={createKnowledgeBaseAction}>
      <input name="name" placeholder="知识库名称，比如「产品文档」" maxLength={80} required />
      <SubmitButton />
    </form>
  );
}
