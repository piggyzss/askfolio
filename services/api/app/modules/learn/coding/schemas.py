"""编程题的请求 / 响应模型 (docs/ideas/agent/learner-agent.md 第 5 项)."""

from pydantic import BaseModel, Field


class CodingCreate(BaseModel):
    """出一道编程题. section_id 不给 = 在有代码的节里随机挑."""

    section_id: str | None = None


class CodingExample(BaseModel):
    call: str
    expected: str


class CodingExercise(BaseModel):
    """给用户的题: 没有参考答案; 测试只给前两条当例子, 一共几条在 test_count."""

    id: str
    kb_id: str
    section_title: str
    title: str
    prompt: str
    function_name: str
    starter_code: str
    examples: list[CodingExample]
    test_count: int
    attempts: int
    solved: bool
    last_code: str | None = None


class CodingSubmit(BaseModel):
    code: str = Field(max_length=20_000)


class CodingTestResult(BaseModel):
    """一条测试的结果. visible: 是给用户看的例子 (带输入、期望、实际); 隐藏的只有对错和异常."""

    index: int
    visible: bool
    ok: bool
    call: str | None = None
    expected: str | None = None
    got: str | None = None
    error: str | None = None


class CodingResult(BaseModel):
    passed: int
    total: int
    tests: list[CodingTestResult]
    solved: bool
    timed_out: bool = False
    hint: str | None = None  # 没全过时模型写的一句提示 (不给答案)
    explanation: str | None = None  # 全过以后才给: 解题思路
