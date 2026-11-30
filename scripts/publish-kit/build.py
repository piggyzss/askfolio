"""
按发布日历生成「发布包」: 每天一个文件夹, 里面是当天要发的视频、封面和一份 post.md (发在哪、几点、标题、文案、要打开的声明标签).
打开各平台的定时发布页面, 照着 post.md 上传就行. 数据全部来自 docs/release/video-catalog.md, 改文案改那里, 再重新生成.

用法 (仓库根):
    python3 scripts/publish-kit/build.py 2026-12-01 2026-12-08          # 生成这几天
    python3 scripts/publish-kit/build.py 2026-12-09 2026-12-15 --out <目录>

默认输出到 apps/mobile/store/publish/ (不进 git). 视频用硬链接, 不多占空间; 封面另存一份 JPG (YouTube 缩略图要 2 MB 以内).
上架日 (12/8) 的 Product Hunt、X、LinkedIn、Reddit 等不属于某一条视频的帖子, 另外写在 launch-day.md 里.
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
CATALOG = ROOT / "docs/release/video-catalog.md"
VIDEO = ROOT / "apps/mobile/store/video"
SCREENSHOTS = ROOT / "apps/mobile/store/screenshots/en-v2"
LAUNCH = dt.date(2026, 12, 8)
ET, BJ = ZoneInfo("America/New_York"), ZoneInfo("Asia/Shanghai")


@dataclass
class Video:
    code: str
    name: str
    file: str  # 相对 VIDEO
    cover: str  # 相对 VIDEO
    cover_note: str
    title: str
    copy: str


def cells(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip("|").split("|")]


def unquote(s: str) -> str:
    return s.strip().strip("`")


def section(md: str, heading: str) -> str:
    """从以 heading 开头的二级标题到下一个二级标题."""
    start = md.index(heading)
    end = md.find("\n## ", start + 1)
    return md[start : end if end != -1 else None]


def rows(text: str) -> list[list[str]]:
    out = []
    for line in text.splitlines():
        if line.startswith("|") and not re.match(r"^\|\s*[-#]", line) and "---" not in line:
            out.append(cells(line))
    return out


def parse_catalog(md: str) -> tuple[dict[str, Video], dict[str, tuple[str, str]], list[list[str]]]:
    videos: dict[str, Video] = {}
    # S: | 名字 | 文件 | 时长 | 内容 | 发布 | 封面 | 标题 | 文案 |
    shorts = section(md, "## 三、")
    for r in rows(shorts.split("**预热版文案**")[0]):
        code = r[0].split()[0]
        if not re.fullmatch(r"S\d+", code):
            continue
        cover_file, _, note = r[5].partition("（")
        videos[code] = Video(code, r[0], unquote(r[1]), "covers/" + unquote(cover_file), note.rstrip("）"), r[6], r[7])
    # 预热版: | 日期 | 代号 | 文案 | 标题 |
    preheat = {}
    for r in rows(shorts.split("**预热版文案**")[1]):
        if len(r) >= 4 and re.fullmatch(r"S\d+", r[1]):
            preheat[r[1]] = (r[2], r[3])
    # K: | 代号 | 文件 | 片名 | 内容 | 发布 | 标题 | 文案 |
    for r in rows(section(md, "## 五、")):
        if re.fullmatch(r"K\d+", r[0]):
            file = unquote(r[1])
            cover = "covers/" + Path(file).stem.replace("-1080x1920", "") + "-cover.png"
            videos[r[0]] = Video(r[0], f"{r[0]} {r[2]}", file, cover, "", r[5], r[6])
    # C: | 代号 | 名字 | 片名 | 内容 | 发布 | 标题 | 文案 |
    for r in rows(section(md, "## 六、")):
        if re.fullmatch(r"C\d+", r[0]):
            slug = unquote(r[1])
            videos[r[0]] = Video(r[0], f"{r[0]} {r[2]}", f"films/folio-{slug}-1080x1920.mp4", f"covers/folio-{slug}-cover.png", "", r[5], r[6])
    calendar = [r for r in rows(section(md, "## 九、")) if re.match(r"\d+/\d+", r[0])]
    return videos, preheat, calendar


def cal_date(s: str) -> dt.date:
    m, d = (int(x) for x in re.match(r"(\d+)/(\d+)", s).groups())
    return dt.date(2026 if m >= 6 else 2027, m, d)


def beijing(day: dt.date, hhmm: str) -> str:
    h, m = (int(x) for x in hhmm.split(":"))
    t = dt.datetime(day.year, day.month, day.day, h, m, tzinfo=ET).astimezone(BJ)
    return t.strftime("%m/%d %H:%M")


def strip_tags(copy: str) -> str:
    return re.sub(r"\s*#\w+", "", copy).strip()


def with_suffix(copy: str, suffix: str) -> str:
    """把一句话加在话题标签前面."""
    m = re.search(r"\s#\w", copy)
    if not m:
        return f"{copy} {suffix}"
    return f"{copy[: m.start()]} {suffix}{copy[m.start():]}"


def disclosures(code: str) -> list[str]:
    out = []
    if code[0] in "SFM":
        out.append("AI 旁白：TikTok 打开「AI-generated content」，Instagram 打开「AI info」")
    if code[0] in "SFKM":
        out.append("推广自己的产品：TikTok 发布页「Content disclosure → Your brand」")
    if not out:
        out.append("不用打开任何声明标签（Folio 小短片不讲产品）")
    return out


def post_md(day: dt.date, time: str, v: Video, copy: str, title: str, note: str) -> str:
    kind = v.code[0]
    lines = [
        f"# {day:%m/%d}（{'一二三四五六日'[day.weekday()]}）{time} ET · {v.name}",
        "",
        f"北京时间 {beijing(day, time)}。{note}".rstrip("。") + "。",
        "",
        f"- 视频：`{Path(v.file).name}`",
        f"- 封面：`{Path(v.cover).name}`（YouTube 用同名 `.jpg`）" + (f"，{v.cover_note}" if v.cover_note else ""),
        "",
        "## 发在哪（都用同一个视频文件、同一时间）",
        "",
        "- [ ] **TikTok**（品牌号）：电脑网页版 tiktok.com/tiktokstudio/upload → 上传 → 文案贴下面的「文案」→ Cover 上传封面 → Schedule 选时间",
        "- [ ] **Instagram Reels**（品牌号）：Meta Business Suite → Create reel → 文案同上 → 封面上传 → Schedule；勾「Show in profile grid」",
        "- [ ] **YouTube Shorts**（品牌号）：YouTube Studio → 上传 → 标题、简介见下面 → 缩略图上传 `.jpg` → Visibility 选 Schedule",
    ]
    if kind == "S":
        lines.append("- [ ] **X**（个人号）：回复在置顶的上架帖下面（串成 thread），用「X 文案」；上架前（12/8 之前）单独发")
    elif kind == "K":
        lines.append("- [ ] **X**（个人号）：单独发一条（不进 thread），用「X 文案」")
    else:
        lines.append("- [ ] X（品牌号，可选）：用「X 文案」")
    lines.append("- [ ] 发出后：Reels 10 分钟内转到 Stories；头一小时回复每条评论")
    lines += ["", "## 声明标签", ""] + [f"- {d}" for d in disclosures(v.code)]
    lines += [
        "",
        "## 标题（YouTube Shorts）",
        "",
        title,
        "",
        "## 文案（TikTok、Reels；也是 YouTube 简介）",
        "",
        copy,
        "",
        "## X 文案（去掉话题标签）",
        "",
        strip_tags(copy),
        "",
    ]
    return "\n".join(lines)


def link(src: Path, dst: Path) -> None:
    if dst.exists():
        dst.unlink()
    try:
        os.link(src, dst)
    except OSError:
        shutil.copy2(src, dst)


def jpg(png: Path, dst: Path) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(png), "-q:v", "3", str(dst)], check=True)


def build_day(out: Path, day: dt.date, time: str, codes: list[str], note: str, videos, preheat) -> list[str]:
    made = []
    for code in codes:
        v = videos.get(code)
        if not v:
            continue
        title, copy = v.title, v.copy
        if day < LAUNCH and code in preheat:
            copy, title = preheat[code]
            note = (note + "；用预热版文案（还没有 App Store 链接）").lstrip("；")
        if code in {"K9", "K10", "K11", "K12"}:
            copy = with_suffix(copy, "Askfolio is coming soon to the App Store." if day < LAUNCH else "Link in bio.")
        folder = out / f"{day:%Y-%m-%d}-{code}"
        folder.mkdir(parents=True, exist_ok=True)
        link(VIDEO / v.file, folder / Path(v.file).name)
        link(VIDEO / v.cover, folder / Path(v.cover).name)
        jpg(VIDEO / v.cover, folder / (Path(v.cover).stem + ".jpg"))
        (folder / "post.md").write_text(post_md(day, time, v, copy, title, note), encoding="utf-8")
        made.append(folder.name)
    return made


LAUNCH_DAY = """# 12/8（二）上架日：逐小时清单

时间都是美国东部时间（ET），括号里是北京时间。文案出处：`docs/ideas/platform/launch-media.md` 第四节、`docs/release/video-catalog.md` 第二节。
**先做**：App Store 链接拿到后，把下面所有 `<App Store 链接>` 换掉；前一天（12/7）就把 YouTube 视频传好、设成「不公开」，拿到链接给 Product Hunt。

## 前一天（12/7）准备

- [ ] YouTube Studio 上传 F1（`F1-*` 文件夹），标题、简介见 `F1-youtube.md`，缩略图用 `.jpg`；Visibility 选「Schedule → Set as Premiere」12/8 09:00 ET
- [ ] YouTube 上传 M1–M4（`M-modules/`）、H1 和 H3（`H-howto/`）：各自定时 12/8 09:00，建两个播放列表「Askfolio features」「How to use Askfolio」，简介见 `M-modules/README.md`、`H-howto/README.md`。**H2 先不传**（录到了 v1 隐藏的「追问」开关）
- [ ] Product Hunt 预约 12/8 上线：Name / Tagline / Description / 视频（F1 的 YouTube 链接）/ 截图（`instagram-carousel/` 里的 6 张也可以用），见下面「Product Hunt」
- [ ] TikTok、Reels、Shorts 定时 12:00 的 F2（`F2-*` 文件夹）和 19:00 的 K1（`2026-12-08-K1/`）

## 当天

| ET | 北京 | 做什么 |
|---|---|---|
| 03:01 | 16:01 | Product Hunt 上线，马上发作者第一条评论；App Store Connect 把宣传文本改成首发价那句（`pricing.md` 第二节） |
| 09:00 | 22:00 | YouTube 首映自动开始；**X（个人号）**发上架帖 + F1 横屏视频并置顶，App Store 链接放第一条回复；**LinkedIn（个人号）**发长帖 + F1，链接放第一条评论 |
| 10:00 | 23:00 | Reddit（个人号）r/SideProject，附 F2 竖屏（学习类版隔一两天，先读版规） |
| 12:00 | 次日 01:00 | F2 定时发出（TikTok、Reels、Shorts）；Instagram 发截图轮播（`instagram-carousel/`） |
| 19:00 | 次日 08:00 | K1 定时发出；在 TikTok、Instagram 主页**置顶** K1；Instagram 转到 Stories |
| 全天 | | 回复 Product Hunt、Reddit、各平台的每一条评论 |

## X 上架帖（个人号，09:00，置顶；附 F1 横屏视频）

```
Askfolio is live on the App Store 🎉
Turn your notes into a tutor:
📄 PDFs, Word docs, photos of your textbook
💬 Answers that cite the exact passage
🤖 An AI agent that quizzes you and follows up on what you missed
```

第一条回复：`<App Store 链接>`

## LinkedIn（个人号，09:00；附 F1 横屏视频）

```
I built Askfolio to learn RAG and LangGraph, and it turned into an app I actually use.
You upload your notes. Every answer cites the exact passage it came from. Then an AI agent, built with LangGraph, writes questions from each section, grades what you write, and asks a follow-up when you miss a point. A study report tracks what you know, and the tutor picks what to explain or ask next.
Now on the App Store for iPhone and iPad (link in the first comment).
Happy to talk about the retrieval and agent design in the comments.
#RAG #LangGraph #AI #buildinpublic #edtech
```

第一条评论：`<App Store 链接>`

## Product Hunt

- **Name**：Askfolio
- **Tagline**：Turn your notes into a tutor that quizzes you
- **Description**：Upload PDFs, Word docs or photos of your textbook. Ask anything and every answer cites the exact passage. Then practice with an AI agent that writes questions from your notes, checks your answers and follows up on what you missed. A study report shows what to review next. iPhone and iPad.
- **First comment**：为什么做（读三遍还是忘）→ 回答怎么做到有出处（RAG）→ 出题的 agent 怎么决定下一步（LangGraph）→ 问大家最想要什么新练法。用自己的口气写，不要像广告
- 不要群发消息求 upvote；可以告诉朋友「今天上线了，想听意见」

## Reddit（个人号，10:00，r/SideProject；附 F2 竖屏）

- 标题：`I made an app that turns your notes into quizzes (and shows where each answer came from). Feedback welcome`
- 正文：说清是自己做的、怎么用、想要什么反馈；链接放在正文最后
- 账号还没攒够 karma（几十到一百）就先别发，改到 12 月中旬，见 `docs/release/social-accounts.md`

## Instagram 截图轮播（12:00，`instagram-carousel/`）

```
Meet Askfolio 📚 Swipe to see how it works:
1️⃣ Add PDFs, docs or a photo of a page
2️⃣ Ask anything, with the exact source
3️⃣ Practice with an AI agent that writes your questions
4️⃣ Watch every section level up
Launch price $0.99 until January 12 (US price). Link in bio.
#studytok #studyapp #AIstudy
```
"""


def youtube_md(md: str) -> str:
    f1 = md[md.index("### F1") : md.index("### F2")]
    title = re.search(r"\*\*YouTube 标题\*\*：(.+)", f1).group(1).strip()
    desc = "\n".join(line.strip().lstrip(">").strip() for line in f1.split("**YouTube 简介**：")[1].splitlines() if line.strip().startswith(">"))
    return f"# F1 完整版（横屏）· YouTube 首映 12/8 09:00 ET\n\n## 标题\n\n{title}\n\n## 简介\n\n{desc}\n\n末尾再加一行两个播放列表的链接。\n"


def f2_md(md: str) -> tuple[str, str]:
    f2 = md[md.index("### F2") : md.index("### M1")]
    copy = re.search(r"\*\*文案（TikTok / Reels）\*\*：(.+)", f2).group(1).strip()
    title = re.search(r"\*\*标题（Shorts）\*\*：(.+)", f2).group(1).strip()
    return copy, title


def playlist_md(md: str, heading: str, prefix: str, skip: set[str]) -> tuple[str, list[tuple[str, str]]]:
    sec = md[md.index(heading) :]
    sec = sec[: sec.index("\n## ", 1) if "\n## " in sec[1:] else None]
    sec = sec[: sec.index("\n### ", 5)] if "\n### " in sec[5:] else sec
    intro = re.search(r"播放列表简介：\*(.+?)\*", sec).group(1)
    files, out = [], [f"# 播放列表简介\n\n{intro}\n"]
    for r in rows(sec):
        if re.fullmatch(prefix + r"\d+", r[0]) and r[0] not in skip:
            cover = unquote(r[4].partition("（")[0])
            files.append((unquote(r[1]), "covers/" + cover))
            out.append(f"## {r[0]} · `{Path(unquote(r[1])).name}`\n\n**标题**：{r[5]}\n\n**简介**：{r[6]}\n")
    return "\n".join(out), files


def build_launch(out: Path, md: str, videos) -> None:
    (out / "launch-day.md").write_text(LAUNCH_DAY, encoding="utf-8")
    for code, file, cover in [
        ("F1", "youtube/askfolio-full-landscape-1920x1080.mp4", "covers/askfolio-full-landscape-cover.png"),
        ("F2", "youtube/askfolio-full-portrait-1080x1920.mp4", "covers/askfolio-full-portrait-cover.png"),
    ]:
        folder = out / f"2026-12-08-{code}"
        folder.mkdir(parents=True, exist_ok=True)
        link(VIDEO / file, folder / Path(file).name)
        link(VIDEO / cover, folder / Path(cover).name)
        jpg(VIDEO / cover, folder / (Path(cover).stem + ".jpg"))
    (out / "2026-12-08-F1" / "F1-youtube.md").write_text(youtube_md(md), encoding="utf-8")
    copy, title = f2_md(md)
    f2 = Video("F2", "F2 完整版（竖屏）", "youtube/askfolio-full-portrait-1080x1920.mp4", "covers/askfolio-full-portrait-cover.png", "第 9 秒 Meet Askfolio", title, copy)
    text = post_md(LAUNCH, "12:00", f2, copy, title, "上架日")
    text = text.replace("- [ ] **X**（品牌号，可选）：用「X 文案」\n", "- [ ] X 不发（个人号 09:00 已经发了 F1 横屏）\n")
    (out / "2026-12-08-F2" / "post.md").write_text(text, encoding="utf-8")
    for name, heading, prefix, skip in [("M-modules", "### M1", "M", set()), ("H-howto", "## 四、", "H", {"H2"})]:
        text, files = playlist_md(md, heading, prefix, skip)
        folder = out / f"2026-12-08-{name}"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "README.md").write_text(text, encoding="utf-8")
        for file, cover in files:
            link(VIDEO / file, folder / Path(file).name)
            jpg(VIDEO / cover, folder / (Path(cover).stem + ".jpg"))
    carousel = out / "2026-12-08-instagram-carousel"
    carousel.mkdir(parents=True, exist_ok=True)
    for i, png in enumerate(sorted(SCREENSHOTS.glob("iphone-*.png")), 1):
        link(png, carousel / f"{i}-{png.name}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("start", type=dt.date.fromisoformat)
    ap.add_argument("end", type=dt.date.fromisoformat)
    ap.add_argument("--out", type=Path, default=ROOT / "apps/mobile/store/publish")
    args = ap.parse_args()

    md = CATALOG.read_text(encoding="utf-8")
    videos, preheat, calendar = parse_catalog(md)
    args.out.mkdir(parents=True, exist_ok=True)
    summary = []
    for r in calendar:
        day = cal_date(r[0])
        if not args.start <= day <= args.end:
            continue
        if day == LAUNCH:
            build_launch(args.out, md, videos)
            build_day(args.out, day, "19:00", ["K1"], "上架日；发完在 TikTok、Instagram 主页置顶到 1/12", videos, preheat)
            summary.append(f"| {r[0]} | 全天 | 上架日：先看 `launch-day.md` | F1、F2、M1–M4、H1、H3、K1、Instagram 轮播 |")
            continue
        codes = re.findall(r"\b[SKC]\d+\b", r[2])
        made = build_day(args.out, day, r[1], codes, r[3], videos, preheat)
        summary.append(f"| {r[0]} | {r[1]}（北京 {beijing(day, r[1])}） | {r[2]} | {'、'.join(made) or '（没有对应的视频文件，见说明）'} |")
    index = ["# 发布包", "", f"由 `scripts/publish-kit/build.py` 从 `docs/release/video-catalog.md` 生成，{args.start} 到 {args.end}。", "", "| 日期 | 时间（ET） | 发什么 | 文件夹 |", "|---|---|---|---|", *summary, ""]
    (args.out / f"README-{args.start:%m%d}-{args.end:%m%d}.md").write_text("\n".join(index), encoding="utf-8")
    print("\n".join(summary))
    print(f"→ {args.out}")


if __name__ == "__main__":
    main()
