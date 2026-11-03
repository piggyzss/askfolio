"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { type UploadState, uploadDocumentAction } from "./actions";

function Dropzone() {
  const { pending } = useFormStatus();
  return (
    // 透明的原生 file input 铺满整个区域：点击、拖放都由浏览器原生处理，不用自己写拖放逻辑
    <label className="relative flex items-center gap-4 rounded-lg border border-dashed border-ink/20 bg-surface p-5 transition hover:border-brand has-focus-visible:ring-2 has-focus-visible:ring-brand/40 md:p-6">
      <input
        type="file"
        name="file"
        accept=".md,.txt"
        disabled={pending}
        aria-label="Upload a document"
        className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-progress"
        // 选中文件就直接提交，省掉一个「上传」按钮
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      />
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-brand/10 text-brand">
        <svg className={`size-4 ${pending ? "animate-pulse" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
      </span>
      <span>
        <span className="block text-base font-semibold text-ink">{pending ? "Uploading…" : "Drop a file, or click to browse"}</span>
        <span className="block text-sm text-graphite/70">Markdown or plain text · up to 4 MB</span>
      </span>
    </label>
  );
}

export function UploadForm({ kbId }: { kbId: string }) {
  // bind 把 kbId 预先塞进 action 的第一个参数。
  // 它会被序列化进表单请求里 —— 所以服务端不能信任它，FastAPI 那边会再校验归属。
  const [state, formAction] = useActionState<UploadState, FormData>(
    uploadDocumentAction.bind(null, kbId),
    {},
  );

  return (
    <form action={formAction} className="mt-10 max-w-xl">
      <Dropzone />
      {state.error && <p className="mt-3 text-sm text-danger">{state.error}</p>}
      {state.ok && <p className="mt-3 text-sm text-ok">{state.ok}</p>}
    </form>
  );
}
