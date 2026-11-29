// 录屏用的假语音识别 (注入到页面里): 录屏的 Chrome 没法真的说话.
// 点麦克风 → 把 window.__SAY 里的一句话按词「识别」出来 (先是边说边出的中间结果, 最后一条定稿),
// 事件的格式和浏览器自带的 webkitSpeechRecognition 一样, App 里走的是真实的语音作答流程.
(() => {
  class FakeRecognition extends EventTarget {
    constructor() { super(); this.lang = "en-US"; this.interimResults = true; this.continuous = false; this._timers = []; }
    _emit(type, extra = {}) { const ev = new Event(type); Object.assign(ev, extra); this.dispatchEvent(ev); const h = this["on" + type]; if (typeof h === "function") h.call(this, ev); }
    start() {
      const text = window.__SAY || "Why do chatbots make things up?";
      const words = text.split(" ");
      const step = window.__SAY_STEP || 260;
      const at = (ms, fn) => this._timers.push(setTimeout(fn, ms));
      at(50, () => { this._emit("start"); this._emit("audiostart"); this._emit("soundstart"); this._emit("speechstart"); });
      words.forEach((_, i) => at(400 + i * step, () => {
        const r = [{ transcript: words.slice(0, i + 1).join(" "), confidence: 0.9 }]; r.isFinal = false;
        this._emit("result", { resultIndex: 0, results: [r] });
      }));
      const end = 400 + words.length * step + 500;
      at(end, () => {
        const r = [{ transcript: text, confidence: 0.95 }]; r.isFinal = true;
        this._emit("result", { resultIndex: 0, results: [r] });
        this._emit("speechend"); this._emit("soundend"); this._emit("audioend"); this._emit("end");
      });
    }
    stop() { /* 说完会自己结束 */ }
    abort() { this._timers.forEach(clearTimeout); this._emit("end"); }
  }
  window.webkitSpeechRecognition = FakeRecognition;
  window.SpeechRecognition = FakeRecognition;
})();
