# 第四批 20 部小短片的配乐和音效 (代码合成, 可以商用). python3 audio3.py → <片名>.wav
src = open("audio.py").read().split("# ---- Paper Plane")[0]
exec(src)
def beep(b, t0, f=1200, g=0.1): put(b, tone(f, 0.1, 0.002, 0.05, harm=(1,)), t0, g)
def steps(b, a, n, gap=0.12, g=0.25):
    for j in range(n): paper(a + j * gap, b, g)
def scale_up(b, a, notes, gap, g=0.1, root=72):
    for j, n in enumerate(notes): put(b, pluck(N(root + n), 0.4), a + j * gap, g)
def roll(b, a, d, g=0.12): put(b, noise(d, 3, 30, 0.05, d, shape=lambda u: np.minimum(u * 6, 1) * np.minimum((1 - u) * 6, 1)), a, g)
F = {}
def film(name, D, bpm, root, stop, endt, kind="pluck"):
    b = music(D, bpm, stop, root=root, kind=kind, gain=0.13); ending(b, endt, root + 12); F[name] = b; return b

b = film("skate", 11, 120, 64, 8.6, 9.1)
roll(b, 0.2, 1.4, 0.2); put(b, whoosh(0.6), 1.6, 0.25); thud(2.2, b, 0.45); put(b, tone(300, 1.0, 0.05, 0.8, vib=0.15), 2.3, 0.1)
roll(b, 3.4, 1.2, 0.2); put(b, whoosh(0.8), 4.6, 0.3); put(b, noise(0.05, 0, 1, 0.001, 0.02), 5.4, 0.5); thud(5.4, b, 0.2); sparkle(5.45, b); boing(6.2, b, 300, 0.15)

b = film("icecream", 11.5, 108, 65, 9.0, 9.5)
for i in range(5): put(b, tone(N(72 + i * 2), 0.2, 0.002, 0.1, harm=(1, 0.3)), 0.95 + i * 0.9, 0.15); thud(1.0 + i * 0.9, b, 0.15)   # 一球一球落上去
put(b, tone(300, 1.4, 0.1, 1.2, vib=0.2), 4.6, 0.08); put(b, whoosh(0.8), 6.0, 0.25); put(b, noise(0.08, 2, 10, 0.002, 0.04), 6.8, 0.4); sparkle(6.85, b)

b = film("magichat", 12, 100, 62, 9.6, 10.1, "bell")
for a in (0.8, 2.2, 3.6): sparkle(a, b, 0.08); put(b, whoosh(0.6), a + 0.2, 0.2)
for j in range(4): put(b, tone(N(60 + j * 3), 0.15), 5.2 + j * 0.15, 0.1)                 # 鼓点
put(b, noise(0.6, 1, 6, 0.05, 0.3), 5.4, 0.15); put(b, noise(0.12, 0, 1, 0.001, 0.05), 6.0, 0.6); sparkle(6.1, b, 0.15); beep(b, 6.4, 1500, 0.12); beep(b, 6.55, 1800, 0.12)

b = film("popcorn", 11.5, 116, 62, 9.0, 9.5)
put(b, noise(1.2, 2, 14, 0.4, 1.2), 1.2, 0.08)                                           # 加热
for i in range(30): put(b, noise(0.03, 0, 1, 0.001, 0.012), 2.4 + i * 0.1 + (i * 37 % 10) * 0.012, 0.35)   # 噼里啪啦
ding(6.2, b, 1760, 0.2); put(b, noise(0.1, 0, 1, 0.001, 0.04), 6.2, 0.6); sparkle(6.25, b)

b = film("bubblewrap", 11.5, 120, 65, 9.0, 9.5)
popAt = [0.8 + 7.0 * (1 - (1 - j / 48) ** 0.6) for j in range(48)]
for j, a in enumerate(popAt): put(b, noise(0.02, 0, 1, 0.0005, 0.008), a, 0.4); put(b, tone(N(84 + (j % 5) * 2), 0.06, 0.001, 0.03, harm=(1,)), a, 0.03)

b = film("laundry", 11.5, 100, 62, 9.0, 9.5)
for i in range(6): put(b, whoosh(0.5), 0.6 + i * 0.33, 0.12)
x = 3.0
while x < 6.2: put(b, noise(0.1, 3, 20, 0.01, 0.06), x, 0.12); x += 0.09           # 转
put(b, tone(100, 3.2, 0.3, 3, harm=(1, 0.5), vib=0.05), 3.0, 0.1); ding(6.2, b, 1568, 0.18)
for i in range(6): put(b, noise(0.05, 1, 6, 0.002, 0.02), 6.85 + i * 0.2, 0.25)    # 卡片一张张落下
sparkle(7.6, b)

b = film("dance", 11.5, 124, 57, 9.0, 9.5)
beat = 60 / 124
x = 1.0
while x < 9.0: put(b, tone(55, 0.25, 0.002, 0.1, f2=40, harm=(1, 0.5)), x, 0.35); put(b, noise(0.04, 0, 1, 0.001, 0.02), x + beat / 2, 0.15); x += beat   # 动次打次
put(b, tone(300, 0.3, 0.01, 0.1, f2=900), 0.95, 0.2); put(b, whoosh(0.8), 4.0, 0.25); sparkle(6.0, b, 0.1)

b = film("surf", 11.5, 108, 62, 9.0, 9.5, "bell")
put(b, noise(10, 3, 40, 1, 10, shape=lambda u: 0.6 + 0.4 * np.sin(u * 20)), 0, 0.12)   # 海浪声
put(b, whoosh(1.4), 1.2, 0.2); put(b, whoosh(0.9), 6.0, 0.3); put(b, noise(0.3, 2, 14, 0.01, 0.15), 6.9, 0.3); sparkle(6.9, b)

b = film("snap", 11.5, 104, 64, 9.0, 9.5)
for j in range(3): beep(b, 1.4 + j * 0.25, 900 + j * 300, 0.06)                          # 对焦
put(b, noise(0.04, 0, 1, 0.001, 0.015), 2.4, 0.7); put(b, noise(0.06, 1, 4, 0.002, 0.03), 2.46, 0.4)   # 咔嚓
put(b, whoosh(1.0), 2.8, 0.25); ding(4.4, b, 2093, 0.22); sparkle(4.5, b)

b = film("detective", 12, 96, 60, 9.6, 10.1)
for j in range(8): put(b, pluck(N(52 + [0, 3, 7, 3][j % 4]), 0.4), 0.6 + j * 0.45, 0.12)   # 侦探的低音走路
for j in range(6): beep(b, 0.9 + j * 0.6, 1400, 0.05)
put(b, tone(500, 0.3, 0.01, 0.2, f2=800), 4.6, 0.15); put(b, whoosh(0.8), 6.0, 0.25); put(b, noise(0.05, 0, 1, 0.001, 0.02), 6.8, 0.5); sparkle(6.8, b); ding(6.85, b, 2093, 0.2)

b = film("toss", 11, 104, 62, 8.6, 9.1)
for a in (0.8, 2.6, 4.6): put(b, whoosh(0.9), a, 0.2)
thud(1.8, b, 0.2); put(b, tone(300, 0.5, 0.01, 0.3, f2=200), 1.9, 0.12)                # 没进 (叹气)
thud(3.6, b, 0.2); put(b, tone(280, 0.5, 0.01, 0.3, f2=180), 3.7, 0.12)
put(b, noise(0.15, 2, 10, 0.002, 0.08), 5.6, 0.4); scale_up(b, 5.7, [0, 4, 7, 12], 0.1, 0.12, 76); sparkle(5.7, b)

b = film("sandcastle", 12, 96, 60, 9.6, 10.1, "bell")
for i in range(6): put(b, noise(0.06, 2, 12, 0.002, 0.03), 0.6 + i * 0.35, 0.25)       # 拍沙
put(b, noise(1.4, 3, 30, 0.3, 1.2), 3.8, 0.35)                                         # 浪
put(b, tone(400, 0.6, 0.01, 0.5, f2=250), 4.5, 0.1)
for i in range(10): put(b, noise(0.05, 2, 12, 0.002, 0.03), 5.75 + i * 0.25, 0.22)
ding(8.4, b, 1760, 0.2); sparkle(8.5, b)

b = film("catnap", 12, 92, 60, 9.6, 10.1)
for j in range(4): put(b, tone(160, 0.6, 0.15, 0.4, harm=(1, 0.5)), 0.3 + j * 1.0, 0.06)   # 呼噜
for j in range(4): put(b, noise(0.05, 1, 6, 0.002, 0.03), 1.0 + j * 0.4, 0.2)
ding(3.0, b, 1568, 0.15); put(b, whoosh(1.0), 4.4, 0.25)
put(b, tone(700, 0.25, 0.01, 0.15, f2=1100, vib=0.1), 4.55, 0.15)                      # 喵
steps(b, 4.8, 10, 0.12, 0.2); boing(7.6, b, 300, 0.15)

b = film("piano", 11, 100, 60, 8.6, 9.1, "bell")
for i in range(8): put(b, pluck(N(60 + [0, 2, 4, 5, 7, 9, 11, 12][i]), 0.8, 0.4), 0.9 + i * 0.75 + 0.3, 0.3)   # 一级一级弹出音阶
sparkle(6.8, b, 0.1)

b = film("hourglass", 11.5, 104, 62, 9.0, 9.5)
put(b, noise(9, 0, 1, 0.5, 9, shape=lambda u: np.ones_like(u)), 0.2, 0.02)              # 沙沙
for j, f in enumerate([2.4, 4.4, 5.9, 7.0, 7.8]): boing(f - 0.3, b, 260 + j * 40, 0.12); put(b, tone(N(72 + j * 2), 0.2), f, 0.15)
sparkle(8.0, b)

b = film("chalk", 11.5, 100, 64, 9.0, 9.5)
x = 0.8
while x < 3.0: put(b, noise(0.05, 0, 1, 0.005, 0.03), x, 0.08); x += 0.07             # 粉笔吱吱
put(b, tone(500, 0.3, 0.01, 0.2, f2=700), 3.2, 0.12); boing(4.3, b, 300, 0.15)
x = 4.8
while x < 6.2: put(b, noise(0.05, 0, 1, 0.005, 0.03), x, 0.1); x += 0.06
ding(6.3, b, 2093, 0.2); sparkle(6.35, b)

b = film("coaster", 11, 112, 64, 8.6, 9.1)
x = 0.4
while x < 7.6: put(b, tone(900, 0.03, 0.001, 0.01, harm=(1,)), x, 0.05); x += 0.14        # 咔哒咔哒
for a in (1.3, 3.3, 5.6): put(b, whoosh(0.9), a, 0.3); put(b, tone(800, 0.6, 0.02, 0.4, f2=1400), a, 0.06)
ding(7.6, b, 2093, 0.2); sparkle(7.7, b)

b = film("fireflies", 12, 84, 57, 9.6, 10.1, "bell")
for j in range(10): put(b, bell(N(81 + [0, 2, 4, 7, 9][j % 5]), 0.6), 2.6 + j * 0.45, 0.06)   # 每接住一个叮一声
put(b, tone(300, 0.8, 0.05, 0.6, f2=900), 7.0, 0.1); sparkle(7.2, b, 0.1)

b = film("penpals", 12, 100, 62, 9.6, 10.1)
put(b, whoosh(2.2), 0.8, 0.25)
for j in range(5): beep(b, 3.2 + j * 0.3, 1300 + j * 100, 0.06)                        # 扫描读信
put(b, whoosh(2.0), 5.2, 0.25); ding(7.2, b, 2093, 0.2); sparkle(7.3, b); boing(7.7, b, 320, 0.15)

b = film("campfire", 12, 80, 57, 9.6, 10.1, "bell")
put(b, tone(1200, 0.8, 0.05, 0.6, f2=1800, harm=(1,)), 1.2, 0.08); put(b, noise(0.4, 1, 6, 0.01, 0.2), 2.0, 0.3)   # 点火
x = 2.1
while x < 9.0: put(b, noise(0.02, 0, 1, 0.001, 0.008), x, 0.25); x += 0.11 + 0.1 * ((x * 13) % 1)   # 噼啪
sparkle(6.3, b, 0.08)

for n, b in F.items(): write(n + ".wav", b)
print(len(F))
