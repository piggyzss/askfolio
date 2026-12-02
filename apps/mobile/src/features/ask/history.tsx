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
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { listAskHistory } from "@/api/client";
import { useLocale, useT } from "@/i18n";
import { font, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { Mine, Say } from "@/ui/blocks";
import { Item, Swap } from "@/ui/motion";
import { Sheet } from "@/ui/sheet";
import { T } from "@/ui/text";
import { ActionPill, AnswerText, answerSources, SourceChips } from "./answer";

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
      {/* 加载中 → 列表 / 空 / 失败: 换的时候淡入 (Swap); 每一条依次进场, 展开 / 收起时高度平滑变 (Item) */}
      {failed ? (
        <Swap id="failed"><T variant="small" style={{ marginTop: space[5], textAlign: "center" }}>{h.loadFailed}</T></Swap>
      ) : !loaded ? (
        <ActivityIndicator style={{ marginTop: space[8] }} color={ui.brand} />
      ) : loaded.items.length === 0 ? (
        <Swap id="empty"><T variant="small" style={{ marginTop: space[5], textAlign: "center" }}>{h.empty}</T></Swap>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: space[5] }} showsVerticalScrollIndicator={false}>
          {days.map(({ day, items }, d) => (
            <Item key={day} index={d}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], marginTop: space[3], marginBottom: space[2] }}>
                <T variant="small" style={{ ...typo[12] }}>{day}</T>
                <View style={{ flex: 1, height: 1, backgroundColor: ui.line }} />
              </View>
              <View style={{ gap: space[2] }}>
                {items.map((item) => (
                  <Item key={item.id}>
                    {item.id === expanded ? (
                      <Swap id="open">
                        <Expanded item={item} kbId={kbId} onCollapse={() => setExpanded(null)} onLeave={onClose} />
                      </Swap>
                    ) : (
                      <Collapsed item={item} onPress={() => setExpanded(item.id)} />
                    )}
                  </Item>
                ))}
              </View>
            </Item>
          ))}
          {more && (
            <Pressable
              accessibilityRole="button"
              disabled={earlier === "loading"}
              onPress={loadEarlier}
              style={({ pressed }) => ({ marginTop: space[4], alignSelf: "center", paddingVertical: space[2], paddingHorizontal: space[3], opacity: pressed ? pressedOpacity : 1 })}
            >
              {earlier === "loading" ? (
                <ActivityIndicator color={ui.brand} />
              ) : (
                <T variant="small" color={earlier === "failed" ? ui.danger : ui.brand} style={{ ...typo[13] }}>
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
      style={({ pressed }) => ({ backgroundColor: ui.card, borderRadius: radius.lg, padding: space[3], opacity: pressed ? pressedOpacity : 1 })}
    >
      <View style={{ flexDirection: "row", gap: space[2] }}>
        <T variant="body" numberOfLines={2} style={{ flex: 1, fontFamily: font.medium }}>{item.question}</T>
        <T variant="small" style={{ ...typo[12], fontFamily: font.mono }}>{formatTime(item.created_at, locale)}</T>
      </View>
      <T variant="small" numberOfLines={1} style={{ marginTop: space[1] }}>{item.status === "stopped" && !first ? t.ask.history.stopped : first}</T>
    </Pressable>
  );
}

/** 展开的一条: 和提问时一样的两个气泡, 下面出处和操作 */
function Expanded({ item, kbId, onCollapse, onLeave }: { item: AskHistoryItem; kbId: string; onCollapse: () => void; onLeave: () => void }) {
  const t = useT();
  const locale = useLocale();
  const [copied, setCopied] = useState(false);
  const cited = answerSources(item.answer, item.sources);
  return (
    <View style={{ gap: space[3], paddingVertical: space[1] }}>
      <Mine>{item.question}</Mine>
      <Say
        footer={
          <View style={{ gap: space[2] }}>
            <SourceChips shown={cited} onOpen={onLeave} />
            <T variant="small" style={{ ...typo[12], fontFamily: font.mono }}>{formatTime(item.created_at, locale)}</T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
              <ActionPill icon="copy" label={copied ? t.mobile.ask.copied : t.mobile.ask.copy} onPress={() => Clipboard.setStringAsync(item.answer).then(() => setCopied(true))} />
              {item.status === "completed" && (
                <ActionPill
                  icon="star"
                  label={t.mobile.ask.quizMe}
                  brand
                  onPress={() => {
                    onLeave();
                    router.push({ pathname: "/practice", params: { kb: kbId, level: "question", q: item.question, title: item.question } });
                  }}
                />
              )}
              <View style={{ marginLeft: "auto" }}>
                <ActionPill icon="chevron-up" label={t.mobile.ask.collapse} onPress={onCollapse} />
              </View>
            </View>
          </View>
        }
      >
        {item.answer ? <AnswerText text={item.answer} /> : null}
        {item.status === "stopped" && <T variant="small" style={{ marginTop: item.answer ? space[2] : 0 }}>{t.ask.history.stopped}</T>}
      </Say>
    </View>
  );
}
