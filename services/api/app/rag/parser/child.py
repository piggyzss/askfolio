"""在独立的子进程里解析一个文件 (由 parse_isolated 启动, 不要直接用).

    python -m app.rag.parser.child <content_type>
    标准输入: 文件的原始字节      标准输出: 一行 JSON

    {"ok": true, "text": "...", "text_format": "plain", "pages": [0, 1200, ...]}
    {"ok": false, "message": "File is not UTF-8 encoded text"}      ← 读不出来 (UnreadableContentError)

只 import 解析需要的东西 (不读配置、不连数据库): 子进程起得快, 也不会因为配置问题启动失败.
"""

import json
import sys

from app.core.errors import UnreadableContentError
from app.rag.parser import parse


def _limit_memory(megabytes: int) -> None:
    """限制这个进程最多用多少内存: 畸形文件让解析库狂吃内存时, 只有子进程被系统拒绝分配, 不连累服务.
    只在 Linux 上有效 (线上的容器); macOS 不支持这个限制, 跳过."""
    try:
        import resource

        limit = megabytes * 1024 * 1024
        resource.setrlimit(resource.RLIMIT_AS, (limit, limit))
    except (ImportError, ValueError, OSError):
        pass


def main() -> None:
    content_type = sys.argv[1]
    _limit_memory(int(sys.argv[2]) if len(sys.argv) > 2 else 1024)
    data = sys.stdin.buffer.read()
    try:
        parsed = parse(data, content_type)
        out = {
            "ok": True,
            "text": parsed.text,
            "text_format": parsed.text_format,
            "pages": parsed.pages,
        }
    except UnreadableContentError as e:
        out = {"ok": False, "message": str(e)}
    sys.stdout.write(json.dumps(out))


if __name__ == "__main__":
    main()
