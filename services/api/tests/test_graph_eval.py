"""知识点图谱评测 (eval/graph): 指标算得对; 缓存让同样的调用只真调一次, 失败的不存."""

from pathlib import Path
from typing import Any

import pytest
from eval.graph import run
from eval.graph.metrics import compare, measure


def concept(key: str, area: int, *mentions: tuple[str, str]) -> dict[str, Any]:
    return {
        "key": key,
        "community": area,
        "mentions": [{"doc_id": d, "section_id": s} for d, s in mentions],
    }


STATE = {
    "organized": True,
    "rounds": 1,
    "issues": [],
    "sections": [{"doc_id": "a"}, {"doc_id": "a"}, {"doc_id": "b"}],
    "concepts": {
        "x": concept("x", 0, ("a", "a1")),
        "y": concept("y", 1, ("b", "b1")),
        "z": concept("z", 1, ("a", "a2")),
        "w": concept("w", 0, ("a", "a1")),
    },
    "relations": [
        # 跨领域、跨文档、两头都有证据
        {
            "source": "x",
            "target": "y",
            "kind": "link",
            "evidence": [{"section_id": "a1"}, {"section_id": "b1"}],
        },
        # 跨领域、同一份文档、只有一头的证据
        {"source": "w", "target": "z", "kind": "link", "evidence": [{"section_id": "a1"}]},
        # 跨领域但没找到出处 (被丢)
        {"source": "x", "target": "z", "kind": "link", "evidence": []},
        # 同一个领域里的: 不算
        {"source": "x", "target": "w", "kind": "link", "evidence": [{"section_id": "a1"}]},
    ],
}


def test_measure_counts_what_the_map_promises() -> None:
    m = measure(STATE)
    assert (m["concepts"], m["areas"], m["largest_area"], m["largest_share"]) == (4, 2, 2, 0.5)
    assert (m["links_proposed"], m["links_kept"]) == (3, 2)
    assert m["two_sided"] == 1 and m["cross_doc"] == 1
    assert m["sections_per_doc"] == {"a": 2, "b": 1}


def test_compare_marks_better_and_worse() -> None:
    rows = {
        k: mark
        for k, _, _, mark in compare(
            {"links_kept": 5, "largest_area": 30, "concepts": 9},
            {"links_kept": 3, "largest_area": 20, "concepts": 8},
        )
    }
    assert rows == {"links_kept": "好", "largest_area": "差", "concepts": ""}


async def test_cache_calls_the_model_once_and_skips_failures(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(run, "CACHE", tmp_path)
    calls: list[str] = []

    async def model(system: str, message: str, max_tokens: int) -> Any:
        calls.append(message)
        return None if message == "busy" else {"echo": message}

    tally = run.Tally()
    ask = run.cached(model, "m", tally)
    assert await ask("s", "hi", 10) == {"echo": "hi"}
    assert await ask("s", "hi", 10) == {"echo": "hi"}  # 第二次用缓存
    assert await ask("s", "busy", 10) is None
    assert await ask("s", "busy", 10) is None  # 失败的没存, 再调一次
    assert calls == ["hi", "busy", "busy"]
    assert (tally.cached, tally.live, tally.failed) == (1, 1, 2)

    offline = run.cached(None, "m", run.Tally())  # 只用缓存
    assert await offline("s", "hi", 10) == {"echo": "hi"}
    assert await offline("s", "new", 10) is None
    assert await run.cached(model, "other-model", run.Tally())("s", "hi", 10) == {"echo": "hi"}
    assert calls[-1] == "hi"  # 换了模型就不是同一个调用
