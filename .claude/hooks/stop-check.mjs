#!/usr/bin/env node
/**
 * Stop: Claude 要结束这一轮时, 如果前端代码有改动, 先对改到的包跑一次类型检查.
 *   网页 / 手机 / 桌面: 只查改到的那个包
 *   共享包 (packages/core、packages/tokens): 三端都用它们, 改了就把所有包都查一遍 (仓库根的 pnpm typecheck)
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
// 每个包: 看哪些目录的改动
const PACKAGES = {
  "apps/web": ["apps/web/src", "apps/web/e2e"],
  "apps/mobile": ["apps/mobile/app", "apps/mobile/src"],
  "apps/desktop": ["apps/desktop/src", "apps/desktop/e2e"],
  "packages/core": ["packages/core/src"],
  "packages/tokens": ["packages/tokens/src", "packages/tokens/scripts"],
};
const SHARED = ["packages/core", "packages/tokens"];

const git = spawnSync("git", ["status", "--porcelain", "--untracked-files=all", "--", ...Object.values(PACKAGES).flat()], {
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

const touched = Object.keys(PACKAGES).filter((pkg) => changed.some((f) => f.startsWith(`${pkg}/`)));
// 改了共享包: 所有包一起查 (pnpm -r typecheck); 否则只查改到的包
const dirs = touched.some((p) => SHARED.includes(p)) ? ["."] : touched;
for (const dir of dirs) {
  const tsc = spawnSync("pnpm", ["-s", "typecheck"], { cwd: join(root, dir), encoding: "utf8" });
  if (tsc.status !== 0) {
    const where = dir === "." ? "所有前端包" : dir;
    process.stderr.write(`[askfolio hook] ${where} 类型检查没通过, 先修好再结束:\n${(tsc.stdout || "") + (tsc.stderr || "")}`.trim() + "\n");
    process.exit(2);
  }
}
writeFileSync(stateFile, fingerprint);
process.exit(0);
