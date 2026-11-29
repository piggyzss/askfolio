# 三部短片的配乐和音效, 全部用代码合成 (没有采样, 可以商用). python3 audio.py → plane.wav highlight.wav night.wav
import numpy as np, wave
SR = 48000
rng = np.random.default_rng(3)
def tt(d): return np.arange(int(d * SR)) / SR
def env(d, a=0.005, r=0.2):
    x = tt(d); return np.minimum(x / a, 1) * np.exp(-np.maximum(x - a, 0) / r)
def tone(f, d, a=0.005, r=0.2, f2=None, harm=(1, 0.3, 0.1), vib=0):
    x = tt(d); fr = f if f2 is None else f * (f2 / f) ** (x / d)
    if vib: fr = fr * (1 + vib * np.sin(2 * np.pi * 6 * x))
    ph = 2 * np.pi * np.cumsum(np.ones_like(x) * fr) / SR
    s = sum(h * np.sin((i + 1) * ph) for i, h in enumerate(harm))
    return s * env(d, a, r)
def noise(d, lo=1, hi=24, a=0.01, r=0.1, shape=None):
    n = rng.standard_normal(int(d * SR))
    for _ in range(lo): n = np.convolve(n, np.ones(hi) / hi, "same")   # 低通: 越多越闷
    e = env(d, a, r) if shape is None else shape(tt(d) / d)
    return n * e * 3
def pluck(f, d=0.6, r=0.25):   # 拨弦: 基音 + 泛音, 泛音衰减更快
    x = tt(d); return (np.sin(2 * np.pi * f * x) * np.exp(-x / r) + 0.35 * np.sin(4 * np.pi * f * x) * np.exp(-x / (r / 3)) + 0.12 * np.sin(6 * np.pi * f * x) * np.exp(-x / (r / 5))) * np.minimum(x / 0.004, 1)
def bell(f, d=1.2): x = tt(d); return (np.sin(2 * np.pi * f * x) + 0.4 * np.sin(2 * np.pi * f * 2.76 * x) * np.exp(-x / 0.15)) * np.exp(-x / 0.45) * np.minimum(x / 0.003, 1)
def put(buf, s, t0, g=1.0):
    i = int(t0 * SR); j = min(len(buf), i + len(s))
    if j > i: buf[i:j] += s[: j - i] * g
N = lambda n: 440 * 2 ** ((n - 69) / 12)   # MIDI 音高 → 频率

def music(D, bpm, stop, root=60, kind="pluck", gain=0.16):
    """一段轻快的五声音阶琶音 + 低音, 到 stop 秒淡出"""
    b = np.zeros(int(D * SR)); beat = 60 / bpm
    pent = [0, 2, 4, 7, 9]
    chords = [0, -3, 5, 7]   # I vi IV V (按根音偏移)
    pattern = [0, 2, 4, 2, 3, 2, 4, 1]
    t, i = 0.0, 0
    while t < stop:
        ch = chords[int(t / (beat * 8)) % 4]
        deg = pattern[i % 8]
        n = root + 12 + ch + pent[deg] + (12 if deg == 4 and i % 16 > 8 else 0)
        put(b, (pluck(N(n), 0.5, 0.22) if kind == "pluck" else bell(N(n + 12), 1.0)) * 0.5, t, gain)
        if i % 4 == 0: put(b, tone(N(root - 12 + ch), beat * 3.5, 0.01, 0.5, harm=(1, 0.2)), t, gain * 0.9)
        t += beat / 2; i += 1
    fade = int(0.8 * SR); s = int(stop * SR)
    b[max(0, s - fade):s] *= np.linspace(1, 0, min(fade, s))
    b[s:] = 0
    return b
def ending(b, t0, root=72):   # 片尾和弦 (钟声)
    for j, n in enumerate([0, 4, 7, 12]): put(b, bell(N(root + n), 2.2), t0 + j * 0.06, 0.16)
def whoosh(d): return noise(d, 3, 30, shape=lambda u: np.sin(np.pi * u) ** 2)
def boing(t0, b, f=180, g=0.3): put(b, tone(f, 0.5, 0.003, 0.25, f2=f * 2.2, vib=0.08), t0, g)
def thud(t0, b, g=0.6): put(b, tone(90, 0.35, 0.002, 0.08, f2=45, harm=(1, 0.5)), t0, g); put(b, noise(0.12, 4, 40, 0.001, 0.03), t0, g * 0.6)
def ding(t0, b, f=1568, g=0.22): put(b, bell(f, 0.9), t0, g)
def sparkle(t0, b, g=0.08):
    for j, f in enumerate([2637, 3136, 3520, 4186, 4699]): put(b, bell(f, 0.5), t0 + j * 0.04, g)
def paper(t0, b, g=0.25): put(b, noise(0.09, 1, 6, 0.002, 0.03), t0, g)

def write(name, b):
    b = b / max(1e-9, np.abs(b).max()) * 0.6
    st = np.stack([b, b], 1)
    with wave.open(name, "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype(np.int16).tobytes())

# ---- Paper Plane (13.5 秒)
D = 13.5; b = music(D, 116, 11.3)
put(b, whoosh(1.6), 0.4, 0.35)                 # 别人的纸飞机飞过
ding(2.5, b)                                    # 想到了
for x in (3.4, 3.62, 3.84, 4.02): paper(x, b, 0.5)   # 折纸
put(b, whoosh(3.8), 4.25, 0.45)                 # 飞
put(b, tone(600, 0.6, 0.01, 0.3, f2=1200), 4.3, 0.06)
thud(8.0, b, 0.9); put(b, noise(0.4, 2, 14, 0.001, 0.12), 8.0, 0.5)   # BONK
boing(8.65, b, 160, 0.35)                       # 掉下来弹一下
put(b, tone(300, 2.0, 0.05, 1.5, vib=0.12, harm=(1, 0.3)), 8.7, 0.08)   # 晕
thud(9.2, b, 0.45); boing(9.25, b, 260, 0.25)   # 书落在头上
for x in (10.62, 10.75, 10.88): paper(x, b, 0.3)   # 甩甩头
ding(11.4, b, 2093, 0.2); ending(b, 11.9)
write("plane.wav", b)

# ---- Highlighter (13.5 秒)
D = 13.5; b = music(D, 124, 11.2, root=62)
def squeak(a, d, g=0.12): put(b, noise(d, 1, 3, 0.01, d, shape=lambda u: np.minimum(u * 10, 1) * np.minimum((1 - u) * 10, 1)), a, g); put(b, tone(1800, d, 0.01, d, f2=2100, harm=(1,)), a, g * 0.2)
boing(0.9, b, 300, 0.2); boing(1.15, b, 340, 0.2)   # 荧光笔跳进来
squeak(1.5, 0.7); squeak(2.5, 0.5)
for j in range(6): squeak(3.16 + j * 0.24, 0.18, 0.16)   # 狂画
put(b, tone(400, 0.6, 0.01, 0.2, f2=900), 4.65, 0.12)      # 冲向 Folio
squeak(5.05, 0.4, 0.2); boing(5.1, b, 140, 0.3)            # 在 Folio 身上划一道
put(b, tone(220, 0.35, 0.01, 0.15, f2=180), 5.65, 0.18)    # 哼
ding(6.25, b)                                               # 想到了
for j in range(3): thud(6.75 + j * 0.15, b, 0.25); boing(6.8 + j * 0.15, b, 260 + j * 60, 0.15)
for j in range(3): squeak(7.3 + j * 0.55, 0.42, 0.18); put(b, tone(N(76 + j * 3), 0.4), 7.3 + j * 0.55, 0.08)
put(b, whoosh(0.7), 9.0, 0.3); sparkle(9.3, b)
for j in range(4): put(b, pluck(N(84 + [0, 4, 7, 12][j]), 0.4), 9.9 + j * 0.25, 0.1)   # 排排站, 一人一个音
ending(b, 11.7, 74)
write("highlight.wav", b)

# ---- 2 a.m. (14 秒): 慢一点的音乐盒
D = 14.0; b = music(D, 76, 11.6, root=57, kind="bell", gain=0.12)
put(b, tone(1760, 0.12, 0.002, 0.05, harm=(1,)), 2.0, 0.12); put(b, tone(1760, 0.12, 0.002, 0.05, harm=(1,)), 2.18, 0.12)   # 时钟哔哔
put(b, tone(420, 1.3, 0.15, 0.9, f2=200, vib=0.04, harm=(1, 0.5, 0.25)), 2.85, 0.14)   # 哈欠
paper(1.05, b, 0.25)                                   # 翻页
put(b, tone(500, 0.18, 0.002, 0.06, f2=900), 5.4, 0.2)   # 惊醒
for j in range(5): put(b, noise(0.25, 2, 10, 0.05, 0.1), 7.7 + j * 0.27, 0.12)   # 闪卡飘下来
for j in range(4): put(b, bell(N(76 + [0, 2, 4, 7][j]), 1.0), 9.1 + j * 0.6 + 1.0, 0.12)   # z 变成字母
put(b, bell(2637, 0.7), 10.6, 0.12)                      # 月亮眨眼
put(b, noise(0.03, 0, 1, 0.001, 0.01), 11.6, 0.5); put(b, tone(2400, 0.04, 0.001, 0.01), 11.6, 0.5)   # 关灯
ending(b, 12.2, 69)
write("night.wav", b)
print("ok")

# ---- Copycat (12.5 秒)
D = 12.5; b = music(D, 120, 9.9, root=65)
for t0 in (0.3, 0.5): boing(t0, b, 260, 0.2)                       # 出场
def beep(t0, f=1200, g=0.12): put(b, tone(f, 0.1, 0.002, 0.05, harm=(1,)), t0, g)
L = 0.35
boing(1.2, b, 300, 0.22); beep(1.2 + L); boing(1.2 + L, b, 300, 0.15)          # 蹦
for t0 in (2.1, 2.6): paper(t0, b, 0.2); beep(t0 + L, 900)                     # 摆
put(b, tone(200, 0.3, 0.01, 0.2, f2=500), 3.4, 0.2); boing(3.7, b, 220, 0.25); beep(3.7 + L, 1500)   # 压扁弹高
put(b, whoosh(0.8), 4.7, 0.3)                                                   # 转两圈
put(b, tone(600, 0.9, 0.01, 0.8, f2=2400, vib=0.05), 4.7 + L, 0.12)             # 机器人转太快
thud(5.6 + L, b, 0.7)                                                           # 栽倒
for j in range(4): beep(6.0 + L + j * 0.18, [800, 600, 800, 400][j], 0.1)       # 出错的哔哔
put(b, tone(300, 0.5, 0.01, 0.3, f2=600), 6.9, 0.15)                            # 扶起来
put(b, noise(0.08, 1, 4, 0.001, 0.03), 7.95, 0.8); sparkle(7.97, b, 0.12)       # 击掌
for j in range(4): put(b, bell(N(79 + [0, 4, 7, 12][j]), 0.8), 8.3 + j * 0.3, 0.08)   # 爱心
ending(b, 10.4, 77)
write("copycat.wav", b)

# ---- Snooze (12 秒)
D = 12.0; b = music(D, 100, 9.6, root=64)
def alarm(a, d, g):   # 闹钟铃: 两个高音快速交替
    x = 0.0
    while x < d: put(b, tone(2100 if int(x / 0.06) % 2 else 2500, 0.06, 0.002, 0.03, harm=(1, 0.4)), a + x, g); x += 0.06
alarm(1.0, 1.1, 0.10); alarm(3.3, 1.1, 0.15); alarm(5.6, 1.4, 0.22)
for a in (2.1, 4.4): put(b, whoosh(0.35), a - 0.35, 0.3); thud(a, b, 0.4)          # 枕头砸停
put(b, tone(300, 0.5, 0.01, 0.2, f2=900), 6.3, 0.25)                                # 吓醒弹起
thud(7.2, b, 0.4)
for j in range(6): paper(7.25 + j * 0.1, b, 0.35)                                   # 跑
put(b, tone(N(76), 0.3, 0.005, 0.15) , 7.9, 0.12); put(b, tone(N(79), 0.4, 0.005, 0.2), 8.05, 0.12)   # 闹钟得意
ending(b, 10.1, 76)
write("snooze.wav", b)

# ---- Letter Rain (12.5 秒)
D = 12.5; b = music(D, 104, 9.8, root=62, kind="bell", gain=0.12)
put(b, noise(9.0, 2, 8, 0.8, 9, shape=lambda u: np.minimum(u * 6, 1) * np.minimum((1 - u) * 8, 1)), 0.6, 0.10)   # 雨声
x = 1.6
while x < 5.4: put(b, tone(1200 + 600 * rng.random(), 0.06, 0.002, 0.02, harm=(1,)), x, 0.05); x += 0.09 + 0.08 * rng.random()   # 打在伞上
put(b, tone(500, 0.4, 0.01, 0.2, f2=250), 5.4, 0.15)                                 # 收伞
for j in range(8): put(b, bell(N(72 + [0, 2, 4, 7, 9, 12, 14, 16][j]), 0.6), 6.4 + j * 0.22, 0.08)   # 字母吸进去
sparkle(8.3, b, 0.14); boing(8.4, b, 300, 0.15)
ending(b, 10.3, 74)
write("rain.wav", b)

# ---- Coffee (12 秒)
D = 12.0; b = music(D, 96, 2.0, root=60, gain=0.13)
b += music(D, 168, 6.6, root=67, gain=0.12) * (np.arange(len(b)) / SR > 2.1)        # 喝完: 音乐突然变快
for j in range(4): put(b, noise(0.12, 2, 10, 0.02, 0.05), 1.15 + j * 0.2, 0.2)       # 咕咚咕咚
put(b, tone(200, 1.5, 0.05, 1.4, f2=800, vib=0.15), 2.1, 0.12)                       # 发抖
for j in range(7): put(b, whoosh(0.35), 3.6 + j * 0.43, 0.32); put(b, tone(N(84 + j), 0.12), 3.75 + j * 0.43, 0.06)   # 乱窜
put(b, tone(600, 0.8, 0.01, 0.7, f2=200), 6.6, 0.15)                                 # 晕
put(b, tone(400, 0.5, 0.005, 0.3, f2=60), 7.6, 0.3); thud(7.85, b, 0.5)               # 没电, 啪
for j in range(3): put(b, tone(N(60 + j * 2), 0.6, 0.05, 0.4, harm=(1,)), 8.2 + j * 0.5, 0.05)   # 打鼾
ending(b, 9.9, 72)
write("coffee.wav", b)

# ---- Gold Star (12.5 秒)
D = 12.5; b = music(D, 112, 9.9, root=65)
for a in (1.0, 1.9): boing(a, b, 240, 0.22)                                          # 跳, 够不着
put(b, tone(300, 0.3, 0.01, 0.15, f2=220), 2.6, 0.15); ding(3.0, b)                   # 叹气, 想到了
for i in range(6): put(b, whoosh(0.3), 3.2 + i * 0.3, 0.2); thud(3.45 + i * 0.3, b, 0.25)   # 书飞来
for j, a in enumerate((5.4, 6.2, 7.0)): put(b, pluck(N(72 + [0, 4, 7][j]), 0.5), a + 0.5, 0.2)   # 一级级跳 (音阶往上)
put(b, tone(300, 0.7, 0.05, 0.5, vib=0.2), 7.6, 0.12)                                # 晃
put(b, tone(400, 0.6, 0.01, 0.3, f2=1200), 8.3, 0.2); sparkle(8.6, b, 0.16); ding(8.65, b, 2093, 0.2)   # 抱住金星
ending(b, 10.4, 77)
write("star.wav", b)

# ---- Fishing (12.5 秒)
D = 12.5; b = music(D, 84, 9.9, root=57, kind="bell", gain=0.11)
for j in range(5): put(b, noise(0.4, 3, 20, 0.1, 0.2), 0.5 + j * 0.45, 0.06)        # 水声
put(b, noise(0.15, 2, 10, 0.005, 0.06), 2.6, 0.4); put(b, tone(800, 0.3, 0.002, 0.1, f2=400), 2.6, 0.2)   # 咬钩
put(b, tone(200, 0.9, 0.02, 0.8, f2=600, vib=0.1), 2.7, 0.12)                         # 拉
put(b, noise(0.5, 1, 6, 0.005, 0.2), 3.6, 0.5); put(b, whoosh(1.0), 3.6, 0.3)        # 出水
thud(4.6, b, 0.3); boing(4.65, b, 400, 0.15)
for j in range(4): put(b, tone(900, 0.06, 0.002, 0.03, harm=(1,)), 4.8 + j * 0.2, 0.08)   # 扑腾
put(b, tone(500, 0.4, 0.01, 0.3, f2=350), 5.0, 0.1)                                   # 嗯?
put(b, tone(300, 0.4, 0.01, 0.2, f2=1600), 5.6, 0.2); ding(6.0, b, 2349, 0.25); sparkle(6.05, b, 0.12)   # 灯泡亮
for j in range(5): put(b, pluck(N(79 + j * 2), 0.3), 6.4 + j * 0.1, 0.1)             # 水里的问号鱼一起跳
put(b, whoosh(0.6), 7.4, 0.3); put(b, noise(0.1, 2, 10, 0.005, 0.04), 8.0, 0.3)      # 再甩一竿
ending(b, 10.4, 69)
write("fishing.wav", b)
