# 按顺序渲染一批片子, 同时最多跑 3 个: sh renderq.sh a b c ...
run() { node render.cjs $1.html all fr-$1 > r-$1.log 2>&1; }
for f in "$@"; do
  while [ $(pgrep -f "render.cjs .*html all" | wc -l) -ge 3 ]; do sleep 3; done
  run $f &
  sleep 1
done
wait
