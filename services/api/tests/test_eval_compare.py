"""评测和基线的比较 (eval/compare.py): 只有掉得超过容差才算退步."""

import json

from eval.compare import TOLERANCE, main, regressions


def summary(recall3=0.96, mrr=0.84, context=0.96, gate=0.97) -> dict:
    group = {
        "recall": {"@1": 0.7, "@3": recall3, "@5": 0.96},
        "mrr": mrr,
        "context": context,
        "gate": gate,
    }
    return {"原题": group, "难题": dict(group)}


def test_small_changes_and_improvements_pass():
    base = summary()
    assert regressions(base, summary(recall3=0.96 - TOLERANCE + 0.001)) == []
    assert regressions(base, summary(mrr=0.99)) == []  # 变好了不算失败


def test_a_real_drop_is_reported_per_group():
    found = regressions(summary(), summary(mrr=0.70))
    assert found == ["原题 mrr: 0.840 -> 0.700", "难题 mrr: 0.840 -> 0.700"]


def test_exit_code(tmp_path):
    base, new = tmp_path / "base.json", tmp_path / "new.json"
    base.write_text(json.dumps(summary()))
    new.write_text(json.dumps(summary(gate=0.5)))
    assert main(str(base), str(base)) == 0
    assert main(str(base), str(new)) == 1
