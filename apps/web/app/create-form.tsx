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
import { Button } from "@/components/ui/button";
import { createKnowledgeBaseAction } from "./actions";

function SubmitButton() {
  // useFormStatus 必须在 <form> 的子组件里用，不能在同一层
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Creating…" : "Create"}
    </Button>
  );
}

export function CreateForm() {
  return (
    <form action={createKnowledgeBaseAction} className="flex max-w-lg gap-2">
      <input
        name="name"
        placeholder="Name a knowledge base"
        aria-label="Knowledge base name"
        maxLength={80}
        autoComplete="off"
        required
        className="h-10 min-w-0 flex-1 rounded-md bg-surface px-3.5 text-sm text-ink ring-1 ring-ink/12 outline-none placeholder:text-graphite/50 focus:ring-2 focus:ring-brand/50"
      />
      <SubmitButton />
    </form>
  );
}
