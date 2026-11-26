"""把后端的 ErrorCode 导出成前端的 TypeScript 常量 (packages/core/src/api/error-codes.ts).

运行: 前端的 `pnpm gen:api` 会调用这里, 一般不用手动跑.

为什么不直接用 OpenAPI 里的 ErrorCode?
  OpenAPI 的整数枚举只有数字 (5030301 | 5030302 | ...), 没有名字.
  前端代码里写 ErrorCode.LLM_NOT_CONFIGURED 比写 5030301 好读得多, 也不会抄错号.
"""

import sys

from app.core.errors import ErrorCode

lines = [
    "// 由 services/api/scripts/export_error_codes.py 生成，不要手改。",
    "// 改错误码请改后端的 app/core/errors.py（编号规则也在那里），然后运行 pnpm gen:api。",
    "",
    "export const ErrorCode = {",
    *(f"  {code.name}: {code.value}," for code in ErrorCode),
    "} as const;",
    "",
    "export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];",
]
sys.stdout.write("\n".join(lines) + "\n")
