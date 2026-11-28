/**
 * 知识库设置 (改名字和描述; 「私有 / 公开」收起来了, 知识库一律私有): 从知识库页标题方块右上角的铅笔进来, 和新建同一张表单.
 * 保存后回到知识库页 (四个标签页共用的数据刷新一遍). 删除不在这里: 在知识库页铅笔旁边的垃圾桶.
 */

import { useLocalSearchParams } from "expo-router";
import { updateKnowledgeBase } from "@/api/client";
import { LibraryForm } from "@/features/libraries/library-form";
import { reloadLibraries, useLibraryData } from "@/features/libraries/store";
import { useT } from "@/i18n";

export default function EditLibrary() {
  const t = useT();
  const o = t.kb.owner;
  const { id } = useLocalSearchParams<{ id: string }>();
  const kb = useLibraryData().items?.find((x) => x.kb.id === id)?.kb;
  if (!kb) return null;
  return (
    <LibraryForm
      title={o.settingsTitle}
      initial={{ name: kb.name, description: kb.description ?? "", visibility: kb.visibility, purpose: kb.purpose ?? null }}
      submit={o.save}
      pending={o.saving}
      art={"folder_lilac_2"}
      onSubmit={async (fields) => {
        await updateKnowledgeBase(kb.id, fields);
        await reloadLibraries();
      }}
    />
  );
}
