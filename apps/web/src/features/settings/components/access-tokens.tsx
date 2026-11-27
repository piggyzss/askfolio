"use client";

/**
 * 设置页「连接」: 个人访问令牌, 给 Claude Code / Cursor 通过 MCP 查知识库 (后端 services/api/app/mcp/server.py).
 *
 *   生成   起个名字 → 「生成令牌」→ 原文只显示这一次, 连同两段现成的配置 (Claude Code 的命令 / Cursor 的 mcp.json)
 *   列表   名字 + 开头几位 + 生成日期 + 最近一次使用; 每行可以撤销 (确认弹窗)
 *
 * 原文不进列表、刷新就没了 (后端只存哈希): 丢了就撤销再生成一个.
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
import { Input } from "@/components/ui/input";
import { Rich } from "@/components/ui/rich";
import type { AccessToken } from "@/lib/api/client";
import { createTokenAction, revokeTokenAction } from "../actions";

export function AccessTokens({ tokens, mcpUrl }: { tokens: AccessToken[]; mcpUrl: string }) {
  const dict = useT();
  const t = dict.settings.connect;
  const locale = useLocale();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<AccessToken | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await createTokenAction(name.trim() || t.defaultName);
    setBusy(false);
    if (r.ok) {
      setCreated(r.data.token);
      setName("");
    } else setError(errorMessage(r.error, dict));
  }

  return (
    <div className="space-y-4">
      {created ? (
        <NewToken token={created} mcpUrl={mcpUrl} onDone={() => setCreated(null)} />
      ) : (
        <form onSubmit={create} className="flex gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.namePlaceholder}
            aria-label={t.nameLabel}
            maxLength={60}
            className="flex-1"
          />
          <Button type="submit" disabled={busy}>
            {t.create}
          </Button>
        </form>
      )}
      {error && <Alert>{error}</Alert>}

      {tokens.length === 0 ? (
        <p className="text-sm text-graphite">{t.empty}</p>
      ) : (
        <ul className={`${panelClasses} divide-y divide-line overflow-hidden`}>
          {tokens.map((tok) => (
            <li key={tok.id} className="flex items-center gap-3 px-5 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink">{tok.name}</span>
                <span className="block font-mono text-xs text-graphite">
                  {tok.prefix}… · {t.createdOn(formatDate(tok.created_at, locale))} ·{" "}
                  {tok.last_used_at ? t.lastUsed(formatRelative(tok.last_used_at, locale)) : t.neverUsed}
                </span>
              </span>
              <Button variant="ghost-danger" size="sm" onClick={() => setRevoking(tok)}>
                {t.revoke}
              </Button>
            </li>
          ))}
        </ul>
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

/** 刚生成的令牌: 原文 + 两段配置, 都能一键复制 */
function NewToken({ token, mcpUrl, onDone }: { token: string; mcpUrl: string; onDone: () => void }) {
  const t = useT().settings.connect;
  const claude = `claude mcp add --transport http askfolio ${mcpUrl} --header "Authorization: Bearer ${token}"`;
  const cursor = JSON.stringify(
    { mcpServers: { askfolio: { url: mcpUrl, headers: { Authorization: `Bearer ${token}` } } } },
    null,
    2,
  );
  return (
    <div className={`${panelClasses} space-y-4 p-5`}>
      <p className="text-sm text-ink">{t.created}</p>
      <Snippet text={token} />
      <p className="text-sm text-graphite">{t.step1}</p>
      <Snippet text={claude} />
      <p className="text-sm text-graphite">{t.step2}</p>
      <Snippet text={cursor} />
      <p className="text-sm text-graphite">
        <Rich text={t.tryIt} />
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
