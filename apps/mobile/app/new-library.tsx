/**
 * 新建知识库: 从书架 (或者还没有知识库时的学习 / 提问页) 滑上来. 表单是共用的 (features/libraries/library-form.tsx).
 * 这里不传文件 (新建时只填信息, 建好以后知识库页有上传方块).
 * 建好了: 跳到知识库标签并选中这个新知识库 (书架记住的那个), 那里有三步进度和上传方块.
 */

import { router } from "expo-router";
import { createKnowledgeBase } from "@/api/client";
import { setCurrentLibrary } from "@/features/libraries/current";
import { LibraryForm } from "@/features/libraries/library-form";
import { reloadLibraries } from "@/features/libraries/store";
import { useT } from "@/i18n";

export default function NewLibrary() {
  const t = useT();
  return (
    <LibraryForm
      title={t.kb.create.title}
      intro={t.kb.create.description}
      submit={t.kb.create.submit}
      pending={t.kb.create.pending}
      onSubmit={async (fields) => {
        const kb = await createKnowledgeBase(fields);
        setCurrentLibrary(kb.id);
        reloadLibraries(); // 学习、提问、书架都看到新的知识库
        router.back();
        router.navigate("/library");
      }}
    />
  );
}
