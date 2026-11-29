"""评测结果和基线比: 掉得太多就失败 (每周在 CI 里跑一次, .github/workflows/eval.yml).

用法 (在 services/api 下):
    cp eval/baseline.json /tmp/base.json      # 先存一份仓库里的基线 (eval.run 会覆盖它)
    uv run python -m eval.run                 # 只评检索, 不调回答模型
    uv run python -m eval.compare /tmp/base.json eval/baseline.json

比哪些: 原题和难题两组, 各自的 Recall@3、MRR、上下文命中率、拒答判断. 任何一项比基线低 TOLERANCE 以上就算退步.
不比 Recall@1: 题少 (几十道), 一两道题的名次变化就会抖好几个点, 拿它报警会天天误报.
变好了不算失败; 想把变好的结果当成新基线, 本地跑一遍 eval.run 再提交 baseline.json.
"""

import json
import sys
from pathlib import Path

TOLERANCE = 0.03  # 3 个百分点: 33 题里错 1 道题差不多就是 3 个点
GROUPS = ("原题", "难题")


def metrics(group: dict) -> dict[str, float]:
    return {
        "recall@3": group["recall"]["@3"],
        "mrr": group["mrr"],
        "context": group["context"],
        "gate": group["gate"],
    }


def regressions(base: dict, new: dict, tolerance: float = TOLERANCE) -> list[str]:
    """退步了的指标, 每条一句话; 空 = 没有退步."""
    out = []
    for name in GROUPS:
        if name not in base or name not in new:
            continue
        b, n = metrics(base[name]), metrics(new[name])
        for key, before in b.items():
            after = n[key]
            if before - after > tolerance:
                out.append(f"{name} {key}: {before:.3f} -> {after:.3f}")
    return out


def main(base_path: str, new_path: str) -> int:
    base = json.loads(Path(base_path).read_text())
    new = json.loads(Path(new_path).read_text())
    found = regressions(base, new)
    for line in found:
        print(f"REGRESSION  {line}")
    if not found:
        print(f"no regression (tolerance {TOLERANCE:.0%})")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
