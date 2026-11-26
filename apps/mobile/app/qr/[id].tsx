/**
 * 扫码登录网页的确认页 (流程见后端 app/modules/auth/services/qr.py, 设计见 docs/ideas/account/app-unlock-qr-login.md).
 *
 * 两条路进来: App 里点右上角的扫码图标扫到二维码 (app/scan.tsx),
 * 或者用 iPhone 自带的相机扫: 二维码是 askfolio://qr/<id>, 系统直接打开这一页.
 *
 * 进来就告诉后端「扫到了」(网页显示「请在手机上确认」), 拿到网页的浏览器名给用户看.
 * 扫码本身不登录: 必须点「确认登录」. 防骗: 别人把自己网页上的二维码发给你, 你一确认他就进了你的账号,
 * 所以这一页写清楚「只有你自己刚打开了登录页才确认」.
 * 和用 AI 前的同意页同一套样子: 淡紫头图、大标题、一张白卡、底部墨黑主按钮 + 灰字取消.
 */

import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { approveQrLogin, rejectQrLogin, scanQrLogin } from "@/api/client";
import { errorText } from "@/api/error-text";
import { displayName, useSession } from "@/auth/session";
import { PhoneArt } from "@/features/welcome/intro-art";
import { useT } from "@/i18n";
import { alpha, alphas, column, COLUMN_MAX, iconSize, radius, space, typo, ui } from "@/theme";
import { listCard, tint } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { OnTile, onTile } from "@/ui/on-tile";
import { T } from "@/ui/text";

type State = { at: "loading" } | { at: "ask"; device: string } | { at: "done" } | { at: "error"; message: string };

export default function QrConfirm() {
  const t = useT();
  const q = t.mobile.qr;
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession();
  const insets = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, COLUMN_MAX);
  const [state, setState] = useState<State>({ at: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    scanQrLogin(id)
      .then((r) => setState({ at: "ask", device: r.device }))
      .catch((e) => setState({ at: "error", message: errorText(e, t) }));
    // 只在进来时扫一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  async function confirm() {
    setBusy(true);
    try {
      await approveQrLogin(id);
      setState({ at: "done" });
    } catch (e) {
      setState({ at: "error", message: errorText(e, t) });
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    void rejectQrLogin(id).catch(() => {}); // 取消失败也不要紧: 二维码 2 分钟后自己过期
    close();
  }

  const account = session.status === "signedIn" ? displayName(session.user, t.common.header.phoneUser) : "";
  const title = state.at === "done" ? q.doneTitle : q.confirmTitle;
  const sub = state.at === "done" ? q.doneBody : state.at === "error" ? state.message : q.confirmBody;

  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      <ScrollView contentContainerStyle={{ ...column, paddingBottom: space[6] }}>
        <PhoneArt width={width} height={insets.top + 170} />
        <View style={{ paddingHorizontal: space[5], paddingTop: space[6] }}>
          <T variant="display" style={{ ...typo[30] }}>{title}</T>
          <T variant="small" color={state.at === "error" ? ui.danger : alpha(ui.ink, alphas[60])} style={{ marginTop: space[1.5], ...typo[15] }}>
            {sub}
          </T>

          {state.at === "ask" && (
            <View style={{ ...listCard, marginTop: space[5], paddingHorizontal: space[4] }}>
              {[
                { icon: "monitor" as const, color: "sky" as const, label: q.device, value: state.device },
                { icon: "user" as const, color: "butter" as const, label: q.account, value: account },
              ].map((row, i) => (
                <View key={row.label} style={{ flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[3], borderTopWidth: i ? 1 : 0, borderColor: ui.line }}>
                  <View style={{ width: 34, height: 34, borderRadius: radius.sm, backgroundColor: tint(row.color, 0.45), alignItems: "center", justifyContent: "center" }}>
                    <OnTile>
                      <Feather name={row.icon} size={iconSize[16]} color={onTile.ink} />
                    </OnTile>
                  </View>
                  <T variant="small" style={{ ...typo[13] }}>{row.label}</T>
                  <T variant="body" style={{ flex: 1, textAlign: "right", ...typo[15] }} numberOfLines={1}>{row.value}</T>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <View style={{ ...column, paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: insets.bottom + space[3] }}>
        {state.at === "ask" || state.at === "loading" ? (
          <>
            <Button label={q.confirm} height={54} busy={busy || state.at === "loading"} onPress={confirm} />
            <Button variant="plain" label={q.cancel} onPress={cancel} />
          </>
        ) : (
          <Button label={q.done} height={54} onPress={close} />
        )}
      </View>
    </View>
  );
}
