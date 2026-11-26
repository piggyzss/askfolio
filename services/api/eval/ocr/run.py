"""拍照识别的评测: 每张评测照片走一遍和线上一样的处理 (预处理 → 清晰度 → 识别 → 检查), 和人工整理的正确文字比.

运行 (在 services/api 下, 要 .env 里有平台的 Gemini key; 照片会发给 Gemini):
    uv run python -m eval.ocr.run --draft     给还没有正确文字的照片先识别出初稿, 写到 truth/ (你再对着照片改对)
    uv run python -m eval.ocr.run             评测, 写 eval/ocr/report.md
    uv run python -m eval.ocr.run --model gemini-3.6-flash      换个模型比一比
    uv run python -m eval.ocr.run --save-baseline               把这次的结果存成基线 (baseline.json), 以后都和它比

照片放 photos/, 正确文字放 truth/ (同名 .md), 拍摄清单见 README.md.
识别结果按 (模型, 照片指纹) 缓存在 .cache/ (不进 git): 改了指标、重跑报告不会再花钱; 换模型、换照片才会.
文件名前缀就是类别 (zh-01.jpg → zh), blur-* 是故意拍糊的: 期望被清晰度检查拦住, 不进识别.
"""

import argparse
import asyncio
import hashlib
import json
import statistics
import time
from pathlib import Path

from app.core.config import get_settings
from app.core.errors import PhotoUnreadableError
from app.llm import vision
from app.modules.documents.photos import images

from eval.ocr.metrics import cer, fabrication, wer

ROOT = Path(__file__).parent
PHOTOS = ROOT / "photos"
TRUTH = ROOT / "truth"
CACHE = ROOT / ".cache"
REPORT = ROOT / "report.md"
BASELINE = ROOT / "baseline.json"
SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
DRAFT_MARK = "<!-- 初稿: 模型识别的, 还没人工改过. 改对以后删掉这一行 -->\n"


def category(path: Path) -> str:
    return path.stem.split("-")[0]


async def transcribe(transcriber: vision.GeminiTranscriber, model: str, jpeg: bytes) -> tuple[str, float]:
    """识别一页 (有缓存就用缓存). 返回 (文字 或 "!失败原因", 秒数)."""
    key = CACHE / model / f"{hashlib.sha256(jpeg).hexdigest()}.json"
    if key.exists():
        cached = json.loads(key.read_text())
        return cached["text"], cached["seconds"]
    started = time.monotonic()
    result = await transcriber.transcribe(jpeg, "image/jpeg")
    seconds = round(time.monotonic() - started, 1)
    try:
        text = vision.check(result.raw, result.finish_reason)
    except PhotoUnreadableError as e:
        text = f"!{e.details.get('reason', 'unreadable')}"
    key.parent.mkdir(parents=True, exist_ok=True)
    key.write_text(json.dumps({"text": text, "seconds": seconds, "tokens": [result.completion.input_tokens, result.completion.output_tokens]}, ensure_ascii=False))
    return text, seconds


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--draft", action="store_true")
    parser.add_argument("--model")
    parser.add_argument("--save-baseline", action="store_true")
    args = parser.parse_args()

    s = get_settings()
    key = s.gemini_key
    if key is None:
        raise SystemExit("没有平台的 Gemini key (.env 的 ASKFOLIO_LLM_API_KEY, 平台 LLM 要是 gemini)")
    model = args.model or s.photo_model
    transcriber = vision.GeminiTranscriber(api_key=key.get_secret_value(), model=model, timeout=120)
    photos = sorted(p for p in PHOTOS.glob("*") if p.suffix.lower() in SUFFIXES)
    if not photos:
        raise SystemExit(f"{PHOTOS} 里还没有照片, 拍摄清单见 README.md")

    rows = []
    for path in photos:
        prepared = images.prepare(path.read_bytes())
        blurry = prepared.sharpness < s.photo_min_sharpness
        truth_path = TRUTH / f"{path.stem}.md"
        row = {"name": path.name, "category": category(path), "sharpness": prepared.sharpness, "blocked": blurry}
        if category(path) == "blur" or blurry:
            rows.append(row)
            continue
        text, seconds = await transcribe(transcriber, model, prepared.jpeg)
        row["seconds"] = seconds
        if args.draft:
            if not truth_path.exists() and not text.startswith("!"):
                TRUTH.mkdir(exist_ok=True)
                truth_path.write_text(DRAFT_MARK + text + "\n")
                print(f"初稿 → {truth_path.relative_to(ROOT)}")
            continue
        if not truth_path.exists():
            print(f"跳过 {path.name}: 没有正确文字 (先跑 --draft)")
            continue
        truth = truth_path.read_text()
        if truth.startswith(DRAFT_MARK.strip()[:10]):
            print(f"注意 {path.name}: 正确文字还是初稿, 没人工改过 (结果会虚高)")
        if text.startswith("!"):
            row.update(failed=text[1:])
        else:
            row.update(cer=round(cer(text, truth), 4), wer=wer(text, truth), fabrication=round(fabrication(text, truth), 4))
        rows.append(row)

    if args.draft:
        return
    write_report(rows, model, s.photo_min_sharpness)
    if args.save_baseline:
        BASELINE.write_text(json.dumps({"model": model, "rows": rows}, ensure_ascii=False, indent=2) + "\n")
        print(f"基线 → {BASELINE.relative_to(ROOT)}")


def mean(values: list[float]) -> str:
    return f"{statistics.mean(values):.3f}" if values else "-"


def write_report(rows: list[dict], model: str, min_sharpness: float) -> None:
    lines = [f"# 拍照识别评测 · {model}", "", f"清晰度下限 {min_sharpness}。CER / WER / 编造率越低越好；标点和排版不算错。", ""]
    lines += ["| 类别 | 页数 | CER | WER | 编造率 | 失败 | 平均耗时 |", "|---|---|---|---|---|---|---|"]
    for cat in sorted({r["category"] for r in rows if r["category"] != "blur"}):
        rs = [r for r in rows if r["category"] == cat and not r["blocked"]]
        ok = [r for r in rs if "cer" in r]
        lines.append(
            f"| {cat} | {len(rs)} | {mean([r['cer'] for r in ok])} | {mean([r['wer'] for r in ok if r['wer'] is not None])} "
            f"| {mean([r['fabrication'] for r in ok])} | {sum('failed' in r for r in rs)} | {mean([r['seconds'] for r in rs if 'seconds' in r])}s |"
        )
    blur = [r for r in rows if r["category"] == "blur"]
    wrongly_blocked = [r["name"] for r in rows if r["blocked"] and r["category"] != "blur"]
    lines += [
        "",
        f"故意拍糊的 {len(blur)} 张里拦住了 {sum(r['sharpness'] < min_sharpness for r in blur)} 张；"
        f"正常照片被误拦 {len(wrongly_blocked)} 张{('：' + '、'.join(wrongly_blocked)) if wrongly_blocked else ''}。",
        "",
        "## 每页",
        "",
        "| 照片 | 清晰度 | CER | 编造率 | 备注 |",
        "|---|---|---|---|---|",
    ]
    for r in rows:
        note = "被清晰度拦住" if r["blocked"] else r.get("failed", "")
        lines.append(f"| {r['name']} | {r['sharpness']} | {r.get('cer', '-')} | {r.get('fabrication', '-')} | {note} |")
    REPORT.write_text("\n".join(lines) + "\n")
    print("\n".join(lines[:4 + len({r['category'] for r in rows})]))
    print(f"报告 → {REPORT.relative_to(ROOT)}")


if __name__ == "__main__":
    asyncio.run(main())
