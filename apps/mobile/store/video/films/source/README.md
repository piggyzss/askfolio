# Folio 小短片的源文件

每部片子是一个网页：`render(t)` 画出第 t 秒的画面，`render.cjs` 逐帧截图；配乐和音效由 `audio.py` 用代码合成（没有采样，可以商用）。

```
node render.cjs plane.html all fr-plane        # 逐帧渲染 (30 帧 / 秒)
python3 audio.py                                # 生成每部片子的 .wav (和 html 同名)
ffmpeg -framerate 30 -i fr-plane/f%04d.png -i plane.wav -c:v libx264 -pix_fmt yuv420p -crf 17 \
  -c:a aac -af loudnorm=I=-16:TP=-1.5 -shortest ../folio-paper-plane-1080x1920.mp4
```

`render.cjs` 用的是 `apps/web` 里装的 Playwright 和本机的 Chrome。
| 文件 | 片子 |
|---|---|
| `lib.js` | 共用（`makeRobot` 机器人、`bookHTML` / `cardHTML` 书和卡片、`addEl` / `pos` 摆放、`sparks` / `burst` 星星、`zoomScene` 整体放大、`hopY` 跳）：缓动、Folio 本体（眼睛 normal / wide / happy / closed / droopy / spiral / stars，嘴 smile / grin / o / yawn / flat / wobble / sleep）、四角星、字标、`frame(底色)` 页面骨架、`makeEnd(...)` 片尾 |
| `plane.html` | Paper Plane |
| `highlight.html` | Highlighter |
| `night.html` | 2 a.m. |
| `copycat.html` | Copycat（机器人用定稿的 agent 形象） |
| `snooze.html` | Snooze |
| `rain.html` | Letter Rain |
| `coffee.html` | Coffee |
| `star.html` | Gold Star |
| `fishing.html` | Fishing |

注意：页面脚本里不要用 `top`、`name`、`parent` 这类名字做全局变量（会和浏览器自带的 `window.top` 等冲突，整段脚本不执行）。

第三批 20 部（`audio2.py` 生成它们的音频；`renderq.sh a b c` 按顺序渲染，同时最多 3 个）：
`bookworm` `boat` `pomodoro` `chef` `domino` `balloon` `hideseek` `snowball` `juggle` `sticky` `rocket` `librarynight` `puzzle` `seesaw` `typewriter` `garden` `treasure` `recharge` `constellation` `kite`（成片文件名见 `docs/ideas/platform/launch-media.md` 的小短片清单）

第四批 20 部（`audio3.py` 生成音频；`encq.sh 页面名:成片名 ...` 把渲染好的帧和音频编码成 mp4）：
`skate` `icecream` `magichat` `popcorn` `bubblewrap` `laundry` `dance` `surf` `snap` `detective` `toss` `sandcastle` `catnap` `piano` `hourglass` `chalk` `coaster` `fireflies` `penpals` `campfire`

注意：用 bash heredoc 写页面时，模板字符串里的 `${...}` 会被 shell 先展开（比如 `${0}` 变成 shell 的名字），用 `<<'EOF'`（带引号）写，或者把 `$` 转义。
