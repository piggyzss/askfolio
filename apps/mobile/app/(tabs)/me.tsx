/**
 * 我的:
 *   「我的」大标题
 *   淡紫方块: 头像 (没上传照片是默认头像, 右下角一个小相机: 点了换照片; 有照片时可以选移除) + 名字 + 手机尾号
 *   开着星星 (features.stars) 时最上面是星星方块 (features/stars/tile.tsx, 点了弹星星抽屉), 下面两块小方块不要了;
 *   关着时: 两块小方块: 今天还剩几次免费回答 (点进模型和用量), 几个知识库 (去知识库标签)
 *   设置卡: 昵称 (点开就地改), 模型和用量 (点进 app/model.tsx: 免费回答, 自己的 key, 本月用量),
 *           回答语言 / 回答长度 (存到后端, 网页同一个设置), 界面语言 (只存本机). 模型参数 (温度等) 只在网页上改
 *   关于卡: 发送反馈 (写邮件到 hello@, 信里带好版本号和系统) + 隐私政策 / 用户协议 / 帮助与支持 (网页上的公开页面, 在 App 里的浏览器打开)
 *   最下面: 退出登录; 再下面一行浅红小字「注销账号」→ 确认抽屉 → 删掉全部数据, 回到登录页
 *           (App Store 审核指南 5.1.1(v): 能在 App 里注册, 就要能在 App 里注销)
 * 个人资料和网页设置页同一套接口、同一套文案 (settings.profile / settings.answerPrefs).
 *
 * 选照片时用系统自带的裁剪框裁成正方形, 再缩到 256px、压成 JPEG 才上传:
 * 手机照片动辄几 MB, 头像最大只显示 64px; 后端只收 300KB 以内的图.
 */

import type { AnswerPreferences, LlmSettings, ProfileSettings } from "@askfolio/core/api";
import { CONTACT_EMAIL, mailto } from "@askfolio/core/contact";
import { freeLeft, quotaSummary } from "@askfolio/core/quota";
import { nicknameToSave, shownName } from "@askfolio/core/user";
import { Feather } from "@expo/vector-icons";
import { SaveFormat, manipulateAsync } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, Alert, Linking, Platform, Pressable, TextInput, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { deleteAccount, getLearnSettings, getLlmSettings, getProfile, resetAvatar, setAnswerPreferences, setNickname, signOut, uploadAvatar } from "@/api/client";
import { errorText } from "@/api/error-text";
import { useLoad } from "@/api/use-load";
import { displayName, useSession } from "@/auth/session";
import { APP_VERSION, WEB_URL } from "@/config";
import { useLibraryData } from "@/features/libraries/store";
import { type LocaleChoice, useLocaleChoice, useLocaleSwitch, useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { UserAvatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { listCard, Sparkle, Tile, TileFigure } from "@/ui/blocks";
import { TabHeader } from "@/ui/tab-header";
import { T } from "@/ui/text";
import { Screen } from "@/ui/screen";
import { onTile } from "@/ui/on-tile";
import { ConfirmSheet } from "@/ui/confirm-sheet";
import { StarSheet } from "@/features/stars/sheet";
import { useStars } from "@/features/stars/store";
import { StarTile } from "@/features/stars/tile";
import { spendable } from "@askfolio/core/stars";
import { LoadState } from "@/ui/load-state";

const AVATAR_PX = 256;


/** 设置卡的一行: 左边名字, 右边当前值; 点了展开 (下面放选项或输入框) */
function Row({ label, value, open, onPress, last, navigate, children }: { label: string; value: string; open?: boolean; onPress?: () => void; last?: boolean; navigate?: boolean; children?: ReactNode }) {
  return (
    <View style={{ borderBottomWidth: last ? 0 : 1, borderColor: ui.line }}>
      <Pressable
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityState={onPress && !navigate ? { expanded: !!open } : undefined}
        disabled={!onPress}
        onPress={onPress}
        style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: space[2] }}
      >
        <T variant="body">{label}</T>
        <T variant="small" numberOfLines={1} style={{ flex: 1, textAlign: "right", ...typo[15] }}>{value}</T>
        {onPress && <Feather name={open ? "chevron-down" : "chevron-right"} size={iconSize[16]} color={ui.off} />}
      </Pressable>
      {open && <View style={{ paddingBottom: space[3] }}>{children}</View>}
    </View>
  );
}

/** 几个选项排成一行的胶囊 (语言) */
function Choices<V extends string>({ options, value, onPick }: { options: { value: V; label: string }[]; value: V; onPick: (v: V) => void }) {
  return (
    <View style={{ flexDirection: "row", gap: space[2] }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onPick(o.value)}
            style={{ height: 36, paddingHorizontal: space[3], borderRadius: radius.pill, justifyContent: "center", backgroundColor: on ? ui.fill : ui.paper, borderWidth: border.hair, borderColor: on ? ui.fill : ui.line }}
          >
            <T variant="small" color={on ? ui.onFill : ui.ink} style={{ ...typo[13] }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Me() {
  const t = useT();
  const localeSwitch = useLocaleSwitch();
  const m = t.mobile.me;
  // 发送反馈: 打开邮件 App, 信里预先写好版本号和系统 (第一周的问题靠它收上来); 没设邮箱账号就把地址告诉用户
  function sendFeedback() {
    const body = m.feedbackBody(APP_VERSION, `${Platform.OS === "ios" ? "iOS" : "Android"} ${Platform.Version}`);
    Linking.openURL(mailto(m.feedbackSubject, body)).catch(() => Alert.alert(m.feedback, m.feedbackNoMail(CONTACT_EMAIL)));
  }
  const p = t.settings.profile;
  const session = useSession();
  const { choice, choose } = useLocaleChoice();
  // 每次切到这个标签都拉一次 (网页上可能改过); 没取到时页面上方给「再试一次」
  const profileLoad = useLoad(
    () =>
      getProfile().then((data) => {
        setNicknameText(shownName(data));
        return data;
      }),
    [],
    { onFocus: true },
  );
  const llmLoad = useLoad(getLlmSettings, [], { onFocus: true });
  // 学习设置: 只用来在「偏好」那一行右边写每轮几题
  const learn = useLoad(getLearnSettings, [], { onFocus: true }).data ?? null;
  const profile = profileLoad.data ?? null;
  const setProfile = (data: ProfileSettings) => profileLoad.set(data);
  const llm = llmLoad.data ?? null;
  const setLlm = (data: LlmSettings) => llmLoad.set(data);
  const loadFailed = (profileLoad.failed && !profile) || (llmLoad.failed && !llm);
  // 几个知识库: 四个标签页共用的知识库数据
  const libraries = useLibraryData().items?.length ?? null;
  const [nickname, setNicknameText] = useState("");
  const [open, setOpen] = useState<null | "nickname" | "answer" | "app">(null);
  const [busy, setBusy] = useState<"upload" | "other" | null>(null);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  // 注销账号的确认抽屉: closed / 打开着 / 正在删; error 显示在抽屉里
  const [removing, setRemoving] = useState<{ busy: boolean; error: string | null } | null>(null);

  const user = profile?.user ?? (session.status === "signedIn" ? session.user : null);
  const name = user ? displayName(user, t.common.header.phoneUser) : "";

  async function run(kind: "upload" | "other", action: () => Promise<ProfileSettings>) {
    setBusy(kind);
    setNote(null);
    try {
      const data = await action();
      setProfile(data);
      setNicknameText(shownName(data));
      setNote({ text: p.saved });
    } catch (e) {
      setNote({ text: errorText(e, t), error: true });
    } finally {
      setBusy(null);
    }
  }

  async function pickPhoto() {
    const picked = await launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 });
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) return;
    await run("upload", async () => {
      // 系统裁剪框已经是正方形; 没裁 (安卓有的相册不支持) 就从中间裁一块
      const side = Math.min(asset.width, asset.height);
      const crop = { originX: (asset.width - side) / 2, originY: (asset.height - side) / 2, width: side, height: side };
      const small = await manipulateAsync(
        asset.uri,
        [...(asset.width === asset.height ? [] : [{ crop }]), { resize: { width: AVATAR_PX, height: AVATAR_PX } }],
        { compress: 0.85, format: SaveFormat.JPEG },
      );
      return uploadAvatar(small.uri);
    });
  }

  // 回答语言 (先隐藏, 后端开关 features.locale_switch): 先在界面上换过来, 再存到后端; 回答长度在「偏好」页
  async function saveAnswer(change: Partial<AnswerPreferences>) {
    if (!llm) return;
    const answer = { ...llm.answer, ...change };
    setLlm({ ...llm, answer });
    try {
      setLlm(await setAnswerPreferences(answer));
    } catch (e) {
      setNote({ text: errorText(e, t), error: true });
    }
  }

  // 点头像: 没有照片直接去选; 有照片弹出 换照片 / 移除 / 取消 (系统自带的弹窗, iOS 和安卓都有)
  function avatarMenu() {
    if (!profile?.custom_avatar) return pickPhoto();
    Alert.alert(m.editPhoto, undefined, [
      { text: m.changePhoto, onPress: pickPhoto },
      { text: m.removePhoto, style: "destructive", onPress: () => run("other", resetAvatar) },
      { text: t.ui.cancel, style: "cancel" },
    ]);
  }

  async function removeAccount() {
    setRemoving({ busy: true, error: null });
    try {
      await deleteAccount(); // 清掉令牌后 session 变成未登录, 根布局自己跳回登录页
    } catch (e) {
      setRemoving({ busy: false, error: errorText(e, t) });
    }
  }

  const free = llm?.free_turns;
  const stars = useStars();
  const [starSheet, setStarSheet] = useState(false);
  const openPacks = () => {
    setStarSheet(false);
    router.push("/packs");
  };
  const legal = t.legal.links;
  const langs = t.settings.answerPrefs.languages;
  const toggle = (key: NonNullable<typeof open>) => setOpen(open === key ? null : key);

  return (
      <Screen tab keyboard>
        <TabHeader title={m.title} />
        {loadFailed && (
          <LoadState
            failed
            onRetry={() => {
              if (!profile) void profileLoad.reload();
              if (!llm) void llmLoad.reload();
            }}
            style={{ marginTop: space[4] }}
          />
        )}

        {stars && (
          <View style={{ marginTop: space[4] }}>
            <StarTile balance={stars} onOpen={() => setStarSheet(true)} onPacks={openPacks} />
          </View>
        )}

        {/* 头像和名字放在淡紫方块里 */}
        <Tile color="lilac" padding={18} style={{ marginTop: stars ? space[3] : space[4] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
            {/* 头像可以点: 右下角一个小相机表示能换; 点了弹出 换照片 / 移除 / 取消 */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={m.editPhoto}
              disabled={!!busy}
              onPress={avatarMenu}
              style={({ pressed }) => ({ opacity: pressed ? pressedOpacity : 1 })}
            >
              <UserAvatar avatar={user?.avatar} size={64} />
              <View
                style={{
                  position: "absolute",
                  right: -2,
                  bottom: -2,
                  width: 26,
                  height: 26,
                  borderRadius: radius.pill,
                  backgroundColor: onTile.fill,
                  borderWidth: border.selected,
                  borderColor: onTile.card,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {busy === "upload" ? <ActivityIndicator size="small" color={onTile.onFill} style={{ transform: [{ scale: 0.6 }] }} /> : <Feather name="camera" size={iconSize[12]} color={onTile.onFill} />}
              </View>
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="body" numberOfLines={1} style={{ ...typo[18], fontFamily: font.medium, letterSpacing: -0.2 }}>{name}</T>
              {user?.phone_last4 ? <T variant="small" color={alpha(onTile.ink, alphas[60])} style={{ marginTop: space[0.5], fontFamily: font.mono, ...typo[11] }}>{`+86 ••• •••• ${user.phone_last4}`}</T> : <T variant="small" color={alpha(onTile.ink, alphas[60])} style={{ marginTop: space[0.5] }}>{m.signedIn}</T>}
            </View>
          </View>
          <View style={{ position: "absolute", top: 16, right: 18 }} pointerEvents="none">
            <Sparkle color="butter" size={15} />
          </View>
        </Tile>

        {!stars && (
        <View style={{ marginTop: space[3], flexDirection: "row", gap: space[3] }}>
          <Tile color="butter" padding={16} style={{ flex: 1 }} onPress={() => router.push("/model")}>
            <TileFigure value={free?.available ? freeLeft(free) : "–"} unit={free?.available ? ` / ${free.limit}` : undefined} label={m.freeTile} />
          </Tile>
          <Tile color="mint" padding={16} style={{ flex: 1 }} onPress={() => router.navigate("/library")}>
            <TileFigure value={libraries ?? "–"} label={m.librariesTile} />
          </Tile>
        </View>
        )}

        <T variant="eyebrow" style={{ marginTop: space[5], marginBottom: space[2], marginLeft: space[1] }}>{t.settings.navGroups.account}</T>
        <View style={listCard}>
          <View style={{ paddingHorizontal: space[4] }}>
            <Row label={m.nickname} value={profile ? shownName(profile) : ""} open={open === "nickname"} onPress={() => toggle("nickname")}>
              <View style={{ flexDirection: "row", gap: space[2], alignItems: "center" }}>
                <TextInput
                  value={nickname}
                  onChangeText={setNicknameText}
                  placeholder={p.nicknamePlaceholder(profile?.provider_name ?? "")}
                  placeholderTextColor={ui.soft}
                  maxLength={40}
                  accessibilityLabel={m.nickname}
                  style={{ flex: 1, height: 40, paddingHorizontal: space[3], borderRadius: radius.pill, borderWidth: border.hair, borderColor: ui.line, backgroundColor: ui.paper, ...typo[15], fontFamily: font.regular, color: ui.ink }}
                />
                <Button
                  label={p.save}
                  height={40}
                  disabled={!!busy || !profile || nickname.trim() === shownName(profile)}
                  onPress={() => run("other", () => setNickname(nicknameToSave(nickname, profile))).then(() => setOpen(null))}
                />
              </View>
            </Row>
            {/* 模型和用量: 单独一页 (app/model.tsx). 右边写现在用的是什么: 一直用自己的 key 就写 key, 否则写免费回答还剩几次 */}
            <Row
              label={m.modelUsage}
              value={(() => {
                // 和网页提问框的 ⓘ 同一条规则 (@askfolio/core/quota)
                if (!llm) return "";
                const q = quotaSummary(llm);
                if (q.kind === "own") return `${m.ownKeyShort} · ${q.model}`;
                // 开着星星: 免费的部分就是星星, 写还剩几颗
                if (stars) return t.stars.chip.left(spendable(stars));
                return q.kind === "free" ? m.freeLeft(q.left, q.limit) : m.freeOff;
              })()}
              onPress={() => router.push("/model")}
              navigate
              last={!localeSwitch}
            />
            {/* 回答语言、界面语言: 先不放 (只支持英文; 回答一律跟提问的语言), 开关在 src/i18n.tsx */}
            {localeSwitch && (
            <Row label={m.answerLanguage} value={llm ? langs[llm.answer.language] : ""} open={open === "answer"} onPress={llm ? () => toggle("answer") : undefined}>
              <Choices
                options={(["auto", "en", "zh"] as const).map((v) => ({ value: v, label: langs[v] }))}
                value={llm?.answer.language ?? "auto"}
                onPick={(language) => saveAnswer({ language })}
              />
              <T variant="small" style={{ marginTop: space[2] }}>
                {llm?.answer.language === "auto" ? t.settings.answerPrefs.languageAuto : t.settings.answerPrefs.languageFixed}
              </T>
            </Row>
            )}
            {localeSwitch && (
            <Row label={m.appLanguage} value={m.appLanguages[choice]} open={open === "app"} onPress={() => toggle("app")} last>
              <Choices<LocaleChoice>
                options={(["auto", "en", "zh"] as const).map((v) => ({ value: v, label: m.appLanguages[v] }))}
                value={choice}
                onPick={choose}
              />
            </Row>
            )}
          </View>
        </View>

        {/* 学习: 偏好 (回答长度、题型、每轮题数) 单独一页 (app/preferences.tsx), 和网页设置页的 Preferences 一样; 以后加新的设置也放那里 */}
        <T variant="eyebrow" style={{ marginTop: space[5], marginBottom: space[2], marginLeft: space[1] }}>{t.settings.navGroups.study}</T>
        <View style={listCard}>
          <View style={{ paddingHorizontal: space[4] }}>
            <Row
              label={t.settings.tabs.preferences}
              value={llm && learn ? `${t.settings.answerPrefs.lengths[llm.answer.length].label} · ${m.perRound(learn.round_length)}` : ""}
              onPress={() => router.push("/preferences")}
              navigate
              last
            />
          </View>
        </View>

        {note && <T variant="small" color={note.error ? ui.danger : ui.graphite} style={{ marginTop: space[3], textAlign: "center" }}>{note.text}</T>}

        {/* 发送反馈 (写邮件) + 隐私政策 / 用户协议 / 帮助与支持: 网页上的公开页面 (App Store Connect 填的也是这三个网址) */}
        <T variant="eyebrow" style={{ marginTop: space[5], marginBottom: space[2], marginLeft: space[1] }}>{m.aboutGroup}</T>
        <View style={listCard}>
          <View style={{ paddingHorizontal: space[4] }}>
            <Row label={m.feedback} value="" onPress={sendFeedback} navigate />
            {(["privacy", "terms", "support"] as const).map((page, i) => (
              <Row key={page} label={legal[page]} value="" onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/${page}`)} navigate last={i === 2} />
            ))}
          </View>
        </View>

        <View style={{ marginTop: space[4], alignItems: "center" }}>
          <Button variant="plain" label={m.signOut} onPress={signOut} />
          <Button variant="plain" label={t.settings.account.delete} color={ui.remove} onPress={() => setRemoving({ busy: false, error: null })} />
        </View>

        <ConfirmSheet
          open={removing !== null}
          onClose={() => setRemoving(null)}
          title={t.settings.account.confirmTitle}
          body={t.settings.account.confirmBody}
          confirm={t.settings.account.delete}
          keep={t.settings.account.keep}
          busy={removing?.busy}
          error={removing?.error}
          onConfirm={removeAccount}
        />
        <StarSheet open={starSheet} onClose={() => setStarSheet(false)} balance={stars} onPacks={openPacks} />
      </Screen>
  );
}
