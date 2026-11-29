# 旁白 (Gemini 语音合成): python3 gen.py <out.wav> "<文字>"
# 和原来那 7 句完全同一套设置 (2026-11-25 定): 模型 gemini-3.1-flash-tts-preview, 声音 Zephyr,
# 语气 "Say cheerfully, in a clear, bright and lively voice". 换模型或语气, 音色就和别的句子对不上.
import base64, json, sys, urllib.request, wave

MODEL = "gemini-3.1-flash-tts-preview"
VOICE = "Zephyr"
STYLE = "Say cheerfully, in a clear, bright and lively voice"
KEY = [l.split("=", 1)[1].strip().strip('"\'') for l in open("/Users/doudou/work/askfolio/services/api/.env") if l.startswith("ASKFOLIO_LLM_API_KEY=")][0]

out, text = sys.argv[1], sys.argv[2]
body = {"contents": [{"parts": [{"text": f"{STYLE}: {text}"}]}],
        "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}}}}
r = urllib.request.Request(f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={KEY}",
                           data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
d = json.load(urllib.request.urlopen(r, timeout=300))
part = d["candidates"][0]["content"]["parts"][0]["inlineData"]
raw = base64.b64decode(part["data"])
if raw[:4] == b"RIFF":
    open(out, "wb").write(raw)  # 已经是完整的 WAV
else:  # 裸的 PCM (audio/L16;rate=24000)
    rate = int(part["mimeType"].split("rate=")[1].split(";")[0]) if "rate=" in part["mimeType"] else 24000
    with wave.open(out, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(raw)
with wave.open(out) as w:
    print(out, round(w.getnframes() / w.getframerate(), 2), "s")
