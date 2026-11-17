#!/usr/bin/env node
/**
 * PreToolUse(Bash): 拦下这个仓库里不能跑的命令 (原来只靠记忆遵守, 现在由机器挡住).
 *   - pnpm/npm/yarn build, next build: 会覆盖 apps/web/.next, 弄坏正在 :3001 跑的 next dev.
 *     要检查能不能编译, 用 pnpm typecheck; 真要 build 的是 CI (没有 dev 服务器)
 *   - ruff format 不带具体的 .py 文件 (整个目录): 会重排 services/api 里已有的注释. 只格式化自己改的文件
 * 退出码 2 = 拦下, stderr 的内容会告诉 Claude 为什么, 该怎么做.
 */
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const command = String(input.tool_input?.command ?? "");

function block(reason) {
  process.stderr.write(`[askfolio hook] 已拦下: ${reason}\n`);
  process.exit(2);
}

// 这一段真正执行的是哪个程序, 后面跟着哪些参数. 跳过开头的 FOO=bar 和 npx / uv run 这类 "代跑" 的前缀,
// 所以 echo "pnpm build", grep build 这种只是提到这几个词的命令不会被误拦
const WRAPPERS = [["npx"], ["pnpm", "exec"], ["uv", "run"], ["exec"]];
function programOf(part) {
  let words = part.trim().split(/\s+/).filter(Boolean);
  while (words.length && /^[A-Z_][A-Z0-9_]*=/.test(words[0])) words = words.slice(1);
  for (const w of WRAPPERS) {
    if (w.every((x, i) => words[i] === x)) {
      words = words.slice(w.length);
      break;
    }
  }
  return { program: words[0], args: words.slice(1) };
}

// 一条命令可能用 && ; | 串起好几段, 每段单独看
for (const part of command.split(/&&|\|\||;|\|/)) {
  const { program, args } = programOf(part);
  if (["pnpm", "npm", "yarn", "next"].includes(program) && args.includes("build")) {
    block(
      "不要在本机跑 build (pnpm build / next build): 会覆盖 apps/web/.next, 弄坏正在 :3001 跑的 next dev. " +
        "检查类型用 `pnpm typecheck`, 页面用 e2e (pnpm test:e2e). 见 CLAUDE.md「不要做」",
    );
  }
  if (program === "ruff" && args[0] === "format") {
    // 参数里去掉选项 (-x / --x) 和重定向 (>/dev/null, 2>&1): 剩下的才是要格式化的文件
    const targets = args.slice(1).filter((w) => !w.startsWith("-") && !/^\d*[<>]/.test(w));
    if (targets.length === 0 || targets.some((t) => !t.endsWith(".py"))) {
      block(
        "不要对整个目录跑 ruff format: 会重排 services/api 里已有的注释. 只格式化自己改的文件, 例如 `uv run ruff format app/foo.py`",
      );
    }
  }
}
process.exit(0);
