# 完整版的配乐 (代码合成, 可以商用): python3 mainmusic.py <full-voice.json> <片头偏移秒> <out.wav>
# 按段落起伏: 痛点 (低、稀疏) → Folio 登场 (明亮琶音) → agent 段 (加一层高音节奏) → 结尾钟声和弦
import json, sys
import os; src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../films/source/audio.py")).read().split("# ---- Paper Plane")[0]
exec(src)
cfg = json.load(open(sys.argv[1])); OFF = float(sys.argv[2]); out = sys.argv[3]
T = {k: v + OFF for k, v in cfg["T"].items()}
D = T["end"] + 0.5
b = np.zeros(int(D * SR))
bpm = 104; beat = 60 / bpm
# 痛点: 两个低音 + 一个不和谐的小二度, 稀疏
for j, t0 in enumerate([T["A"] + 0.1, T["A"] + 1.4, T["A"] + 2.6]):
    put(b, tone(N(45 - j), 1.6, 0.02, 0.9, harm=(1, 0.3)), t0, 0.22)
    put(b, pluck(N(64 + [0, 1, 0][j]), 0.8, 0.3), t0 + 0.3, 0.08)
# 登场之后: 五声音阶琶音 + 低音, 和弦 I–vi–IV–V
pent = [0, 2, 4, 7, 9]; chords = [0, -3, 5, 7]; pattern = [0, 2, 4, 2, 3, 2, 4, 1]
root = 62
t, i = T["B"], 0
while t < T["G"] + 0.5:
    ch = chords[int((t - T["B"]) / (beat * 8)) % 4]
    deg = pattern[i % 8]
    n = root + 12 + ch + pent[deg]
    g = 0.11 if t < T["B"] + 2 else 0.14
    put(b, pluck(N(n), 0.5, 0.22) * 0.5, t, g)
    if i % 4 == 0: put(b, tone(N(root - 12 + ch), beat * 3.5, 0.01, 0.5, harm=(1, 0.2)), t, 0.12)
    # agent 段: 每个八分音符再加一个很轻的高音, 节奏感更强
    if T["E"] <= t < T["F"]: put(b, bell(N(n + 24), 0.3), t + beat / 4, 0.035)
    t += beat / 2; i += 1
# 登场那一下: 一串上行的亮音
for j, n in enumerate([74, 76, 79, 83, 86]): put(b, bell(N(n), 0.8), T["B"] + 0.05 + j * 0.06, 0.06)
# 结尾和弦
for j, n in enumerate([0, 4, 7, 12, 16]): put(b, bell(N(74 + n), 2.6), T["G"] + 0.6 + j * 0.07, 0.12)
fi = int(0.6 * SR); s0 = int(T["B"] * SR); b[s0:s0 + fi] *= np.linspace(0.3, 1, fi)
write(out, b)
print("music", round(D, 2))
