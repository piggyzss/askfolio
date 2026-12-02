/**
 * GET /api/milestone-card?a=&d=&k=&m=&n=&s=&y=&sig= → 里程碑分享卡 PNG (1080×1350).
 * 网址由后端给 (一轮练完时的 milestone.share_url), 数字都在网址里, 这里验过签名再画, 不读数据库、不用登录:
 * 手机 App 下载它再交给系统分享, 链接本身发出去也能直接打开.
 * 同一个网址永远是同一张图, 可以长期缓存.
 */
import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import { type Card, CountCard, H, MasteryCard, W } from "./card";
import { verified } from "./sign";

export const runtime = "nodejs";

const KINDS = new Set(["answers", "days", "document"]);
const font = (file: string) => readFile(new URL(`./fonts/${file}`, import.meta.url));

function parse(q: URLSearchParams): Card | null {
  const int = (k: string) => {
    const v = q.get(k);
    return v !== null && /^\d{1,7}$/.test(v) ? Number(v) : null;
  };
  const [count, answers, sections, documents, days] = ["n", "a", "s", "d", "y"].map(int);
  const kind = q.get("k") ?? "";
  const month = q.get("m") ?? "";
  if (!KINDS.has(kind) || !/^\d{4}-\d{2}$/.test(month)) return null;
  if (count === null || answers === null || sections === null || documents === null || days === null) return null;
  return { kind: kind as Card["kind"], count, answers, sections, documents, days, month };
}

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const card = verified(q) ? parse(q) : null;
  if (!card) return new Response("Not found", { status: 404 });
  const [regular, medium, mono] = await Promise.all([
    font("Figtree_400Regular.ttf"),
    font("Figtree_500Medium.ttf"),
    font("SourceCodePro_400Regular.ttf"),
  ]);
  return new ImageResponse(card.kind === "document" ? <MasteryCard {...card} /> : <CountCard {...card} />, {
    width: W,
    height: H,
    fonts: [
      { name: "Figtree", data: regular, weight: 400 },
      { name: "Figtree", data: medium, weight: 500 },
      { name: "Mono", data: mono, weight: 400 },
    ],
    headers: { "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
