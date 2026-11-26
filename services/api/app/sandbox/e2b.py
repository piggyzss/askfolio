"""E2B 沙箱: 每次运行开一台新的 Firecracker 微虚拟机, 跑完就销毁 (https://e2b.dev).

    create (不联网) → 写文件 → 运行命令 (超时) → 拿输出 → kill

微虚拟机有自己的内核, 和我们的服务器完全分开; 里面没有我们的任何密钥 (只有用户的代码和测试).
沙箱本身的存活时间也设了上限 (SANDBOX_LIFETIME): 就算 kill 没执行到 (进程崩了), 它也会自己关掉, 不会一直计费.
"""

import contextlib
import shlex

from e2b import AsyncSandbox, CommandExitException, TimeoutException

from app.core import tracing
from app.sandbox.base import RunResult, clip

SANDBOX_LIFETIME = 60  # 秒


class E2BRunner:
    name = "e2b"

    def __init__(self, api_key: str) -> None:
        self._api_key = api_key

    @tracing.traced("sandbox.run")
    async def run(self, files: dict[str, str], command: list[str], timeout: float) -> RunResult:
        sandbox = await AsyncSandbox.create(
            api_key=self._api_key, timeout=SANDBOX_LIFETIME, allow_internet_access=False
        )
        try:
            for rel, content in files.items():
                await sandbox.files.write(f"/home/user/job/{rel}", content)
            cmd = "cd /home/user/job && " + " ".join(shlex.quote(a) for a in command)
            try:
                result = await sandbox.commands.run(cmd, timeout=timeout)
            except CommandExitException as e:  # 退出码不是 0: 照样有输出
                return RunResult(clip(e.stdout or ""), clip(e.stderr or ""), e.exit_code)
            except TimeoutException:
                return RunResult("", "", -9, True)
            return RunResult(clip(result.stdout or ""), clip(result.stderr or ""), result.exit_code)
        finally:
            with contextlib.suppress(Exception):
                await sandbox.kill()
