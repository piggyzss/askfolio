# taskapi —— 第 1 周练习项目

一个任务管理 API 练习项目，和主项目 Askfolio 分开。

这里的 41 个测试是现成的判分标准：D10 的限时练习会清空实现、只留测试，
在 60 分钟内从空文件写出一个完整的 CRUD 模块。

## 常用命令

```bash
cd services/taskapi
uv sync              # 安装依赖（首次会自动下载 Python 3.12）
uv run pytest -q     # 跑测试
uv run pytest -q tests/test_models.py::TestTaskCreate   # 只跑一组
uv run ruff check .  # lint
uv run ruff format . # 格式化
uv run mypy          # 类型检查（strict）
```

## 练习任务

实现 `src/taskapi/models.py` 和 `src/taskapi/store.py` 中所有 `TODO`，
让 41 个测试全绿，并且 `ruff check` 和 `mypy` 都没有报错。

**建议顺序**：
1. `TaskCreate` → 跑 `tests/test_models.py::TestTaskCreate`
2. `TaskUpdate` → 跑 `TestTaskUpdate`
3. `Task` → 跑 `tests/test_store.py::TestCreateAndGet`
4. `TaskStore` 的 create/get → 再 update/delete → 最后 list（分页最绕）

**规则**：
- 先自己写。卡住 15 分钟以上再来问我 —— 问「为什么」，不要直接要实现。
- 不要为了让测试通过而改测试。测试是需求规格。
- 每通过一组测试，在学习日志里记一句「我原本以为…实际是…」。

## 验收

```bash
uv run pytest -q && uv run ruff check . && uv run mypy
```

三条全绿，并且你能口头回答 `docs/learning/day01.md` 里的自测三问。
