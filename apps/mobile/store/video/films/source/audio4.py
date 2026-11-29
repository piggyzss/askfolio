# 营销视频 (首发价倒计时 + 季节节点) 的配乐和音效, 代码合成. python3 audio4.py → m-*.wav
src = open("audio.py").read().split("# ---- Paper Plane")[0]
exec(src)
def beep(b, t0, f=1200, g=0.1): put(b, tone(f, 0.1, 0.002, 0.05, harm=(1,)), t0, g)
def steps(b, a, n, gap=0.12, g=0.25):
    for j in range(n): paper(a + j * gap, b, g)
def cash(b, t0, g=0.25):   # 收银机「叮铃」
    put(b, bell(2637, 0.8), t0, g); put(b, bell(3136, 0.8), t0 + 0.06, g * 0.8)
F = {}
def film(name, D, bpm, root, stop, endt, kind="pluck"):
    b = music(D, bpm, stop, root=root, kind=kind, gain=0.13); ending(b, endt, root + 12); F[name] = b; return b

b = film("m-launch", 12, 120, 65, 9.4, 9.9)
for a in (0.4, 1.0, 1.6): boing(a + 0.35, b, 220, 0.2)
put(b, noise(0.12, 0, 1, 0.001, 0.05), 2.2, 0.6); sparkle(2.25, b, 0.15); put(b, whoosh(0.8), 2.2, 0.2)
put(b, whoosh(0.6), 3.4, 0.2); cash(b, 3.9)
b = film("m-latte", 12.5, 104, 62, 9.9, 10.4)
for j in range(4): put(b, noise(0.15, 2, 10, 0.02, 0.06), 1.2 + j * 0.5, 0.18)              # 咕咚
put(b, tone(400, 0.5, 0.01, 0.3, f2=250), 3.4, 0.12); thud(3.7, b, 0.2)
for j in range(12): put(b, pluck(N(72 + [0, 2, 4, 7, 9][j % 5] + 12 * (j // 10)), 0.3), 1.0 + j * 0.62, 0.08)   # 闪卡一张张攒
sparkle(8.6, b)
b = film("m-payonce", 12, 112, 62, 9.4, 9.9)
for i in range(8): beep(b, 0.6 + i * 0.4, 900 + (i % 3) * 200, 0.12)                     # 弹窗
put(b, tone(300, 1.2, 0.05, 1.0, vib=0.15), 3.2, 0.08); put(b, whoosh(0.5), 4.3, 0.25)
thud(4.85, b, 0.6); put(b, noise(0.08, 0, 2, 0.001, 0.04), 4.85, 0.5); sparkle(4.9, b, 0.15); scale_up = None
for j, n in enumerate([0, 4, 7, 12]): put(b, pluck(N(76 + n), 0.4), 5.1 + j * 0.1, 0.12)
b = film("m-7days", 12.5, 108, 64, 9.9, 10.4)
x = 0.4
while x < 3.8: put(b, noise(0.05, 1, 4, 0.002, 0.02), x, 0.25); x += 0.06 + (x - 0.4) * 0.05   # 哗哗翻页, 越来越慢
beep(b, 3.9, 880, 0.2); beep(b, 4.05, 880, 0.2)
put(b, tone(200, 4.4, 0.3, 4.0, f2=500, harm=(1,)), 4.4, 0.08)                           # 气球越吹越大
cash(b, 9.0, 0.15)
b = film("m-lastday", 12, 132, 62, 9.4, 9.9)
put(b, noise(5.4, 2, 12, 0.3, 5.4, shape=lambda u: np.ones_like(u)), 0.8, 0.05)           # 卷帘门往下
x = 1.4
while x < 5.6: paper(x, b, 0.2); x += 0.13                                                # 狂奔
put(b, noise(0.5, 2, 10, 0.01, 0.3), 5.6, 0.3); thud(6.2, b, 0.5); sparkle(6.25, b, 0.15); cash(b, 6.4, 0.18)
b = film("m-school", 12, 116, 65, 9.4, 9.9)
for i in range(3): put(b, whoosh(0.7), 1.2 + i * 1.4, 0.18); put(b, pluck(N(76 + i * 3), 0.4), 1.6 + i * 1.4, 0.12)
put(b, tone(400, 0.4, 0.01, 0.2, f2=900), 6.0, 0.15); beep(b, 6.5, 1500, 0.1); beep(b, 6.65, 1800, 0.1); sparkle(6.4, b)
b = film("m-finals", 12.5, 100, 60, 9.9, 10.4)
for i in range(14): put(b, noise(0.04, 1, 4, 0.002, 0.02), 0.4 + i * 0.2, 0.2)
put(b, tone(300, 2.0, 0.05, 1.8, vib=0.2), 1.6, 0.1); boing(3.9, b, 300, 0.15)
for i in range(12): put(b, whoosh(0.3), 4.4 + i * 0.27, 0.08); put(b, pluck(N(72 + (i % 5) * 2), 0.3), 4.5 + i * 0.27, 0.07)
for j in range(3): put(b, tone(N(60 + j * 2), 0.6, 0.05, 0.4, harm=(1,)), 8.2 + j * 0.5, 0.05)
b = film("m-newyear", 12.5, 104, 62, 9.9, 10.4, "bell")
for a in (1.0, 1.7, 2.6, 3.3, 3.6):
    put(b, tone(600, 0.6, 0.01, 0.5, f2=1600, harm=(1,)), a - 0.6, 0.05)                 # 嗖
    put(b, noise(0.4, 1, 6, 0.002, 0.25), a, 0.4); sparkle(a + 0.05, b, 0.06)             # 嘭
for i in range(3): put(b, pluck(N(79 + i * 3), 0.4), 5.6 + i * 1.0, 0.12)
for n, b in F.items(): write(n + ".wav", b)
print(len(F))
