"""把 FastAPI 的 OpenAPI 规范导出成 JSON, 前端据此生成 TS 类型.

运行: cd services/api && uv run python -m scripts.export_openapi > ../../packages/core/src/api/openapi.json
(前端的 `pnpm gen:api` 会调用这里, 一般不用手动跑)

为什么不直接取运行中的 http://localhost:8000/openapi.json?
  app.openapi() 只读路由和模型的定义, 不连数据库, 不跑 lifespan -
  不用起后端就能生成, CI 里也能跑 "生成一遍, 和提交的版本 diff" 来发现前后端契约漂移.
"""

import json
import sys

from app.main import app

json.dump(app.openapi(), sys.stdout, ensure_ascii=False, indent=2)
sys.stdout.write("\n")
