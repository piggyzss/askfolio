# 圣诞系列的配乐和音效 (代码合成, 可以商用; 旋律是自己写的, 不用现成的圣诞歌). python3 audio5.py → x-*.wav
src = open("audio.py").read().split("# ---- Paper Plane")[0]
exec(src)
def jingle(b, a, d, g=0.06):   # 雪橇铃: 一串很快的高音小铃
    x = a
    while x < a + d: put(b, bell(3520 + 400 * ((x * 37) % 1), 0.15), x, g); x += 0.075
def beep(b, t0, f=1200, g=0.1): put(b, tone(f, 0.1, 0.002, 0.05, harm=(1,)), t0, g)
def xmas(D, stop, endt, root=67):
    b = music(D, 112, stop, root=root, kind="bell", gain=0.12)
    x = 0.5
    while x < stop: jingle(b, x, 0.25, 0.035); x += 60 / 112 * 2   # 每两拍一串铃铛
    ending(b, endt, root + 12); return b
F = {}
b = F["x-advent"] = xmas(12.5, 9.9, 10.4)
for a in (0.8, 1.9, 3.0, 4.1, 5.2): put(b, noise(0.06, 1, 4, 0.002, 0.03), a, 0.3); put(b, bell(N(79 + [0, 2, 4, 7, 9][int(a) % 5]), 0.6), a + 0.2, 0.1)
put(b, noise(0.06, 1, 4, 0.002, 0.03), 6.4, 0.3); boing(6.6, b, 260, 0.2); sparkle(6.8, b, 0.15); beep(b, 7.0, 1500); beep(b, 7.15, 1800)
b = F["x-tree"] = xmas(12.5, 9.9, 10.4, 65)
for i in range(7): put(b, whoosh(0.45), 0.6 + i * 0.5, 0.12); put(b, bell(N(84 + (i % 4) * 2), 0.4), 1.05 + i * 0.5, 0.07)
for j in range(6): paper(4.4 + j * 0.13, b, 0.15)
boing(5.5, b, 240, 0.2); put(b, tone(400, 0.6, 0.01, 0.4, f2=900), 6.2, 0.12)
sparkle(7.6, b, 0.18); jingle(b, 7.6, 1.0, 0.07)
b = F["x-break"] = music(13, 80, 10.4, root=62, kind="bell", gain=0.12); ending(b, 10.9, 74)
x = 0.2
while x < 10.4: put(b, noise(0.02, 0, 1, 0.001, 0.008), x, 0.18); x += 0.1 + 0.12 * ((x * 13) % 1)   # 壁炉噼啪
for d in range(10): put(b, noise(0.05, 1, 4, 0.002, 0.02), 1.0 + d * 0.7 + 0.2, 0.15)   # 每天翻一张卡
ding(8.4, b, 2093, 0.2); sparkle(8.6, b, 0.12)
b = F["x-santa"] = xmas(12.5, 9.9, 10.4, 69)
put(b, whoosh(1.0), 1.6, 0.25)
put(b, noise(0.12, 1, 4, 0.002, 0.05), 3.0, 0.35); beep(b, 3.4, 1300); beep(b, 3.55, 1600); boing(3.8, b, 300, 0.18)
put(b, noise(0.12, 1, 4, 0.002, 0.05), 5.0, 0.35); sparkle(5.4, b, 0.16); put(b, tone(400, 0.5, 0.01, 0.3, f2=1000), 5.3, 0.1); boing(6.0, b, 340, 0.15)
jingle(b, 7.2, 1.2, 0.07)
for n, b in F.items(): write(n + ".wav", b)
print(len(F))
