# 第三批 20 部小短片的配乐和音效 (代码合成, 可以商用). python3 audio2.py → <片名>.wav
src = open("audio.py").read().split("# ---- Paper Plane")[0]
exec(src)
def beep(b, t0, f=1200, g=0.1): put(b, tone(f, 0.1, 0.002, 0.05, harm=(1,)), t0, g)
def steps(b, a, n, gap=0.12, g=0.25):
    for j in range(n): paper(a + j * gap, b, g)
def scale_up(b, a, notes, gap, g=0.1, root=72):
    for j, n in enumerate(notes): put(b, pluck(N(root + n), 0.4), a + j * gap, g)
F = {}
def film(name, D, bpm, root, stop, endt, kind="pluck"):
    b = music(D, bpm, stop, root=root, kind=kind, gain=0.13); ending(b, endt, root + 12); F[name] = b; return b

b = film("bookworm", 11, 108, 62, 8.6, 9.1)
for j in range(6): put(b, tone(500 + j * 40, 0.08, 0.002, 0.04, harm=(1,)), 0.2 + j * 0.28, 0.07)      # 爬
put(b, tone(300, 0.3, 0.005, 0.15, f2=150), 1.9, 0.2)                                                   # 钻进去
x = 2.2
while x < 5.0: put(b, noise(0.06, 2, 8, 0.002, 0.03), x, 0.3); x += 0.21                               # 啃啃啃
boing(5.1, b, 400, 0.15); boing(6.2, b, 300, 0.12)
put(b, tone(200, 0.5, 0.01, 0.3, f2=600), 6.4, 0.2); sparkle(7.6, b)

b = film("boat", 11, 96, 60, 8.6, 9.1, "bell")
put(b, noise(6.0, 2, 8, 0.5, 6, shape=lambda u: np.minimum(u * 6, 1) * np.minimum((1 - u) * 6, 1)), 0, 0.08)   # 雨
steps(b, 0.3, 8, 0.16, 0.15)
for x in (1.9, 2.1, 2.3, 2.5): paper(x, b, 0.4)                                                        # 折纸
put(b, noise(0.4, 3, 20, 0.05, 0.2), 2.7, 0.3)                                                          # 落水
put(b, tone(900, 0.15, 0.005, 0.08, f2=700, harm=(1, 0.5)), 4.55, 0.25); put(b, tone(900, 0.15, 0.005, 0.08, f2=700, harm=(1, 0.5)), 4.75, 0.25)   # 鸭子 squeak
sparkle(4.6, b, 0.08); scale_up(b, 6.2, [0, 4, 7, 12, 16], 0.12, 0.09, 76)                            # 雨停, 彩虹

b = film("pomodoro", 12, 112, 64, 9.6, 10.1)
x = 0.4
while x < 5.0: put(b, tone(3000, 0.02, 0.001, 0.01, harm=(1,)), x, 0.06); x += 0.12                   # 滴答 (快进)
for j in range(4): ding(5.0 + j * 0.12, b, 1760, 0.15)                                                 # 叮!
put(b, whoosh(0.6), 5.0, 0.3); boing(5.3, b, 260, 0.2)
for j in range(3): put(b, bell(N(79 + [0, 4, 7][j]), 0.8), 5.8 + j * 0.5, 0.06)                        # 度假的小调
x = 5.2
while x < 8.4: put(b, tone(3000, 0.02, 0.001, 0.01, harm=(1,)), x, 0.04); x += 0.2
for j in range(4): ding(8.6 + j * 0.12, b, 1760, 0.15)

b = film("chef", 12, 120, 62, 9.6, 10.1)
put(b, whoosh(0.8), 0.4, 0.25)                                                                          # 卷轴滑进来
for j in range(4): beep(b, 1.5 + j * 0.25, 1400 + j * 200)                                              # 扫描
for c in (2.9, 3.4, 3.9, 4.4): put(b, noise(0.05, 0, 1, 0.001, 0.02), c, 0.5); put(b, tone(180, 0.1, 0.002, 0.05), c, 0.3)   # 切!
for j in range(4): boing(5.0 + j * 0.25, b, 300 + j * 80, 0.15)                                        # 跳进碗里
steps(b, 6.2, 6, 0.13, 0.15); put(b, tone(400, 0.3, 0.01, 0.2, f2=800), 7.3, 0.2); sparkle(7.5, b)

b = film("domino", 11, 104, 65, 8.4, 8.9)
steps(b, 0.2, 7, 0.14, 0.15)
for i in range(9): put(b, noise(0.05, 0, 2, 0.001, 0.02), 1.95 + i * 0.18, 0.35); put(b, tone(N(72 + [0, 2, 4, 5, 7, 9, 11, 12, 14][i]), 0.15), 1.95 + i * 0.18, 0.06)
put(b, whoosh(0.5), 3.5, 0.2); ding(4.1, b, 2093, 0.2); sparkle(4.2, b)

b = film("balloon", 11.5, 100, 64, 9.0, 9.5, "bell")
for j, a in enumerate((1.0, 1.8, 2.6)): ding(a, b, 1568 + j * 200, 0.15); put(b, tone(200, 0.4, 0.05, 0.3, f2=300), a + 0.35, 0.15)   # 灯泡 + 鼓起来
put(b, tone(300, 3.0, 0.3, 2.5, f2=900, harm=(1,)), 3.4, 0.08)                                           # 飘起来
put(b, noise(0.15, 0, 1, 0.001, 0.05), 6.6, 0.8); sparkle(6.62, b, 0.15)                                # 啪!
put(b, tone(900, 2.0, 0.05, 1.8, f2=400, vib=0.03), 6.9, 0.06); thud(8.8, b, 0.25)

b = film("hideseek", 12, 100, 62, 9.6, 10.1)
for j, f in enumerate((660, 740, 880)): beep(b, 0.6 + j * 0.75, f, 0.15)                               # 1, 2, 3
steps(b, 0.7, 10, 0.15, 0.2)
x = 3.0
while x < 7.4: beep(b, x, 1300 + 300 * ((x * 10) % 3), 0.05); x += 0.37                                # 扫描每一张
put(b, tone(500, 0.3, 0.01, 0.2, f2=1000), 7.6, 0.2); sparkle(8.0, b); ding(8.1, b, 2093, 0.2)

b = film("snowball", 11, 92, 60, 8.6, 9.1, "bell")
put(b, noise(5.4, 3, 30, 0.3, 5, shape=lambda u: np.minimum(u * 5, 1) * np.minimum((1 - u) * 5, 1)), 0.6, 0.12)   # 滚雪球的沙沙声
for j in range(8): put(b, pluck(N(72 + j * 2), 0.3), 0.8 + j * 0.65, 0.07)                               # 粘上字母
for j in range(3): boing(6.5 + j * 0.25, b, 260 + j * 60, 0.15)
sparkle(7.5, b)

b = film("juggle", 11.5, 126, 65, 9.0, 9.5)
x = 0.3
while x < 5.8: put(b, tone(700, 0.06, 0.002, 0.03, harm=(1,)), x, 0.06); x += max(0.12, 0.42 - x * 0.05)   # 抛接越来越快
whoosh_ = whoosh(0.4); put(b, whoosh_, 2.3, 0.2); put(b, whoosh_, 3.7, 0.2)
for j in range(5): thud(5.85 + j * 0.08, b, 0.25)                                                       # 全砸下来
put(b, tone(300, 1.0, 0.05, 0.8, vib=0.15), 6.3, 0.1); boing(7.4, b, 340, 0.2); ding(8.0, b)

b = film("sticky", 11.5, 108, 62, 9.0, 9.5)
put(b, whoosh(3.2), 0.4, 0.3)
for j in range(22): put(b, noise(0.04, 1, 4, 0.001, 0.02), 1.1 + j * 0.13, 0.18)                       # 啪啪啪贴上
for j in range(6): put(b, noise(0.06, 1, 6, 0.002, 0.03), 4.6 + j * 0.13, 0.2)                          # 抖
put(b, whoosh(1.0), 5.4, 0.25); scale_up(b, 6.0, [0, 4, 7, 12, 16, 19], 0.1, 0.08, 76); sparkle(6.8, b, 0.08)

b = film("rocket", 11.5, 110, 60, 9.0, 9.5, "bell")
for j, f in enumerate((440, 440, 440, 880)): beep(b, 0.3 + j * 0.4, f, 0.15)                          # 倒数
put(b, noise(4.0, 2, 14, 0.2, 4, shape=lambda u: np.minimum(u * 4, 1) * np.minimum((1 - u) * 3, 1)), 1.4, 0.3)   # 点火
put(b, tone(120, 3.8, 0.3, 3, f2=500, harm=(1, 0.5)), 1.6, 0.15)
thud(5.4, b, 0.3); boing(6.0, b, 200, 0.15); put(b, noise(0.05, 0, 1, 0.001, 0.02), 6.7, 0.4); sparkle(6.8, b)

b = film("librarynight", 12, 88, 57, 9.6, 10.1, "bell")
put(b, noise(0.03, 0, 1, 0.001, 0.01), 1.0, 0.4)                                                         # 关灯
for j in range(14): put(b, noise(0.1, 1, 6, 0.01, 0.05), 1.6 + j * 0.12, 0.12)                          # 书一本本飞出来 (扑啦)
x = 2.0
while x < 5.6: put(b, noise(0.08, 2, 10, 0.01, 0.04), x, 0.06); x += 0.18                               # 拍翅膀
for j in range(5): put(b, pluck(N(79 + [0, 2, 4, 7, 9][j]), 0.5), 5.0 + j * 0.3, 0.1)                 # 指挥
sparkle(6.6, b, 0.1)

b = film("puzzle", 11.5, 100, 64, 9.0, 9.5)
for j in range(4): put(b, tone(N(76 + [0, 3, 0, -2][j]), 0.25), 0.8 + j * 0.7, 0.08)                   # 找找找
ding(3.9, b, 1760, 0.18)
put(b, whoosh(1.0), 4.8, 0.25); put(b, noise(0.05, 0, 1, 0.001, 0.02), 5.8, 0.5); put(b, tone(300, 0.15, 0.002, 0.05), 5.8, 0.3)   # 咔哒
sparkle(5.9, b); scale_up(b, 6.0, [0, 4, 7, 12], 0.12, 0.1, 76)

b = film("seesaw", 12, 100, 62, 9.6, 10.1)
thud(0.6, b, 0.4); put(b, tone(200, 0.5, 0.01, 0.3, f2=400), 0.5, 0.15)                                 # 书一压, 翘起来
beep(b, 1.6, 600, 0.1); beep(b, 2.0, 800, 0.1)
for j in range(5): boing(3.3 + j * 0.8, b, 300 + j * 50, 0.15); put(b, tone(N(72 + j * 2), 0.3), 3.4 + j * 0.8, 0.08)
ding(6.8, b, 2093, 0.2); sparkle(7.0, b, 0.1)

b = film("typewriter", 11.5, 116, 62, 9.0, 9.5)
for i in range(13): a = 1.0 + i * 0.36; put(b, noise(0.03, 0, 1, 0.001, 0.015), a, 0.5); put(b, tone(N(72 + (i % 7) * 2), 0.2), a + 0.15, 0.06)   # 打字
ding(5.8, b, 1760, 0.25)                                                                                 # 叮 (换行铃)
for j in range(2): boing(6.2 + j * 0.6, b, 320, 0.15)
sparkle(6.0, b)

b = film("garden", 11.5, 98, 60, 9.0, 9.5, "bell")
x = 0.8
while x < 3.0: put(b, noise(0.08, 2, 12, 0.01, 0.04), x, 0.08); x += 0.1                                # 浇水
for j in range(4): put(b, pluck(N(72 + [0, 4, 7, 11][j]), 0.5), 3.0 + j * 0.6, 0.1)                   # 一片片叶子
put(b, tone(300, 0.6, 0.01, 0.4, f2=1200), 5.6, 0.15); ding(6.0, b, 2093, 0.25); sparkle(6.4, b)

b = film("treasure", 12, 104, 62, 9.6, 10.1)
steps(b, 0.4, 28, 0.18, 0.12)
x = 5.6
while x < 6.6: put(b, noise(0.08, 2, 12, 0.005, 0.04), x, 0.3); x += 0.16                              # 挖
thud(6.5, b, 0.3); put(b, tone(200, 0.3, 0.01, 0.2, f2=150), 7.0, 0.2)                                  # 开箱
sparkle(7.1, b, 0.15); ding(7.3, b, 2093, 0.22)

b = film("recharge", 12, 92, 60, 9.6, 10.1)
put(b, tone(600, 3.0, 0.1, 2.8, f2=150, harm=(1,)), 0.3, 0.08)                                          # 电量往下掉
for j in range(4): beep(b, 2.6 + j * 0.3, 400, 0.08)
steps(b, 3.4, 6, 0.12, 0.2); put(b, noise(0.05, 0, 1, 0.001, 0.02), 4.6, 0.5)                         # 跑来, 插上
put(b, tone(200, 2.2, 0.1, 2.0, f2=1200, harm=(1, 0.3)), 4.8, 0.1)                                      # 充电
ding(7.0, b, 2093, 0.2); boing(7.2, b, 300, 0.2); boing(7.8, b, 360, 0.15); sparkle(7.0, b)

b = film("constellation", 12, 84, 57, 9.6, 10.1, "bell")
beep(b, 1.5, 700, 0.08); beep(b, 1.9, 900, 0.08)
for j in range(13): put(b, bell(N(79 + [0, 2, 4, 7, 9][j % 5] + 12 * (j // 5)), 0.6), 2.6 + j * 0.338, 0.06)   # 一根根连线
put(b, tone(300, 0.8, 0.05, 0.6, f2=900), 7.0, 0.12); sparkle(7.2, b, 0.14)

b = film("kite", 11.5, 100, 64, 9.0, 9.5)
put(b, whoosh(4.6), 3.8, 0.4)                                                                            # 起风
put(b, tone(300, 0.6, 0.01, 0.4, f2=900), 4.4, 0.2)                                                      # 被拽上去
for j in range(6): put(b, bell(N(79 + [0, 4, 7, 12, 7, 4][j]), 0.6), 5.6 + j * 0.4, 0.06)             # 在天上转圈

for n, b in F.items(): write(n + ".wav", b)
print(len(F))
