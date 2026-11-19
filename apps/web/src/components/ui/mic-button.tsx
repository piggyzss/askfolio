"use client";

/**
 * 语音作答的麦克风 (问答题的输入框旁边): 用浏览器自带的语音识别 (Web Speech API), 边说边出字,
 * 字接在输入框已有内容的后面, 用户看一眼、能改, 再提交. 批改照旧 (后端看到的只是文字).
 * 识别前要告诉它语言 (不然中文会被听成一串英文): 默认按题目猜, 旁边「中 / EN」可以切换.
 * 说完后交给后端校对 (polish): 对照题目和原文改掉听错的字, 比如被听成「玩排骨」的 webpack.
 *
 * 只在浏览器支持时出现 (Chrome, Edge, Safari). 桌面 App (Electron) 里不出现:
 * Electron 的这个接口要连 Google 的语音服务, 用不了. 手机 App 用的是手机系统的识别 (apps/mobile/src/ui/mic.tsx).
 */

import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/components/layout/locale-provider";
import { MicIcon } from "@/components/ui/icons";
import { desktopBridge } from "@/lib/desktop";
import { defaultSpeechLang, SPEECH_LANG_LABEL, SPEECH_LANG_NAME, type SpeechLang } from "@askfolio/core/speech";

// 浏览器的语音识别: 标准名字和 Chrome / Safari 的带前缀名字; TypeScript 自带的 DOM 类型里没有它, 这里只写用到的几样
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onsoundstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined" || desktopBridge()) return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

type SpeechErrors = { denied: string; noMic: string; network: string; noSpeech: string; noSound: string; noReply: string; other: string };

// 开始收音这么久还一个字都没有: 停下来, 告诉用户卡在哪 (浏览器这时往往不报错, 一直「在听」)
const WATCHDOG_MS = 8000;

// 浏览器报的错误码 → 给用户看的一句话 (以前吞掉了, 用户只看到「没反应」)
function speechError(code: string, t: SpeechErrors): string {
  if (code === "not-allowed" || code === "service-not-allowed") return t.denied;
  if (code === "audio-capture") return t.noMic;
  if (code === "network") return t.network;
  if (code === "no-speech") return t.noSpeech;
  return t.other;
}

const LANG_KEY = "askfolio-speech-lang";

function savedLang(): SpeechLang | null {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === "zh-CN" || v === "en-US" ? v : null;
  } catch {
    return null;
  }
}

export function MicButton({ value, onChange, disabled, label, stopLabel, errors, prompt, langLabel, polish, polishingLabel }: {
  /** 说完后的校对 (对照题目和原文改掉听错的字); 返回改好的整段文字 */
  polish?: (text: string) => Promise<string>;
  polishingLabel?: string;
  /** 题目: 用来猜听哪种语言 (题目里有中文就听中文) */
  prompt: string;
  /** 切换按钮的说明: 「现在按中文识别，点一下切换」 */
  langLabel: (name: string) => string;
  value: string;
  onChange: (text: string) => void;
  disabled?: boolean;
  label: string;
  stopLabel: string;
  errors: SpeechErrors;
}) {
  const locale = useLocale();
  // 支不支持只能在浏览器里判断: 服务端渲染时先不显示, 挂载后再决定 (不会和服务端的 HTML 对不上)
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  // 点了麦克风到浏览器真正开始收音之间有一小段 (连识别服务、开麦克风): 这时按钮保持原样,
  // 真开始收音 (audiostart) 才变红 —— 红色就是「可以说了」. 以前一点就变红, 用户马上开口, 开头几个字落在这段空档里漏掉了.
  // 中间不放「准备中」之类的过渡样子: 这段通常不到一秒, 过渡样子只会一闪而过
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [polishing, setPolishing] = useState(false);
  // 听哪种语言: 用户切换过的 (记在本机) → 按题目猜 (见 @askfolio/core/speech)
  const [lang, setLang] = useState<SpeechLang>(() => defaultSpeechLang(prompt, locale));
  useEffect(() => {
    const saved = savedLang();
    if (saved) setLang(saved);
  }, []);
  function switchLang() {
    const next: SpeechLang = lang === "zh-CN" ? "en-US" : "zh-CN";
    setLang(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {}
  }
  const rec = useRef<Recognition | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 这一次收音的状态 (一次收音里会一句一句地开好几个识别); 点停止 / 卸载时用它叫停
  const session = useRef({ stopped: false, done: "", heard: false, gotText: false, quiet: 0, text: "" });

  useEffect(() => {
    setSupported(recognitionCtor() !== null);
    return () => {
      session.current.stopped = true;
      rec.current?.abort();
      if (watchdog.current) clearTimeout(watchdog.current);
    };
  }, []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      // 用户点了停止: 不再接着听下一句, 当前这句说完 (stop 会给出定稿) 就结束
      session.current.stopped = true;
      rec.current?.stop();
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    setError(null);
    const head = value.trimEnd();
    // 一次只识别一句 (不用连续模式): Chrome 的连续模式在中文里, 停顿后会把结果列表清空重来,
    // 「这次从第几段开始变化」的编号也不可靠 (试过: 停顿后字消失, 或者说两个字就卡住).
    // 所以每句话单独识别: 这句说完 (停顿) 就定稿, 攒进 done, 然后自动接着听下一句, 直到用户点停止.
    const state = { stopped: false, done: "", heard: false, gotText: false, quiet: 0, text: "" };
    session.current = state;
    const sep = lang === "zh-CN" ? "" : " ";
    const show = (live: string) => {
      const said = `${state.done}${state.done && live ? sep : ""}${live}`.trim();
      if (said) state.gotText = true;
      state.text = head ? `${head} ${said}` : said;
      onChange(state.text);
    };

    const listen = () => {
      const r = new Ctor();
      r.lang = lang;
      r.interimResults = true; // 边说边出字
      r.continuous = false; // 一句一句来 (见上面)
      let final = "";
      r.onresult = (e) => {
        // 只有一句: 列表里是这一句到现在的全部结果 (定稿的 + 还在变的). 每次都从整张列表重算, 不往上加 (加会重复)
        let live = "";
        final = "";
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) final += res[0]?.transcript ?? "";
          else live += res[0]?.transcript ?? "";
        }
        show(`${final}${live}`);
      };
      r.onaudiostart = () => setRecording(true);
      r.onsoundstart = () => {
        state.heard = true;
      };
      r.onerror = (e) => {
        if (e.error === "no-speech") {
          state.quiet += 1; // 这一句没听到人说话: 不算错, 接着听 (连续两次没声音再停)
          return;
        }
        if (e.error === "aborted") return;
        state.stopped = true;
        setError(speechError(e.error, errors));
      };
      r.onend = () => {
        if (final) {
          state.done = `${state.done}${state.done ? sep : ""}${final}`.trim();
          state.quiet = 0;
          show("");
        }
        // 接着听下一句; 用户点了停止、出错、或者连着两句都没声音 (约十几秒没说话) 就结束
        if (!state.stopped && session.current === state && state.quiet < 2) listen();
        else {
          setListening(false);
          setRecording(false);
          if (watchdog.current) clearTimeout(watchdog.current);
          // 说完了: 对照题目和原文改掉听错的字 (中英混说时英文术语常被听成汉字)
          if (polish && state.gotText && session.current === state) {
            setPolishing(true);
            polish(state.text)
              .then((fixed) => session.current === state && onChange(fixed))
              .finally(() => setPolishing(false));
          }
        }
      };
      rec.current = r;
      r.start(); // 第一次会弹出浏览器的麦克风授权
    };

    listen();
    setListening(true);
    setRecording(false);
    if (watchdog.current) clearTimeout(watchdog.current);
    // 看门狗: 开始收音这么久一个字都没出, 停下来告诉用户卡在哪 (收到声音 = 识别服务没回应; 没收到 = 声音没进来)
    watchdog.current = setTimeout(() => {
      if (state.gotText) return;
      state.stopped = true;
      rec.current?.abort();
      setListening(false);
      setRecording(false);
      setError(state.heard ? errors.noReply : errors.noSound);
    }, WATCHDOG_MS);
  }


  return (
    <span className="relative inline-flex items-center gap-1">
      {/* 听哪种语言: 猜得不对时点一下 */}
      <button
        type="button"
        onClick={switchLang}
        disabled={disabled || listening || polishing}
        aria-label={langLabel(SPEECH_LANG_NAME[lang])}
        title={langLabel(SPEECH_LANG_NAME[lang])}
        className="h-7 min-w-7 rounded-full px-1.5 font-mono text-xs text-graphite transition hover:text-ink focus-ring disabled:opacity-40"
      >
        {SPEECH_LANG_LABEL[lang]}
      </button>
      {polishing && <span className="text-xs text-graphite">{polishingLabel}</span>}
      <button
        type="button"
        onClick={toggle}
        disabled={disabled || polishing}
        aria-label={listening ? stopLabel : label}
        aria-pressed={listening}
        title={listening ? stopLabel : label}
        className={`grid size-9 place-items-center rounded-full border transition focus-ring disabled:opacity-40 ${
          listening && recording
            ? "animate-pulse border-danger bg-danger text-on-fill"
            : "border-line bg-surface text-graphite hover:text-ink"
        }`}
      >
        <MicIcon />
      </button>
      {/* 出错时在按钮上方说清楚原因 (权限、没有麦克风、连不上识别服务、没听到声音) */}
      {error && (
        <span role="alert" className="absolute right-0 bottom-full mb-2 w-64 rounded-xl border border-line bg-surface px-3 py-2 text-xs leading-relaxed text-danger shadow-card">
          {error}
        </span>
      )}
    </span>
  );
}
