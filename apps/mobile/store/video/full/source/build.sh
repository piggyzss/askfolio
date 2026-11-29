# 完整版出片 (在 work/ 里跑): sh ../build.sh
# 逐帧渲染 (横 / 竖) → 编码 → 接带标语的品牌片头 → 配乐 → 混音 (旁白 + 配乐 + 片头音效) → 封面
set -e
S=$(cd "$(dirname "$0")" && pwd); V=$S/../..; B=$V/brand
export T=$(python3 -c "import json;print(json.dumps(json.load(open('full-voice.json'))['T']))")
mkdir -p out
node fullrender.cjs portrait all full-p-frames & node fullrender.cjs landscape all full-l-frames & wait
enc() { ffmpeg -y -loglevel error -framerate 30 -i $1/f%04d.png -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 -shortest -c:v libx264 -pix_fmt yuv420p -crf 18 -preset slow -c:a aac $2; }
enc full-p-frames out/body-portrait.mp4; enc full-l-frames out/body-landscape.mp4
sh $S/intro.sh $B/askfolio-intro-portrait-tagline.mp4 out/body-portrait.mp4 out/intro-portrait.mp4
sh $S/intro.sh $B/askfolio-intro-landscape-tagline.mp4 out/body-landscape.mp4 out/intro-landscape.mp4
python3 $S/mainmusic.py full-voice.json 2.6 out/music.wav
python3 $S/mixfull.py out/intro-portrait.mp4 full-voice.json out/music.wav 2.6 out/askfolio-full-portrait-1080x1920.mp4
python3 $S/mixfull.py out/intro-landscape.mp4 full-voice.json out/music.wav 2.6 out/askfolio-full-landscape-1920x1080.mp4
for f in out/askfolio-full-*.mp4; do echo $f $(ffprobe -v error -show_entries format=duration -of csv=p=0 $f); done
