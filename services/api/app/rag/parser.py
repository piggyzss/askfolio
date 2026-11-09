"""Parser: 文件字节 → 纯文本.

目前只支持 .md / .txt, 所以 "解析" 就是按 UTF-8 解码. PDF 等格式放在主线完成之后再加,
到时按文件类型分派到不同的解析函数, 调用方不用改.

索引任务和查看页用的是**同一个**解析函数: 查看页显示的, 就是被切分, 被检索的那份文本 (所见即所索引).
切块的 char_start / char_end 指的也是这份文本里的位置, 不是原始文件里的字节位置 -
以后不管原文件是什么格式, 引用锚点的含义都不变.
"""

from app.errors import UnreadableContentError


def parse(data: bytes) -> str:
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError as e:
        raise UnreadableContentError("File is not UTF-8 encoded text") from e
