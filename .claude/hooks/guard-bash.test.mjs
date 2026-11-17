#!/usr/bin/env node
/**
 * guard-bash.mjs 的测试: node .claude/hooks/guard-bash.test.mjs
 * (测试用例写在文件里, 不放在命令行上: 否则 hook 会把测试命令本身拦下)
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const guard = fileURLToPath(new URL("./guard-bash.mjs", import.meta.url));
const cases = [
  ["pnpm build", "block"],
  ["cd apps/web && pnpm run build", "block"],
  ["npx next build", "block"],
  ["NODE_ENV=production next build", "block"],
  ["pnpm --filter web build", "block"],
  ["uv run ruff format .", "block"],
  ["uv run ruff format", "block"],
  ["ruff format services/api", "block"],
  ["uv run ruff format app/main.py", "allow"],
  ["uv run ruff format app/a.py app/b.py >/dev/null 2>&1", "allow"],
  ["uv run ruff format app >/dev/null", "block"],
  ['echo "pnpm build"', "allow"],
  ["grep -rn build src | head", "allow"],
  ["pnpm typecheck && pnpm exec playwright test", "allow"],
  ["uv run ruff check .", "allow"],
];

let failed = 0;
for (const [command, expected] of cases) {
  const r = spawnSync("node", [guard], { input: JSON.stringify({ tool_input: { command } }), encoding: "utf8" });
  const got = r.status === 2 ? "block" : r.status === 0 ? "allow" : `exit ${r.status}`;
  const ok = got === expected;
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${expected.padEnd(5)} ${command}`);
}
process.exit(failed ? 1 : 0);
