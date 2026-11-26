"""沙箱: 运行不可信的代码 (用户写的、模型写的). 通用知识见 docs/learning/agent/sandbox.md.

一个接口 (CodeRunner), 两种实现:
  local.py    本机子进程 + 资源上限. **只给开发和测试用**: 和服务器共用内核、文件系统、网络, 挡不住故意的恶意代码
  e2b.py      E2B 托管的 Firecracker 微虚拟机: 每次一台新的, 不联网、没有我们的密钥, 跑完销毁. 线上用它

调用方 (编程题判分) 只认接口: 给几个文件和一条命令, 拿回输出和退出码.
"""

from dataclasses import dataclass
from typing import Protocol

OUTPUT_LIMIT = 20_000  # 输出最多留这么多字: 狂打日志的代码不会把内存撑爆


@dataclass(frozen=True)
class RunResult:
    stdout: str
    stderr: str
    exit_code: int
    timed_out: bool = False


class CodeRunner(Protocol):
    name: str

    async def run(self, files: dict[str, str], command: list[str], timeout: float) -> RunResult:
        """在一个新的、隔离的环境里写好 files (相对路径 → 内容), 执行 command, 最多 timeout 秒."""
        ...


def clip(text: str) -> str:
    return text if len(text) <= OUTPUT_LIMIT else text[:OUTPUT_LIMIT] + "\n…(output truncated)"
