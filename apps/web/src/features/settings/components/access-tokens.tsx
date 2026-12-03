"use client";

/**
 * 设置页「连接」: 让 Claude Code / Cursor / VS Code 通过 MCP 查知识库 (后端 services/api/app/mcp/server.py).
 * 2026-12-02 作者选的方案 A (参考 Figma 的「一个按钮 + 几句说明」):
 *
 *   三张一样大的卡片   软件自己的图标 + 名字 + 一句说明 + 一个按钮 (按钮都在卡片底部同一高度)
 *                      点了: 在后台生成一个以软件命名的令牌 (不用起名字), 然后
 *                        Claude Code  把一行命令复制到剪贴板
 *                        Cursor       打开 cursor:// 安装链接 (Cursor 弹窗问要不要加 Askfolio)
 *                        VS Code      打开 vscode:mcp/install 安装链接
 *                      卡片下面一块说下一步, 再给一份填好令牌的配置 (没打开、或者用别的工具时照着加); 令牌原文只显示这一次
 *   已连接的工具       原来的令牌列表: 名字 + 开头几位 + 生成日期 + 最近一次使用 + 最近 7 天调了几次; 每行能断开 (撤销)
 *
 * 原文不进列表、刷新就没了 (后端只存哈希): 丢了就断开再连一次.
 */

import { useState } from "react";
import { errorMessage } from "@askfolio/core/api";
import { formatDate, formatRelative } from "@askfolio/core/format";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { ConfirmDialog, ConfirmSubject } from "@/components/ui/confirm-dialog";
import { CopyButton } from "@/components/ui/copy-button";
import { Rich } from "@/components/ui/rich";
import type { AccessToken } from "@/lib/api/client";
import { createTokenAction, revokeTokenAction } from "../actions";
import { ClaudeLogo, CursorLogo, VsCodeLogo } from "./tool-logos";

type Tool = "claudeCode" | "cursor" | "vscode";
const TOOLS: { key: Tool; Logo: (p: { className?: string }) => React.ReactNode }[] = [
  { key: "claudeCode", Logo: ClaudeLogo },
  { key: "cursor", Logo: CursorLogo },
  { key: "vscode", Logo: VsCodeLogo },
];

/** 每种软件怎么加: Claude Code 一行命令; Cursor / VS Code 各自的一键安装链接; 别的工具照着加的 JSON 配置 */
export function setupFor(tool: Tool, mcpUrl: string, token: string) {
  const headers = { Authorization: `Bearer ${token}` };
  const command = `claude mcp add --transport http askfolio ${mcpUrl} --header "Authorization: Bearer ${token}"`;
  const config = JSON.stringify({ mcpServers: { askfolio: { url: mcpUrl, headers } } }, null, 2);
  const link =
    tool === "cursor"
      ? `cursor://anysphere.cursor-deeplink/mcp/install?name=askfolio&config=${encodeURIComponent(btoa(JSON.stringify({ url: mcpUrl, headers })))}`
      : tool === "vscode"
        ? `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: "askfolio", type: "http", url: mcpUrl, headers }))}`
        : null;
  return { command, config, link };
}

export function AccessTokens({ tokens, mcpUrl }: { tokens: AccessToken[]; mcpUrl: string }) {
  const dict = useT();
  const t = dict.settings.connect;
  const locale = useLocale();
  const [busy, setBusy] = useState<Tool | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ tool: Tool; token: string; copied: boolean } | null>(null);
  const [revoking, setRevoking] = useState<AccessToken | null>(null);

  async function connect(tool: Tool) {
    setBusy(tool);
    setError(null);
    const r = await createTokenAction(t.tools[tool].name);
    setBusy(null);
    if (!r.ok) return setError(errorMessage(r.error, dict));
    const setup = setupFor(tool, mcpUrl, r.data.token);
    let copied = false;
    if (setup.link) window.location.href = setup.link;
    else copied = await navigator.clipboard.writeText(setup.command).then(() => true, () => false);
    setResult({ tool, token: r.data.token, copied });
  }

  return (
    <div className="space-y-5">
      <ul className="grid gap-4 sm:grid-cols-3">
        {TOOLS.map(({ key, Logo }) => (
          <li key={key} className={`${panelClasses} flex flex-col p-5`}>
            <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl border border-line bg-canvas text-ink">
              <Logo className="size-6" />
            </span>
            <span className="mt-4 text-base font-medium text-ink">{t.tools[key].name}</span>
            {/* 说明最多两行, 留出两行的高度: 三张卡片的按钮在同一高度 */}
            <span className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-graphite">{t.tools[key].hint}</span>
            <Button className="mt-5 w-full" disabled={busy !== null} onClick={() => void connect(key)}>
              {busy === key ? t.working : t.tools[key].action}
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-graphite">{t.comingSoon}</p>
      {error && <Alert>{error}</Alert>}
      {result && <NextStep {...result} mcpUrl={mcpUrl} onDone={() => setResult(null)} />}

      {tokens.length > 0 && (
        <section>
          <h3 className="text-sm font-medium text-ink">{t.connected(tokens.length)}</h3>
          <ul className={`${panelClasses} mt-3 divide-y divide-line overflow-hidden`}>
            {tokens.map((tok) => (
              <li key={tok.id} className="flex items-center gap-3 px-5 py-3.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{tok.name}</span>
                  <span className="block font-mono text-xs text-graphite">
                    {tok.prefix}… · {t.createdOn(formatDate(tok.created_at, locale))} ·{" "}
                    {tok.last_used_at ? t.lastUsed(formatRelative(tok.last_used_at, locale)) : t.neverUsed}
                  </span>
                  <span className="block font-mono text-xs text-graphite">
                    <UsageLine usage={tok.usage_7d} />
                  </span>
                </span>
                <Button variant="ghost-danger" size="sm" onClick={() => setRevoking(tok)}>
                  {t.revoke}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        tone="danger"
        title={revoking ? t.revokeTitle(revoking.name) : ""}
        description={
          <>
            <ConfirmSubject>{revoking?.name ?? ""}</ConfirmSubject> {t.revokeBody}
          </>
        }
        action={() => revokeTokenAction(revoking!.id)}
      />
    </div>
  );
}

/** 最近 7 天: "Last 7 days: 128 calls · 13 stars · search 90 · read_section 30 · get_outline 5 · others 3".
 *  后端已按次数从多到少排好; 星星 (每 10 次 1 颗) 关着时是 0, 不显示 */
function UsageLine({ usage }: { usage: AccessToken["usage_7d"] }) {
  const t = useT().settings.connect;
  if (usage.total === 0) return <>{t.noUsage7d}</>;
  const tools = Object.entries(usage.by_tool);
  const top = tools.slice(0, 3);
  const others = tools.slice(3).reduce((sum, [, n]) => sum + n, 0);
  const parts = [t.usage7d(usage.total), ...(usage.stars > 0 ? [t.usageStars(usage.stars)] : []), ...top.map(([name, n]) => `${name} ${n}`)];
  if (others > 0) parts.push(t.usageOthers(others));
  return <>{parts.join(" · ")}</>;
}

/** 点完按钮以后: 下一步说什么 + 一份填好令牌的命令 / 配置 (令牌只显示这一次) */
function NextStep({ tool, token, copied, mcpUrl, onDone }: { tool: Tool; token: string; copied: boolean; mcpUrl: string; onDone: () => void }) {
  const t = useT().settings.connect;
  const setup = setupFor(tool, mcpUrl, token);
  return (
    <div className={`${panelClasses} space-y-4 p-5`}>
      <p className="text-sm text-ink">{setup.link ? t.opening(t.tools[tool].name) : copied ? t.copied : t.tools.claudeCode.hint}</p>
      {setup.link ? (
        <>
          <p className="text-sm text-graphite">{t.fallback}</p>
          <Snippet text={setup.config} />
        </>
      ) : (
        <Snippet text={setup.command} />
      )}
      <p className="text-sm text-graphite">
        <Rich text={t.tryIt} /> {t.onceOnly}
      </p>
      <Button variant="secondary" size="sm" onClick={onDone}>
        {t.done}
      </Button>
    </div>
  );
}

function Snippet({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas px-4 py-3">
      <pre className="overflow-x-auto font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-ink">
        {text}
      </pre>
      <div className="mt-2 flex justify-end">
        <CopyButton text={text} />
      </div>
    </div>
  );
}
