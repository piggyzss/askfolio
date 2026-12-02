/**
 * 公共知识库目录 (切换抽屉里「浏览公共知识库」进来; 2026-12-01 定稿的设计稿, docs/ideas/rag/web-docs-source.md):
 *   返回 + 大标题 + 一句「官方开源文档，持续更新，免费添加」+ 已添加几个 / 最多几个
 *   搜索框 + 一排横滑的标签胶囊 (选中的黑底): 在手机上筛 (目录不大, 一次取完), 规则和网页同一条 (core 的 filterLibraries)
 *   每行: 书本头像、名字、页数 · 来源 · 许可证, 右边白色「添加」胶囊或绿色「✓ 已添加」
 *   最下面「缺哪个框架？申请收录」(先发邮件)
 * 添加后重新取知识库数据: 切换抽屉里马上多出这一个. 到上限的提示走统一的那句 (errorText → limitMessage).
 */

import type { PublicLibrary, PublicLibraryList } from "@askfolio/core/api";
import { mailto } from "@askfolio/core/contact";
import { urlHost } from "@askfolio/core/format";
import { browseLibraries } from "@askfolio/core/public-libraries";
import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { addPublicLibrary, getLearnerProfile, listPublicLibraries } from "@/api/client";
import { errorText } from "@/api/error-text";
import { useLoad } from "@/api/use-load";
import { setCurrentLibrary } from "@/features/libraries/current";
import { BookAvatar } from "@/features/libraries/public";
import { reloadLibraries } from "@/features/libraries/store";
import { useT } from "@/i18n";
import { border, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { listCard } from "@/ui/blocks";
import { Field } from "@/ui/field";
import { LoadState } from "@/ui/load-state";
import { Reveal } from "@/ui/motion";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { T } from "@/ui/text";

export default function PublicLibraries() {
  const t = useT();
  const p = t.publicLibraries;
  const load = useLoad(() => listPublicLibraries(), [], { onFocus: true });
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list: PublicLibraryList | undefined = load.data;
  // 「关于你」: 资源库和标签按它排序 (和网页一样); 取不到就是原顺序
  const profile = useLoad(() => getLearnerProfile().catch(() => null), []).data ?? null;

  async function add(item: PublicLibrary) {
    setBusy(item.id);
    setError(null);
    try {
      await addPublicLibrary(item.id);
      await Promise.all([load.reload(), reloadLibraries()]);
      setCurrentLibrary(item.id); // 回到标签页就是刚加的这个
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(null);
    }
  }

  // 按「关于你」排序 + 搜索 / 标签筛选: 规则在 @askfolio/core/public-libraries (和网页一样)
  const { tags, items } = list ? browseLibraries(list, profile, query, tag) : { tags: [], items: [] };
  return (
    <Screen keyboard onRefresh={() => void load.reload()}>
      <RoundButton icon="chevron-left" label={t.ui.back} />
      <T variant="display" style={{ marginTop: space[4] }}>{p.title}</T>
      <T variant="small" style={{ marginTop: space[1.5] }}>{p.intro}</T>
      {list && <T variant="small" style={{ marginTop: space[1], ...typo[12] }}>{p.addedOf(list.added, list.limit)}</T>}

      <View style={{ marginTop: space[4] }}>
        <Field
          value={query}
          onChangeText={setQuery}
          placeholder={p.searchPlaceholder}
          accessibilityLabel={p.searchLabel}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          trailing={<Feather name="search" size={iconSize[16]} color={ui.soft} />}
        />
      </View>

      {list && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space[3], flexGrow: 0 }} contentContainerStyle={{ gap: space[1.5] }}>
          {[null, ...tags].map((key) => {
            const on = key === tag;
            return (
              <Pressable
                key={key ?? "all"}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setTag(key)}
                style={({ pressed }) => ({ paddingHorizontal: space[3], height: 32, justifyContent: "center", borderRadius: radius.pill, backgroundColor: on ? ui.fill : ui.card, borderWidth: border.hair, borderColor: on ? ui.fill : ui.line, opacity: pressed ? pressedOpacity : 1 })}
              >
                <Text style={{ fontFamily: font.medium, ...typo[13], color: on ? ui.onFill : ui.ink }}>{key ? (p.tags[key] ?? key) : p.allTags}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <Reveal show={!!error}>
        <T variant="small" color={ui.danger} style={{ marginTop: space[3] }}>{error}</T>
      </Reveal>

      {!list ? (
        <LoadState failed={load.failed} onRetry={() => void load.reload()} />
      ) : (
        <View style={{ marginTop: space[4], gap: space[2] }}>
          {items.length === 0 && <T variant="small" style={{ textAlign: "center", marginTop: space[6] }}>{p.empty}</T>}
          {items.map((item) => (
            <View key={item.id} style={{ ...listCard, flexDirection: "row", alignItems: "center", gap: space[3], padding: space[3] }}>
              <BookAvatar name={item.name} />
              <View style={{ flex: 1, minWidth: 0, gap: space[0.5] }}>
                <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium }}>{item.name}</T>
                <T variant="small" numberOfLines={1} style={{ ...typo[12] }}>
                  {`${p.pages(item.document_count)} · ${urlHost(item.catalog.source_url)} · ${item.catalog.license}`}
                </T>
              </View>
              {item.added ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
                  <Feather name="check" size={iconSize[14]} color={ui.ok} />
                  <T variant="small" color={ui.ok}>{p.added}</T>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${p.add}: ${item.name}`}
                  disabled={busy !== null}
                  onPress={() => void add(item)}
                  style={({ pressed }) => ({ paddingHorizontal: space[3], height: 32, justifyContent: "center", borderRadius: radius.pill, borderWidth: border.hair, borderColor: ui.lineStrong, opacity: pressed || busy === item.id ? pressedOpacity : 1 })}
                >
                  <Text style={{ fontFamily: font.medium, ...typo[13], color: ui.ink }}>{busy === item.id ? p.adding : p.add}</Text>
                </Pressable>
              )}
            </View>
          ))}
          <Pressable
            accessibilityRole="link"
            onPress={() => Linking.openURL(mailto(p.requestSubject))}
            style={{ marginTop: space[5], alignItems: "center" }}
          >
            <T variant="small">
              {p.request} <Text style={{ color: ui.ink, fontFamily: font.medium }}>{p.requestLink}</Text>
            </T>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}
