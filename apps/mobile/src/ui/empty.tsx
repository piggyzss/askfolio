/**
 * 空状态 (还没有知识库 / 还没有文件, 2026-11-19 定稿): 一张白卡, 上面网页原样的插画, 下面一句标题 + 一句说明,
 * 再列出「新建知识库 → 上传文件 → 提问或练习」三步 (做过的打勾, 当前这一步墨色, 后面的灰色), 最下面这一步的按钮.
 * 插画里已经有 Folio: 用了空状态的页面, 页面头部就不再放 Folio (每页只出现一次).
 * (试过去掉卡片、只留小插画 + 俏皮文案的版本, 作者觉得更丑, 换回这一版)
 */

import { Feather } from "@expo/vector-icons";
import { View } from "react-native";
import { Art, type ArtName } from "@/art/art";
import { useT } from "@/i18n";
import { font, ui } from "@/theme";
import { Button } from "./button";
import { IndexCard } from "./paper";
import { T } from "./text";

export function EmptyState({
  art,
  title,
  body,
  action,
  onAction,
  step,
}: {
  art: ArtName;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
  /** 三步里现在在第几步 (0 = 新建知识库, 1 = 上传文件) */
  step: number;
}) {
  const t = useT().mobile.empty;
  return (
    <IndexCard style={{ marginTop: 28 }} padding={22}>
      <View style={{ alignItems: "center", paddingTop: 6, paddingBottom: 4 }}>
        <Art name={art} width={150} />
      </View>
      <T variant="section" style={{ marginTop: 18 }}>{title}</T>
      <T variant="small" style={{ marginTop: 6, fontSize: 14, lineHeight: 20 }}>{body}</T>

      <View style={{ marginTop: 18, gap: 10 }}>
        {t.steps.map((label, i) => {
          const done = i < step;
          const now = i === step;
          return (
            <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40 }}>
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: done ? ui.ok : now ? ui.ink : ui.paper,
                  borderWidth: done || now ? 0 : 1,
                  borderColor: ui.line,
                }}
              >
                {done ? (
                  <Feather name="check" size={14} color="#fff" />
                ) : (
                  <T variant="eyebrow" color={now ? "#fff" : ui.soft} style={{ fontSize: 11 }}>{String(i + 1)}</T>
                )}
              </View>
              <T variant="body" color={now ? ui.ink : ui.soft} style={{ flex: 1, fontFamily: now ? font.medium : font.regular }}>{label}</T>
            </View>
          );
        })}
        {action && onAction ? (
          <View style={{ marginTop: 6, flexDirection: "row" }}>
            <Button
              label={action}
              height={44}
              leading={<Feather name={step === 0 ? "plus" : "arrow-up"} size={17} color="#fff" />}
              onPress={onAction}
            />
          </View>
        ) : null}
      </View>
    </IndexCard>
  );
}
