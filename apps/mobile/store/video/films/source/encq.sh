O=/Users/doudou/work/askfolio/apps/mobile/store/video/films
for x in "$@"; do f=${x%%:*}; n=${x#*:}
  ffmpeg -y -loglevel error -framerate 30 -i fr-$f/f%04d.png -i $f.wav -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 17 -preset slow -c:a aac -b:a 192k -af loudnorm=I=-16:TP=-1.5 -shortest -movflags +faststart $O/folio-$n-1080x1920.mp4 && echo "$n ok"
done
