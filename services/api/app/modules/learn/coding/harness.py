"""判题脚本: 和用户的代码一起放进沙箱, 逐条跑测试, 最后打印一行 JSON 结果.

    沙箱里的文件:  solution.py (用户的代码)   tests.json (测试)   harness.py (这个脚本)
    命令:          python harness.py <nonce>

每条测试是 {"call": "is_palindrome('abba')", "expected": "True"}: 在用户代码的命名空间里算 call,
和 expected 算出来的值比较 (==). 用户代码自己 print 的东西被收起来, 不混进结果.
结果行以 nonce 开头 (每次随机): 用户的代码不知道 nonce, 很难伪造一行「全部通过」.

已知的不足 (自己练习, 可以接受): 用户代码和判题脚本在同一个进程里, 存心作弊的代码可以翻调用栈找到 nonce.
正式的判题系统会把「跑用户代码」和「比较结果」放在两个进程里.
"""

import json
import secrets

SCRIPT = r"""
import contextlib, io, json, sys
nonce = sys.argv[1]
ns = {"__name__": "solution"}
load_error = None
try:
    with open("solution.py", encoding="utf-8") as f:
        source = f.read()
    with contextlib.redirect_stdout(io.StringIO()):
        exec(compile(source, "solution.py", "exec"), ns)
except BaseException as e:
    load_error = f"{type(e).__name__}: {e}"[:300]
with open("tests.json", encoding="utf-8") as f:
    tests = json.load(f)
results = []
for t in tests:
    if load_error:
        results.append({"ok": False, "error": load_error})
        continue
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            got = eval(t["call"], ns)
        expected = eval(t["expected"], {})
        results.append({"ok": bool(got == expected), "got": repr(got)[:200]})
    except BaseException as e:
        results.append({"ok": False, "error": f"{type(e).__name__}: {e}"[:300]})
print(nonce + json.dumps(results))
"""

TIMEOUT = 8.0  # 秒: 一次运行全部测试


def files(code: str, tests: list[dict[str, str]]) -> tuple[dict[str, str], list[str], str]:
    """要放进沙箱的文件、命令, 以及这次的 nonce."""
    nonce = "ASKFOLIO-" + secrets.token_hex(8) + ":"
    return (
        {"solution.py": code, "tests.json": json.dumps(tests), "harness.py": SCRIPT},
        ["python", "harness.py", nonce],
        nonce,
    )


def parse(stdout: str, nonce: str, count: int) -> list[dict[str, object]] | None:
    """从输出里找到以 nonce 开头的那一行. 没有 (超时、进程被杀、输出被截断) → None."""
    for line in reversed(stdout.splitlines()):
        if line.startswith(nonce):
            try:
                data = json.loads(line[len(nonce) :])
            except json.JSONDecodeError:
                return None
            if isinstance(data, list) and len(data) == count:
                return [d if isinstance(d, dict) else {"ok": False} for d in data]
            return None
    return None
