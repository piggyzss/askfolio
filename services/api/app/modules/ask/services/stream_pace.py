"""一次回答的 "出字节奏" 统计: 排查 "回答卡住又突然吐很快" 用.

ask/services/ask.py 每次回答结束记一行日志.
"""

import time
from dataclasses import dataclass, field


@dataclass
class StreamPace:
    """一次回答的 "出字节奏": 回答卡住或一下子吐很快时, 用它判断停顿是不是来自模型.

    结束时记一行日志 (summary): 首字用了多久 (从收到问题算起, 含检索), 分成多少块, 每块平均多少字,
    块和块之间最长停了多久, 停在第几个字. 前端在开发环境也打印同样的统计 (use-ask-stream.ts),
    两边一对就知道: 后端这里就有长停顿 → 是模型 / 服务商;
    后端均匀, 前端不均匀 → 是网络或代理在攒数据.
    """

    # lambda 而不是直接写 time.monotonic: 每次创建时再去取 time.monotonic (测试里换成假时钟才生效)
    started: float = field(default_factory=lambda: time.monotonic())
    first: float | None = None
    last: float | None = None
    chunks: int = 0
    chars: int = 0
    max_gap: float = 0.0
    max_gap_at: int = 0

    def delta(self, text: str) -> None:
        now = time.monotonic()
        if self.first is None:
            self.first = now
        elif self.last is not None and now - self.last > self.max_gap:
            self.max_gap, self.max_gap_at = now - self.last, self.chars
        self.last = now
        self.chunks += 1
        self.chars += len(text)

    def summary(self) -> str:
        if self.first is None:
            return "no text"
        ttft = self.first - self.started
        total = (self.last or self.first) - self.started
        per_chunk = self.chars / self.chunks
        return (
            f"ttft={ttft:.2f}s total={total:.2f}s chunks={self.chunks} chars={self.chars} "
            f"chars/chunk={per_chunk:.0f} max_gap={self.max_gap:.2f}s@{self.max_gap_at}"
        )
