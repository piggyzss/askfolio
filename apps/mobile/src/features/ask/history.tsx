/**
 * 问答历史 (和网页 History 抽屉同一个接口、同一套文案 ask.history): 提问页右上角的时钟圆钮打开, 从底部滑上来.
 *
 * 为什么提问页只放当前这一问, 历史收进抽屉: 这不是聊天产品, 每次提问都是独立的一问一答;
 * 全堆在提问页上会像聊天记录一样越滚越长, 提问框反而被挤走 (和网页同一个理由).
 *
 *   按天分组, 分隔线上写完整日期 (2026年11月23日周一), 最新的在最上面
 *   收起时每条一张白卡: 问题 + 时间 + 回答第一行 (没写完就停了的写「回答没写完就停了」), 一屏能扫好几条
 *   点一条就地展开成提问时的样子: 你的问题气泡 + Folio 的回答气泡 (出处角标), 下面出处胶囊和
 *   复制 / 就这个考考我 / 收起. 一次只展开一条
 *   最下面「显示更早的问题」: 后端一次给一页 (20 条), 取更早的一页接在后面
 *
 * 数据每次打开现取 (刚问完的那一问也在里面). 打开的过程中又关又开: 先发的请求晚回来, 不能盖掉新的 (requestRef).
 */

import type { AskHistoryItem } from "@askfolio/core/api";
import { formatDay, formatTime } from "@askfolio/core/format";
import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { listAskHistory } from "@/api/client";
import { useLocale, useT } from "@/i18n";
import { font, radius, ui } from "@/theme";
import { Mine, Say } from "@/ui/blocks";
import { Sheet } from "@/ui/sheet";
import { T } from "@/ui/text";
import { AnswerText, citedSources, SourceChips } from "./answer";

type Loaded = { items: AskHistoryItem[]; total: number };

export function HistorySheet({ kbId, kbName, open, onClose }: { kbId: string; kbName: string; open: boolean; onClose: () => void }) {
  const t = useT();
  const h = t.ask.history;
  const locale = useLocale();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [earlier, setEarlier] = useState<"idle" | "loading" | "failed">("idle");
  const requestRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    const request = ++requestRef.current;
    setLoaded(null);
    setFailed(false);
    setExpanded(null);
    setEarlier("idle");
    listAskHistory(kbId)
      .then((page) => request === requestRef.current && setLoaded({ items: page.items, total: page.total }))
      .catch(() => request === requestRef.current && setFailed(true));
  }, [open, kbId]);

  async function loadEarlier() {
    if (!loaded) return;
    const request = requestRef.current;
    setEarlier("loading");
    try {
      const page = await listAskHistory(kbId, loaded.items.at(-1)?.id);
      if (request !== requestRef.current) return;
      setLoaded({ items: [...loaded.items, ...page.items], total: page.total });
      setEarlier("idle");
    } catch {
      if (request === requestRef.current) setEarlier("failed");
    }
  }

  // 按天分组: 后端已经是从新到旧, 相邻的同一天并成一组
  const days: { day: string; items: AskHistoryItem[] }[] = [];
  for (const item of loaded?.items ?? []) {
    const day = formatDay(item.created_at, locale);
    const last = days.at(-1);
    if (last?.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  const more = loaded ? loaded.items.length < loaded.total : false;

  return (
    <Sheet open={open} onClose={onClose} title={h.title} meta={t.mobile.ask.historyMeta(kbName, h.count(loaded?.total ?? 0))} tall>
      {failed ? (
        <T variant="small" style={{ marginTop: 20, textAlign: "center" }}>{h.loadFailed}</T>
      ) : !loaded ? (
        <ActivityIndicator style={{ marginTop: 30 }} color={ui.brand} />
      ) : loaded.items.length === 0 ? (
        <T variant="small" style={{ marginTop: 20, textAlign: "center" }}>{h.empty}</T>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
          {days.map(({ day, items }) => (
            <View key={day}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14, marginBottom: 10 }}>
                <T variant="small" style={{ fontSize: 12 }}>{day}</T>
                <View style={{ flex: 1, height: 1, backgroundColor: ui.line }} />
              </View>
              <View style={{ gap: 10 }}>
                {items.map((item) =>
                  item.id === expanded ? (
                    <Expanded key={item.id} item={item} kbId={kbId} onCollapse={() => setExpanded(null)} onLeave={onClose} />
                  ) : (
                    <Collapsed key={item.id} item={item} onPress={() => setExpanded(item.id)} />
                  ),
                )}
              </View>
            </View>
          ))}
          {more && (
            <Pressable
              accessibilityRole="button"
              disabled={earlier === "loading"}
              onPress={loadEarlier}
              style={({ pressed }) => ({ marginTop: 16, alignSelf: "center", paddingVertical: 8, paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}
            >
              {earlier === "loading" ? (
                <ActivityIndicator color={ui.brand} />
              ) : (
                <T variant="small" color={earlier === "failed" ? ui.danger : ui.brand} style={{ fontSize: 13 }}>
                  {earlier === "failed" ? `${h.earlierFailed} ${h.tryAgain}` : h.showEarlier}
                </T>
              )}
            </Pressable>
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}

/** 收起的一条: 问题 + 时间, 下面一行回答的开头 */
function Collapsed({ item, onPress }: { item: AskHistoryItem; onPress: () => void }) {
  const t = useT();
  const locale = useLocale();
  // 回答的第一行: 去掉 Markdown 的标记和出处角标, 只要字
  const first = item.answer.replace(/\[\d{1,2}\]/g, "").replace(/[#*`>_-]+/g, " ").replace(/\s+/g, " ").trim();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: ui.card, borderRadius: radius.lg, padding: 14, opacity: pressed ? 0.75 : 1 })}
    >
      <View style={{ flexDirection: "row", gap: 10 }}>
        <T variant="body" numberOfLines={2} style={{ flex: 1, fontFamily: font.medium }}>{item.question}</T>
        <T variant="small" style={{ fontSize: 11.5, fontFamily: font.mono }}>{formatTime(item.created_at, locale)}</T>
      </View>
      <T variant="small" numberOfLines={1} style={{ marginTop: 4 }}>{item.status === "stopped" && !first ? t.ask.history.stopped : first}</T>
    </Pressable>
  );
}

/** 展开的一条: 和提问时一样的两个气泡, 下面出处和操作 */
function Expanded({ item, kbId, onCollapse, onLeave }: { item: AskHistoryItem; kbId: string; onCollapse: () => void; onLeave: () => void }) {
  const t = useT();
  const locale = useLocale();
  const [copied, setCopied] = useState(false);
  const cited = citedSources(item.answer, item.sources);
  return (
    <View style={{ gap: 12, paddingVertical: 4 }}>
      <Mine>{item.question}</Mine>
      <Say
        footer={
          <View style={{ gap: 10 }}>
            <SourceChips sources={cited} onOpen={onLeave} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
              <T variant="small" style={{ fontSize: 11.5, fontFamily: font.mono }}>{formatTime(item.created_at, locale)}</T>
              <Pressable accessibilityRole="button" onPress={() => Clipboard.setStringAsync(item.answer).then(() => setCopied(true))}>
                <T variant="small" style={{ fontSize: 13 }}>{copied ? t.mobile.ask.copied : t.mobile.ask.copy}</T>
              </Pressable>
              {item.status === "completed" && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onLeave();
                    router.push({ pathname: "/practice", params: { kb: kbId, level: "question", q: item.question, title: item.question } });
                  }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                >
                  <Feather name="star" size={12} color={ui.brand} />
                  <T variant="small" color={ui.brand} style={{ fontSize: 13 }}>{t.ask.panel.quizMe}</T>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" onPress={onCollapse} style={{ marginLeft: "auto" }}>
                <T variant="small" style={{ fontSize: 13 }}>{t.mobile.ask.collapse}</T>
              </Pressable>
            </View>
          </View>
        }
      >
        {item.answer ? <AnswerText text={item.answer} /> : null}
        {item.status === "stopped" && <T variant="small" style={{ marginTop: item.answer ? 8 : 0 }}>{t.ask.history.stopped}</T>}
      </Say>
    </View>
  );
}
