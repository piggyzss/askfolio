"""本机子进程沙箱: **不安全, 只给开发和测试用** (线上由 get_runner 拒绝).

能挡住的: 死循环 (时长上限 + CPU 秒数上限)、内存炸弹 (内存上限, macOS 上不一定生效)、
写大文件 (文件大小上限)、狂打输出 (截断)、读我们的环境变量 (子进程拿到的是空的环境).
挡不住的: 读写本机的其他文件、联网、利用内核漏洞. 这些要靠真正的隔离 (容器 / gVisor / 微虚拟机).
"""

import asyncio
import contextlib
import os
import resource
import sys
import tempfile
from pathlib import Path

from app.core import tracing
from app.sandbox.base import RunResult, clip

MEMORY_BYTES = 256 * 1024 * 1024
FILE_BYTES = 1024 * 1024


def _limits(cpu_seconds: int) -> None:
    """在子进程里、执行代码之前调用: 设资源上限. 某些上限在这个系统上不支持就跳过."""
    for limit, value in (
        (resource.RLIMIT_CPU, cpu_seconds),
        (resource.RLIMIT_AS, MEMORY_BYTES),
        (resource.RLIMIT_FSIZE, FILE_BYTES),
    ):
        with contextlib.suppress(ValueError, OSError):
            resource.setrlimit(limit, (value, value))


class LocalRunner:
    name = "local"

    @tracing.traced("sandbox.run")
    async def run(self, files: dict[str, str], command: list[str], timeout: float) -> RunResult:
        with tempfile.TemporaryDirectory(prefix="askfolio-sandbox-") as root:
            for rel, content in files.items():
                path = Path(root) / rel
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(content, encoding="utf-8")
            # 命令里的 python 换成当前解释器; -I: 隔离模式 (不读环境变量、不把当前目录以外的路径加进来)
            argv = [sys.executable, "-I", *command[1:]] if command[0] == "python" else command
            proc = await asyncio.create_subprocess_exec(
                *argv,
                cwd=root,
                env={"PATH": os.defpath},  # 空环境: 拿不到我们的密钥
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                preexec_fn=lambda: _limits(int(timeout) + 1),
            )
            try:
                out, err = await asyncio.wait_for(proc.communicate(), timeout)
            except TimeoutError:
                proc.kill()
                out, err = await proc.communicate()
                return RunResult(
                    clip(out.decode(errors="replace")), clip(err.decode(errors="replace")), -9, True
                )
            return RunResult(
                clip(out.decode(errors="replace")),
                clip(err.decode(errors="replace")),
                proc.returncode or 0,
            )
