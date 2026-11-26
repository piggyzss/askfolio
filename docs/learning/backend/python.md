# 专题 · Python 类型注解：TypedDict、dataclass、Pydantic、Annotated

> 通用知识，和 TypeScript 对照着看。FastAPI 怎么用这些类型，见 [`backend.md`](./backend.md)。

---

## 一、和 TypeScript 的两个区别

写法很像：`def f(n: int) -> str:` 对应 `function f(n: number): string`；`list[str]` 对应 `string[]`，`str | None` 对应 `string | null`，`Literal["a", "b"]` 对应 `"a" | "b"`。

1. **运行时不检查**：类型写错，代码照样跑。查错靠 mypy / Pyright，相当于 `tsc`。
2. **运行时还在**：TS 的类型编译后被擦掉，Python 的还留着，框架能读到。FastAPI、Pydantic、LangGraph 都靠这一点「读类型来干活」。

---

## 二、描述结构化数据的三种写法

```python
class Section(TypedDict):     # ① 字典 + 一份形状说明
    id: str

@dataclass
class Section:                # ② 自动生成构造函数的普通类
    id: str

class Section(BaseModel):     # ③ Pydantic：运行时会检查的类
    id: str
```

| | `TypedDict` | `@dataclass` | Pydantic `BaseModel` |
|---|---|---|---|
| 来自 | 标准库 | 标准库 | 第三方库 |
| 运行时的值 | 普通字典，`s["id"]` | 对象，`s.id` | 对象，`s.id` |
| 运行时检查类型 | 否 | 否 | **是**，能转的会转（`"3"` → `3`），不合法报错 |
| 像 TS 里的 | `type` / `interface` | 普通 `class` | `class` + zod |

怎么选，看**数据从哪来**：
- 从外面来、不可信（请求体、配置、模型返回的 JSON）→ Pydantic。
- 自己代码产生、在内部传 → dataclass；不该被改的加 `frozen=True`。
- 本来就要当字典用（存数据库、序列化）→ `TypedDict`。

---

## 三、`Annotated`：给类型贴一张便签

`Annotated[类型, 附加信息]`：类型检查器只看前面的类型，框架会读后面的附加信息。

```python
user_id: Annotated[str | None, Header()]          # FastAPI：从请求头取
title: Annotated[str, Field(max_length=200)]      # Pydantic：加约束
log: Annotated[list[str], operator.add]           # LangGraph：合并规则
```

类型说「它是什么」，便签说「框架该怎么处理它」。

---

## 本项目的例子

- Pydantic：接口的请求和响应，`services/api/app/modules/*/schemas.py`（响应外壳在 `app/core/schemas.py`）。
- `TypedDict`：LangGraph 的状态，`app/modules/learn/graph/state.py`（要存进 MongoDB，字典最省事）。
- `@dataclass(frozen=True)`：内部的小结构，`app/modules/learn/graph/ports.py`。
- `Annotated`：`app/deps.py`（依赖、请求头），`app/modules/learn/graph/state.py`（合并规则）。
