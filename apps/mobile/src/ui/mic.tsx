/**
 * 语音作答的麦克风按钮: 用手机系统自带的语音识别 (iOS 的 Speech, 安卓的 SpeechRecognizer), 边说边出字,
 * 字填进旁边的输入框, 用户看一眼、能改, 再提交 —— 识别错了不会直接被判错. 批改照旧 (后端看到的只是文字).
 * 识别前要告诉它语言: 默认按题目猜, 旁边「中 / EN」可以切换 (记在本机). 还告诉它题目里的术语 (contextualStrings).
 * 说完后交给后端校对 (polish): 对照题目和原文改掉听错的字, 比如被听成「玩排骨」的 webpack.
 *
 * 用的是 expo-speech-recognition (原生模块): Expo Go 里没有它, 要用开发版 App 跑 (见 apps/mobile/README.md).
 * 没有这个模块 (Expo Go) 或者系统说用不了 (没开权限, 浏览器不支持) 时, 按钮不显示, 照样可以打字.
 * 网页预览里它用的是浏览器自带的语音识别 (Chrome / Safari).
 */

import { Feather } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { defaultSpeechLang, SPEECH_LANG_LABEL, SPEECH_LANG_NAME, type SpeechLang, speechHints } from "@askfolio/core/speech";
import { ActivityIndicator, Alert, Animated, Easing, Platform, Pressable, Text, View } from "react-native";
import { loadSetting, saveSetting } from "@/auth/storage";
import { useLocale, useT } from "@/i18n";
import { alpha, alphas, font, iconSize, radius, space, typo, ui } from "@/theme";

type SpeechModule = typeof import("expo-speech-recognition").ExpoSpeechRecognitionModule;

// 在 Expo Go 里 import 这个包就会因为找不到原生模块而报错: 包一层 try, 拿不到就当没有.
// iOS 上不再用 isRecognitionAvailable() 决定显不显示按钮: 它查的是「手机当前地区的语言」
// (SFSpeechRecognizer() 用系统的 Locale), 比如语言中文、地区美国 (zh_US) 就返回 false, 按钮整个消失 ——
// 可我们开始识别时明确指定 zh-CN / en-US, 这两种 iOS 都支持. 真用不了 (关了听写、没网) 时, 点了会由 error 事件说明原因.
// 安卓和网页照旧查: 安卓查的是手机有没有语音识别服务, 网页查浏览器支不支持.
function loadSpeech(): SpeechModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-speech-recognition") as typeof import("expo-speech-recognition");
    const speech = mod.ExpoSpeechRecognitionModule;
    return Platform.OS === "ios" || speech.isRecognitionAvailable() ? speech : null;
  } catch {
    return null;
  }
}

const Speech = loadSpeech();

const LANG_KEY = "speech-lang";

export const speechAvailable = Speech !== null;

/**
 * value / onChange: 旁边那个输入框的值. 开始说话时记下已经写了的, 识别出来的字接在后面.
 * size: 按钮直径.
 * look: outlined = 白底细边的圆 + 旁边一个语言标签 (练习里「用自己的话讲」, 默认);
 *       plain = 只有一个麦克风图标, 不画圆、不放标签 (提问框里, 2026-11-29 作者选的方案 C).
 *       plain 时换语言改成**长按**麦克风; 听中文时图标右上角一个小「中」, 听英文 (默认) 什么都不加.
 */
export function MicButton({ value, onChange, disabled, size = 36, label, prompt, polish, look = "outlined" }: {
  look?: "outlined" | "plain";
  /** 说完后的校对 (对照题目和原文改掉听错的字); 返回改好的整段文字 */
  polish?: (text: string) => Promise<string>;
  /** 题目: 用来猜听哪种语言 (题目里有中文就听中文, 见 @askfolio/core/speech) */
  prompt: string;
  value: string;
  onChange: (text: string) => void;
  disabled?: boolean;
  size?: number;
  /** 读屏用: 「说出你的回答」 */
  label: string;
}) {
  const locale = useLocale();
  const t = useT().learn.explain;
  const e = t.speechErrors;
  const [listening, setListening] = useState(false);
  // 点了到系统真正开始收音 (audiostart) 之间按钮保持原样, 收音了才变红: 红色就是「可以说了」, 不然开头几个字会漏
  const [recording, setRecording] = useState(false);
  const live = listening && recording;
  // 听哪种语言: 用户切换过的 (记在本机) → 按题目猜. 不告诉识别引擎的话, 说中文会被听成一串英文
  const [lang, setLang] = useState<SpeechLang>(() => defaultSpeechLang(prompt, locale));
  useEffect(() => {
    loadSetting(LANG_KEY)
      .then((v) => (v === "zh-CN" || v === "en-US") && setLang(v))
      .catch(() => null);
  }, []);
  function switchLang() {
    const next: SpeechLang = lang === "zh-CN" ? "en-US" : "zh-CN";
    setLang(next);
    saveSetting(LANG_KEY, next).catch(() => null);
  }
  const base = useRef("");
  const polishRef = useRef(polish);
  polishRef.current = polish;
  const done = useRef("");
  const latest = useRef(""); // 现在输入框里的整段 (说完后拿去校对)
  const [polishing, setPolishing] = useState(false);
  const langRef = useRef<SpeechLang>("en-US");
  const pulse = useRef(new Animated.Value(0)).current;

  // 识别出来的字 (说的过程中会不断更新, 最后一次是定稿): 接在开始说话前已经写了的后面
  useEffect(() => {
    if (!Speech) return;
    const subs = [
      Speech.addListener("audiostart", () => setRecording(true)),
      // 一次说话会被分成好几段: 停顿一下, 这一段就定稿 (isFinal), 接着开新的一段.
      // 定稿的段攒在 done 里, 还在说的那段只显示. 以前每次用最新一段整个替换, 停顿后前面的字就没了
      Speech.addListener("result", (ev) => {
        const text = ev.results[0]?.transcript ?? "";
        // 段和段之间: 英文加空格, 中文直接接上
        const sep = langRef.current === "zh-CN" ? "" : " ";
        if (ev.isFinal) done.current += (done.current ? sep : "") + text;
        const said = ev.isFinal ? done.current : `${done.current}${done.current && text ? sep : ""}${text}`;
        const head = base.current.trimEnd();
        latest.current = head ? `${head} ${said}` : said;
        onChange(latest.current);
      }),
      // 说完了: 对照题目和原文改掉听错的字 (中英混说时英文术语常被听成汉字)
      Speech.addListener("end", () => {
        setListening(false);
        setRecording(false);
        if (!polishRef.current || !done.current) return;
        setPolishing(true);
        polishRef.current(latest.current)
          .then((fixed) => onChange(fixed))
          .finally(() => setPolishing(false));
      }),
      // 出错: 告诉用户原因 (以前什么都不说, 看起来像「没反应」); 用户自己停的 (aborted) 不算
      Speech.addListener("error", (ev) => {
        setListening(false);
        setRecording(false);
        if (ev.error === "aborted") return;
        const code = ev.error;
        Alert.alert(
          code === "not-allowed" || code === "service-not-allowed"
            ? e.denied
            : code === "audio-capture"
              ? e.noMic
              : code === "network"
                ? e.network
                : code === "no-speech" || code === "speech-timeout"
                  ? e.noSpeech
                  : e.other,
        );
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [onChange, e]);

  // 离开页面时停下, 不然麦克风还开着
  useEffect(() => () => Speech?.abort(), []);

  // 听的时候按钮外面一圈红色一呼一吸
  useEffect(() => {
    if (!live) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [live, pulse]);

  if (!Speech) return null;

  async function toggle() {
    if (!Speech) return;
    if (listening) {
      Speech.stop(); // 会再来一次定稿的结果, 然后 end
      return;
    }
    const { granted } = await Speech.requestPermissionsAsync();
    if (!granted) return Alert.alert(e.denied);
    base.current = value;
    done.current = "";
    langRef.current = lang;
    setListening(true);
    Speech.start({
      lang,
      interimResults: true, // 边说边出字
      continuous: true, // 说完一句不自动停, 用户点一下才停 (讲解一般不止一句)
      addsPunctuation: true,
      // 事先告诉识别引擎可能出现哪些词 (题目里的英文术语、引号里的名字), 中英混说时没那么容易听成别的字
      contextualStrings: speechHints(prompt),
    });
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
      {/* 听哪种语言: 猜得不对时点一下 (简洁样式不放这个标签, 改成长按麦克风) */}
      {look === "outlined" && (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.speechLanguage(SPEECH_LANG_NAME[lang])}
        disabled={disabled || listening}
        onPress={switchLang}
        style={{ minWidth: 30, height: 30, paddingHorizontal: space[1.5], borderRadius: radius.pill, alignItems: "center", justifyContent: "center", opacity: disabled || listening ? 0.4 : 1 }}
      >
        <Text style={{ ...typo[12], fontFamily: font.mono, color: ui.graphite }}>{SPEECH_LANG_LABEL[lang]}</Text>
      </Pressable>
      )}
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={look === "plain" ? t.speechLanguageHold(SPEECH_LANG_NAME[lang]) : undefined}
      accessibilityState={{ selected: listening, disabled }}
      onPress={toggle}
      onLongPress={look === "plain" && !listening ? switchLang : undefined}
      disabled={disabled || polishing}
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : 1 }}
    >
      {live && (
        <Animated.View
          style={{
            position: "absolute",
            width: size,
            height: size,
            borderRadius: radius.pill,
            backgroundColor: alpha(ui.danger, alphas[20]),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
          }}
        />
      )}
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: radius.pill,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: live ? ui.danger : look === "plain" ? "transparent" : ui.paper,
          borderWidth: live || look === "plain" ? 0 : 1,
          borderColor: ui.line,
        }}
      >
        {polishing ? (
          <ActivityIndicator size="small" color={ui.graphite} />
        ) : (
          <Feather
            name={live ? "square" : "mic"}
            size={live ? iconSize[14] : look === "plain" ? iconSize[20] : iconSize[16]}
            color={live ? ui.onFill : look === "plain" ? ui.graphite : ui.ink}
          />
        )}
      </Animated.View>
      {/* 简洁样式听中文时: 右上角一个小「中」(长按换回英文) */}
      {look === "plain" && !live && lang === "zh-CN" && (
        <Text style={{ position: "absolute", top: 0, right: 0, ...typo[11], fontFamily: font.medium, color: ui.brand }}>{SPEECH_LANG_LABEL[lang]}</Text>
      )}
    </Pressable>
    </View>
  );
}
