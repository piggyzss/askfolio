#!/usr/bin/env node
/**
 * PostToolUse(Edit|Write): 改完一个文件马上检查它, 有问题当场告诉 Claude (退出码 2 + stderr), 不等到最后一起爆.
 *   apps/web、apps/mobile、packages/core 下的 .ts/.tsx → 那个包的 eslint (依赖方向, 没用到的 import, hooks 规则...), 警告也算
 *   services/api 下的 .py   → ruff check; 先跳过 E501 (行太长): 仓库里已有的长注释还没整理, 不让它们每次都冒出来
 * 只查这一个文件, 一两秒; 类型检查 (要看整个项目) 放在 Stop hook 里.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const file = input.tool_input?.file_path ?? input.tool_response?.filePath;
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
if (!file) process.exit(0);

const rel = relative(root, file);
let run;
// 有 eslint 配置的前端包, 和要查的目录
const LINTED = [
  ["apps/web", /^apps\/web\/(src|e2e)\/.*\.(ts|tsx)$/],
  ["apps/mobile", /^apps\/mobile\/(app|src)\/.*\.(ts|tsx)$/],
  ["packages/core", /^packages\/core\/src\/.*\.ts$/],
];
const pkg = LINTED.find(([, re]) => re.test(rel))?.[0];
if (pkg) {
  const cwd = join(root, pkg);
  run = { cwd, cmd: "pnpm", args: ["exec", "eslint", "--max-warnings=0", relative(cwd, file)], name: "eslint" };
} else if (/^services\/api\/.*\.py$/.test(rel)) {
  const cwd = join(root, "services/api");
  run = { cwd, cmd: "uv", args: ["run", "ruff", "check", "--ignore", "E501", relative(cwd, file)], name: "ruff check" };
} else {
  process.exit(0);
}

const r = spawnSync(run.cmd, run.args, { cwd: run.cwd, encoding: "utf8" });
if (r.status !== 0) {
  process.stderr.write(`[askfolio hook] ${run.name} 没通过: ${rel}\n${(r.stdout || "") + (r.stderr || "")}`.trim() + "\n");
  process.exit(2);
}
process.exit(0);
