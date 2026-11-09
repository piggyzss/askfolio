"""存储层测试: 覆盖用户隔离, 分页, 部分更新, 异常语义."""

from datetime import UTC, datetime

import pytest

from taskapi.errors import DuplicateTitle, TaskNotFound
from taskapi.models import TaskCreate, TaskStatus, TaskUpdate
from taskapi.store import TaskStore


@pytest.fixture
def store():
    return TaskStore()


class TestCreateAndGet:
    def test_create_returns_task_with_server_fields(self, store):
        task = store.create("u1", TaskCreate(title="写周报"))
        assert task.id
        assert task.owner_id == "u1"
        assert task.title == "写周报"
        assert task.status is TaskStatus.TODO

    def test_timestamps_are_utc_aware(self, store):
        task = store.create("u1", TaskCreate(title="t"))
        assert task.created_at.tzinfo is not None
        assert task.created_at.utcoffset() == UTC.utcoffset(None)
        assert task.created_at <= datetime.now(UTC)
        assert task.updated_at == task.created_at

    def test_ids_are_unique(self, store):
        ids = {store.create("u1", TaskCreate(title=f"t{i}")).id for i in range(5)}
        assert len(ids) == 5

    def test_get_returns_created_task(self, store):
        created = store.create("u1", TaskCreate(title="t"))
        assert store.get("u1", created.id) == created

    def test_get_missing_raises(self, store):
        with pytest.raises(TaskNotFound):
            store.get("u1", "nope")

    def test_duplicate_title_within_owner_rejected(self, store):
        store.create("u1", TaskCreate(title="同名"))
        with pytest.raises(DuplicateTitle):
            store.create("u1", TaskCreate(title="同名"))

    def test_same_title_across_owners_is_fine(self, store):
        store.create("u1", TaskCreate(title="同名"))
        store.create("u2", TaskCreate(title="同名"))  # 唯一性是 owner 内的, 不是全局的


class TestIsolation:
    def test_other_owner_cannot_read(self, store):
        task = store.create("u1", TaskCreate(title="私密"))
        with pytest.raises(TaskNotFound):
            store.get("u2", task.id)

    def test_other_owner_cannot_update(self, store):
        task = store.create("u1", TaskCreate(title="私密"))
        with pytest.raises(TaskNotFound):
            store.update("u2", task.id, TaskUpdate(title="改掉"))

    def test_other_owner_cannot_delete(self, store):
        task = store.create("u1", TaskCreate(title="私密"))
        with pytest.raises(TaskNotFound):
            store.delete("u2", task.id)

    def test_list_only_returns_own_tasks(self, store):
        store.create("u1", TaskCreate(title="mine"))
        store.create("u2", TaskCreate(title="theirs"))
        page = store.list("u1")
        assert page.total == 1
        assert page.items[0].title == "mine"


class TestList:
    @pytest.fixture
    def seeded(self, store):
        for i in range(7):
            status = TaskStatus.DONE if i % 2 == 0 else TaskStatus.TODO
            store.create("u1", TaskCreate(title=f"task-{i}", status=status))
        return store

    def test_newest_first(self, seeded):
        titles = [t.title for t in seeded.list("u1").items]
        assert titles[0] == "task-6"
        assert titles == sorted(titles, key=lambda s: int(s.split("-")[1]), reverse=True)

    def test_pagination_slices_without_changing_total(self, seeded):
        page = seeded.list("u1", limit=3, offset=3)
        assert page.total == 7  # total 是过滤后, 分页前的总数
        assert page.limit == 3
        assert page.offset == 3
        assert len(page.items) == 3

    def test_offset_beyond_end_returns_empty(self, seeded):
        page = seeded.list("u1", limit=10, offset=100)
        assert page.items == []
        assert page.total == 7

    def test_status_filter_applies_before_pagination(self, seeded):
        page = seeded.list("u1", status=TaskStatus.DONE, limit=2)
        assert page.total == 4
        assert len(page.items) == 2
        assert all(t.status is TaskStatus.DONE for t in page.items)

    def test_empty_store_returns_empty_page(self, store):
        page = store.list("u1")
        assert page.items == []
        assert page.total == 0


class TestUpdate:
    def test_partial_update_leaves_other_fields_intact(self, store):
        task = store.create("u1", TaskCreate(title="原标题", priority=2, tags=["a"]))
        updated = store.update("u1", task.id, TaskUpdate(priority=5))
        assert updated.priority == 5
        assert updated.title == "原标题"
        assert updated.tags == ["a"]
        assert updated.id == task.id

    def test_update_refreshes_updated_at_only(self, store):
        task = store.create("u1", TaskCreate(title="t"))
        updated = store.update("u1", task.id, TaskUpdate(status=TaskStatus.DONE))
        assert updated.updated_at > task.updated_at
        assert updated.created_at == task.created_at

    def test_empty_update_is_a_noop_but_still_returns_task(self, store):
        task = store.create("u1", TaskCreate(title="t"))
        assert store.update("u1", task.id, TaskUpdate()).title == "t"

    def test_update_persists(self, store):
        task = store.create("u1", TaskCreate(title="t"))
        store.update("u1", task.id, TaskUpdate(title="改过了"))
        assert store.get("u1", task.id).title == "改过了"

    def test_update_to_existing_title_rejected(self, store):
        store.create("u1", TaskCreate(title="占位"))
        other = store.create("u1", TaskCreate(title="我的"))
        with pytest.raises(DuplicateTitle):
            store.update("u1", other.id, TaskUpdate(title="占位"))

    def test_update_missing_raises(self, store):
        with pytest.raises(TaskNotFound):
            store.update("u1", "nope", TaskUpdate(title="x"))


class TestDelete:
    def test_delete_then_get_raises(self, store):
        task = store.create("u1", TaskCreate(title="t"))
        store.delete("u1", task.id)
        with pytest.raises(TaskNotFound):
            store.get("u1", task.id)

    def test_delete_missing_raises(self, store):
        with pytest.raises(TaskNotFound):
            store.delete("u1", "nope")

    def test_delete_frees_the_title(self, store):
        task = store.create("u1", TaskCreate(title="同名"))
        store.delete("u1", task.id)
        store.create("u1", TaskCreate(title="同名"))  # 不应再冲突
