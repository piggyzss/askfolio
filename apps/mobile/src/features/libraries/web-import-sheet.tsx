/**
 * 从网页导入的底部抽屉 (知识库标签里「从网页导入」那一行点开):
 *   标题「添加一个网页」+ 一句能导入什么 + 网址输入框 + 黑色「导入」+ 一行小字说明规矩 (只进自己的知识库, 守网站的规则).
 * 成功: 关掉抽屉, 重新取这个知识库, 新文档以「处理中」出现在列表里 (和上传一样, 之后每 2 秒刷新).
 * 失败 (网站不允许、要登录、是 PDF…): 红色小字写在抽屉里, 网址留着, 改一下再试.
 */

import { ErrorCode, isApiError, leftToday } from "@askfolio/core/api";
import { useState } from "react";
import { View } from "react-native";
import { importWebPage } from "@/api/client";
import { errorText } from "@/api/error-text";
import { useT } from "@/i18n";
import { space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { Reveal } from "@/ui/motion";
import { Sheet } from "@/ui/sheet";
import { T } from "@/ui/text";
import { useImportQuotas } from "./import-quotas";
import { reloadLibrary } from "./store";

export function WebImportSheet({ kbId, open, onClose }: { kbId: string; open: boolean; onClose: () => void }) {
  const t = useT();
  const w = t.documents.webImport;
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 今天还能导入几个: 抽屉打开时取一次, 在按钮上方显示「今天还剩 47 / 50」
  const quotas = useImportQuotas(open);
  const left = quotas ? leftToday(quotas.web_imports, t) : null;

  function close() {
    if (busy) return;
    setError(null);
    onClose();
  }

  async function submit() {
    if (busy) return;
    const link = url.trim();
    if (!link) return setError(w.emptyUrl);
    setBusy(true);
    setError(null);
    try {
      await importWebPage(kbId, link);
      await reloadLibrary(kbId);
      setUrl("");
      onClose();
    } catch (e) {
      // 网页太大: 通用文案说的是「文件」, 换成网页的说法
      setError(isApiError(e, ErrorCode.FILE_TOO_LARGE) ? t.errors.codes.webPage.too_large : errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={close} title={w.title} keyboard>
      <T variant="small" style={{ ...typo[13] }}>{w.description}</T>
      <View style={{ marginTop: space[4] }}>
        <Field
          value={url}
          onChangeText={setUrl}
          placeholder={w.placeholder}
          accessibilityLabel={w.inputLabel}
          keyboardType="url"
          textContentType="URL"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="url"
          returnKeyType="go"
          onSubmitEditing={submit}
          editable={!busy}
        />
      </View>
      <Reveal show={!!error}>
        <T variant="small" color={ui.danger} style={{ marginTop: space[2], ...typo[12] }}>{error}</T>
      </Reveal>
      {!!left && !error && <T variant="small" style={{ marginTop: space[2], textAlign: "right", ...typo[12] }}>{left}</T>}
      <View style={{ marginTop: space[3] }}>
        <Button label={busy ? w.importing : w.submit} onPress={submit} disabled={busy} height={52} />
      </View>
      <T variant="small" style={{ marginTop: space[3], ...typo[12] }}>{w.note}</T>
    </Sheet>
  );
}
