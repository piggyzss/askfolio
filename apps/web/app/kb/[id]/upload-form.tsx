"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { type UploadState, uploadDocumentAction } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      {pending ? "上传中…" : "上传"}
    </button>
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
    <>
      <form action={formAction}>
        <input type="file" name="file" accept=".md,.txt" required />
        <SubmitButton />
      </form>
      {state.error && <p className="error-text">{state.error}</p>}
      {state.ok && <p className="muted">{state.ok}</p>}
    </>
  );
}
