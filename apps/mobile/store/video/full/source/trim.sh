# 裁掉旁白头尾的静音 (留一点点尾音), 统一成 48kHz 单声道
for f in ../audio/vo/*.wav; do case $f in *.trim.wav) continue;; esac
  ffmpeg -y -loglevel error -i "$f" -af "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse" -ar 48000 -ac 1 "${f%.wav}.trim.wav"
done
