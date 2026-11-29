# 完整版混音: python3 mixfull.py <带片头的无声视频> <full-voice.json> <music.wav> <片头偏移> <out.mp4>
# 片头原有的音效 + 旁白 (按 cues, 加偏移) + 音乐 (旁白响起时自动压低: 侧链压缩), 整体 -14 LUFS
import json, subprocess, sys
video, cfgf, music, off, out = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), sys.argv[5]
cues = json.load(open(cfgf))["cues"]
inputs = ["-i", video, "-i", music]; f = []; vl = []
for i, c in enumerate(cues):
    inputs += ["-i", c["file"]]; ms = int((c["at"] + off) * 1000)
    f.append(f"[{i + 2}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{i}]"); vl.append(f"[v{i}]")
f.append(f"{''.join(vl)}amix=inputs={len(cues)}:normalize=0,asplit=2[vo][vsc]")
f.append("[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.32[mu]")
f.append("[mu][vsc]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[mud]")
f.append("[0:a]aresample=48000,aformat=channel_layouts=stereo[sting]")
f.append("[sting][vo][mud]amix=inputs=3:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(f), "-map", "0:v", "-map", "[a]",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], check=True)
print("written", out)
