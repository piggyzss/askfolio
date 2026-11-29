# 完整版宣传片的源文件（2026-11-29 起重做）

原来的合成脚本、录屏都放在临时目录，被清掉了；这里是从会话记录里恢复出来的，以后都放在仓库里。
录屏帧、渲染帧这些大文件放在 `work/`（不进 git）。

## 文件

| 文件 | 做什么 |
|---|---|
| `full.html` | 合成页面：`render(t)` 画第 t 秒，横屏 / 竖屏（`?layout=`）。分段时间 `window.T`，每段用哪段录屏见 `PLAY` |
| `fullrender.cjs` | 逐帧截图：`node fullrender.cjs <portrait\|landscape> all <输出目录>`（环境变量 `T` 覆盖分段时间） |
| `rec.cjs` | 录一段 App 操作：`node rec.cjs <动作.js> <输出目录> [起始页面]`，输出每帧的时间、`mark()` 标记、点击位置（合成时画触点圆圈） |
| `vC.js` | 建库：新建资料库 → 上传 3 份 → 拍照 → **网页导入** → 全部处理完（账号 `acct-C.json`） |
| `vF.js` | 进度：学习页 → 一份文档的各节等级 → 学习报告（账号 `acct-F.json`，11-26 录 S3 时练出来的学习记录） |
| `vM.js` | 新加的「Folio 会记住你」：我的 → Preferences → What Folio remembers（同一个账号） |
| `snap.cjs` / `call.py` | 截一张图看界面 / 用 `acct.json` 的账号调预览后端 |
| `acct.py` | 建测试账号（假短信，验证码 000000，只能用大陆手机号格式） |
| `preview_api.py` | 录屏用的预览后端（8010）：放行本机代理的 198.18.x.x，否则网页导入会被当成内网挡掉 |
| `mkdocs.py` + `work/topdf.cjs` | 示例文档 → Word / PDF |
| `textbook-p47.jpg` | 拍照上传用的课本照片（从数据库里找回的原图） |
| `mainmusic.py` / `mixfull.py` / `gen.py` / `trim.sh` | 配乐、混音、旁白（Gemini TTS，Zephyr）、裁旁白前后的静音 |
| `s3c.html` / `s3render.cjs` | 学习段（机器人四幕）的源文件，这一段沿用原片画面，不重录 |

## 怎么跑

1. 录屏用一份干净的代码（主工作区常有别的会话没提交的改动）：`git worktree add --detach ../askfolio-video <提交>`，在里面 `pnpm install`（新加了依赖时要 `--force`），再把 `services/api/.env` 软链接过去（没有它拍照识别是关的）
2. 预览后端：`cd services/api && ASKFOLIO_SMS_PROVIDER=fake ASKFOLIO_CORS_ORIGINS='["http://localhost:8082"]' uv run python <这里>/preview_api.py`
3. 手机网页预览：`cd ../askfolio-video/apps/mobile && EXPO_PUBLIC_API_URL=http://localhost:8010 CI=1 npx expo start --web --port 8082`
4. 在 `work/` 里：`node rec.cjs vC.js rec-C /library`（先 `cp acct-C.json acct.json`）
5. 新账号第一次登录会先弹「关于你」：宣传片里不演示它，`python3 call.py PUT /me/learner-profile '{}'` 跳过

## 结构（2026-11-29 重做后，全长约 95 秒）

| 段 | 标题 | 画面 | 旁白（Zephyr，`lines.json`） |
|---|---|---|---|
| A 痛点 | Read it three times. Still forget it? | 沿用原动画（背景换成横线笔记本纸，结尾 G 同一种） | Read it three times, and still forget it? |
| B 登场 | Meet Askfolio | 沿用原动画 | Meet Askfolio. It turns your notes into a tutor. |
| C 建库 | Bring your notes · PDF, Word, a photo, or a web page | `rec-C`：新建（选用途）→ 上传 3 份 → 拍照 → **网页导入** → 全部 Ready | Add PDFs and Word docs, snap a photo of a page, or paste a link to any web page. … |
| D 提问 | Ask, and see the source | `rec-D`：新的提问输入框 → 回答 → 点出处 | Ask anything. Every answer comes from your notes, … |
| E 学习 | 机器人四幕（画面自带标题） | **原片 37.0–59.0 秒原样截出**（`olde-p/`、`olde-l/`） | Then practice. An AI agent writes questions … |
| F 进度 | Watch it stick | `rec-F`：学习页 → 文档各节等级 → 学习报告 | Watch every section level up, … |
| M 记住你（新） | It remembers you | `rec-M`：我的 → Preferences → What Folio remembers | And Folio remembers you: your goals, … |
| V 语音（新） | Just say it | `rec-V`：点麦克风边说边出字（`fakespeech.js`）→ 发送 → 回答 | Rather talk? Just say it. |
| W 多端（新） | Study anywhere | `shots.cjs` 的截图：iPhone、iPad 白天变夜里 + 网站扫码登录页 | Then pick up where you left off, on iPhone, iPad, or the web. |
| G 结尾 | Askfolio · On the App Store | 沿用原动画 | Askfolio. Ask your docs, then practice. |

分段时间在 `work/full-voice.json`（每句前留 0.4 秒、说完留 1.2 秒；E 固定 22 秒）。出片：在 `work/` 里 `sh ../build.sh`。

## 进度（2026-11-29）

- ✅ 用合进 main 的新代码（`3893619`，新提问输入框 + 关于你）录好全部录屏和截图；旁白 10 句一次生成（和原来同一套模型、声音、语气）
- ✅ 渲染、接片头、配乐、混音（95.1 秒，-15 LUFS 左右）；开头和结尾两屏是米黄横线笔记本纸背景（作者从淡紫、彩色光晕、渐变里挑的）
- ✅ 替换 `youtube/` 里的两支、封面（第 9.0 秒，Folio 站在一摞纸上）、落地页的 `tour.mp4`（横版缩到 1280 宽）+ 封面、首屏循环短片 `hero-loop.mp4`（竖版里裁出手机屏幕：27.9–34.4 秒提问 + 61.0–64.0 秒各节等级，540×1166，静音）；`launch-media.md` 的章节时间
