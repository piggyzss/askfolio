#!/usr/bin/env node
/**
 * Stop: Claude 要结束这一轮时, 如果前端代码有改动, 先跑一次类型检查 (整个项目, 1 秒左右).
 * 没通过就不让它停 (退出码 2), 把错误交给它接着修.
 *   - stop_hook_active: 已经是因为这个 hook 在接着干了 → 不再拦, 防止死循环 (修不好时交给人)
 *   - 改动没变就不重复跑: 记下上次通过时改动文件的 "指纹" (.claude/hooks/.state, 不进 git)
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
if (input.stop_hook_active) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const git = spawnSync("git", ["status", "--porcelain", "--untracked-files=all", "--", "apps/web/src", "apps/web/e2e"], {
  cwd: root,
  encoding: "utf8",
});
const changed = git.stdout
  .split("\n")
  .map((l) => l.slice(3).trim())
  .filter((f) => /\.(ts|tsx)$/.test(f) && existsSync(join(root, f)));
if (changed.length === 0) process.exit(0);

// 指纹: 改动文件的路径 + 修改时间
const fingerprint = createHash("sha1")
  .update(changed.map((f) => `${f}:${statSync(join(root, f)).mtimeMs}`).join("\n"))
  .digest("hex");
const stateFile = join(root, ".claude/hooks/.state");
if (existsSync(stateFile) && readFileSync(stateFile, "utf8").trim() === fingerprint) process.exit(0);

const tsc = spawnSync("pnpm", ["exec", "tsc", "--noEmit"], { cwd: join(root, "apps/web"), encoding: "utf8" });
if (tsc.status !== 0) {
  process.stderr.write(`[askfolio hook] 前端类型检查没通过, 先修好再结束:\n${(tsc.stdout || "") + (tsc.stderr || "")}`.trim() + "\n");
  process.exit(2);
}
writeFileSync(stateFile, fingerprint);
process.exit(0);
