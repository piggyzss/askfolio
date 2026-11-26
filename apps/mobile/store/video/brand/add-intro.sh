# 给视频接上品牌片头: sh add-intro.sh <片头.mp4> <正片.mp4> <输出.mp4> [转场开始秒数 转场长度]
#   普通片头 (3.2 秒): 默认 2.6 秒处开始转场, 转 0.6 秒
#   短视频的快速片头 (-fast, 1.6 秒): 传 1.0 0.4
# 转场: 正片从 Folio 所在的位置 (竖屏 540,720; 横屏 960,410) 用一个硬边的圆扩开 (缓入缓出), 和视频里幕与幕之间的转场同一种; 声音同时交叉淡入
OFF=${4:-2.6}; DUR=${5:-0.6}
W=$(ffprobe -v error -select_streams v -show_entries stream=width -of csv=p=0 "$2")
if [ "$W" -gt 1500 ]; then CX=960; CY=410; R=1250; else CX=540; CY=720; R=1330; fi
EXPR="st(0,1-P);st(1,if(lt(ld(0),0.5),4*pow(ld(0),3),1-pow(-2*ld(0)+2,3)/2));if(lte(hypot(X-$CX,Y-$CY),ld(1)*$R),B,A)"
ffmpeg -y -loglevel error -i "$1" -i "$2" -filter_complex "[0:v]fps=30,format=yuv420p,setsar=1[a];[1:v]fps=30,format=yuv420p,setsar=1[b];[a][b]xfade=transition=custom:expr='$EXPR':duration=$DUR:offset=$OFF[v];[0:a]aresample=48000,aformat=channel_layouts=stereo[sa];[1:a]aresample=48000,aformat=channel_layouts=stereo[ba];[sa][ba]acrossfade=d=$DUR[a]" -map "[v]" -map "[a]" -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 17 -preset slow -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$3"
