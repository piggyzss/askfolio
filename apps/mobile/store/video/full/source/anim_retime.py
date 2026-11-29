# 动画类视频按幕拉长: python3 anim_retime.py promo|aw → <vid>-map.json (每幕 原起点, 原终点, 新长度) + <vid>-cues.json
import json, sys, wave
BASE, LEAD, TAIL = 1.1, 0.35, 0.6
vid = sys.argv[1]
# 每幕 [原起点, 原终点], 以及这一幕配第几句 (None = 不配); 白天黑夜那支: 第一句横跨白天和夜里两幕
SCENES = {
    "promo": ([[0, 3.2], [3.2, 8.2], [8.2, 13.8], [13.8, 18.6], [18.6, 23.2], [23.2, 27.0]], [0, 1, 2, 3, 4, 5]),
    "aw": ([[0, 2.2], [2.2, 6.6], [6.6, 11.4], [11.4, 13.2]], [0, None, 1, 2]),
}[vid]
A = "../audio/vo"
def dur(i):
    with wave.open(f"{A}/{vid}-{i}.trim.wav") as w: return w.getnframes() / w.getframerate()
scenes, lines = SCENES
out, cues, t = [], [], 0.0
for k, (a, b) in enumerate(scenes):
    new = (b - a) * BASE
    li = lines[k]
    if li is not None:
        d = dur(li)
        # 下一幕不配旁白 (这句横跨两幕): 只要两幕加起来够长
        span_next = (scenes[k + 1][1] - scenes[k + 1][0]) * BASE if k + 1 < len(lines) and lines[k + 1] is None else 0
        new = max(new, LEAD + d + TAIL - span_next)
        cues.append({"file": f"{A}/{vid}-{li}.trim.wav", "at": round(t + LEAD, 3), "dur": round(d, 2)})
    out.append([a, b, round(new, 3)])
    t += new
json.dump(out, open(f"{vid}-map.json", "w"))
json.dump({"cues": cues, "video": round(t, 2)}, open(f"{vid}-cues.json", "w"), indent=2)
print(vid, round(t, 2), "s", [(c["at"], c["dur"]) for c in cues])
