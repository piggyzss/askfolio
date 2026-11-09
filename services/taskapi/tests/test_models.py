"""模型层测试: 先让它们红, 再让它们绿."""

import pytest
from pydantic import ValidationError

from taskapi.models import TaskCreate, TaskStatus, TaskUpdate


class TestTaskCreate:
    def test_minimal_payload_applies_defaults(self):
        t = TaskCreate(title="写周报")
        assert t.title == "写周报"
        assert t.status is TaskStatus.TODO
        assert t.priority == 3
        assert t.tags == []

    def test_title_is_stripped(self):
        assert TaskCreate(title="  带空格  ").title == "带空格"

    @pytest.mark.parametrize("bad_title", ["", "   ", "x" * 121])
    def test_invalid_title_rejected(self, bad_title):
        with pytest.raises(ValidationError):
            TaskCreate(title=bad_title)

    @pytest.mark.parametrize("bad_priority", [0, 6, -1])
    def test_priority_out_of_range_rejected(self, bad_priority):
        with pytest.raises(ValidationError):
            TaskCreate(title="t", priority=bad_priority)

    def test_status_accepts_raw_string(self):
        # 枚举继承 str 的好处: 外部传字符串也能校验通过并转成枚举
        assert TaskCreate(title="t", status="doing").status is TaskStatus.DOING

    def test_unknown_status_rejected(self):
        with pytest.raises(ValidationError):
            TaskCreate(title="t", status="archived")

    def test_tags_are_normalized_and_deduped(self):
        t = TaskCreate(title="t", tags=["  Work ", "work", "AI", "ai", "work"])
        assert t.tags == ["work", "ai"]  # 去重 + 小写 + 保持首次出现顺序

    def test_default_tags_not_shared_between_instances(self):
        # Python 可变默认参数的经典坑 - 验证 Pydantic 帮你避开了
        a, b = TaskCreate(title="a"), TaskCreate(title="b")
        a.tags.append("x")
        assert b.tags == []


class TestTaskUpdate:
    def test_unset_fields_are_excluded(self):
        payload = TaskUpdate(priority=5)
        assert payload.model_dump(exclude_unset=True) == {"priority": 5}

    def test_empty_update_dumps_to_empty_dict(self):
        assert TaskUpdate().model_dump(exclude_unset=True) == {}

    def test_explicit_value_differs_from_unset(self):
        # 这是 PATCH 语义的核心: "没传" 和 "传了值" 必须能区分
        assert "title" not in TaskUpdate(priority=1).model_dump(exclude_unset=True)
        assert "title" in TaskUpdate(title="新标题").model_dump(exclude_unset=True)

    def test_constraints_still_apply(self):
        with pytest.raises(ValidationError):
            TaskUpdate(priority=99)
