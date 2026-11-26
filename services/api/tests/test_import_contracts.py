"""import-linter 的合约要手写模块清单: 新加模块或子目录忘了登记, 那条规则就悄悄管不到它.

这里扫一遍 app/modules/, 和 pyproject.toml 里登记的清单对照:
  规则二 (模块之间只通过 api / schemas): 每个业务模块都要在 modules 里
  规则三 (模块内部分层): 每个直接放着 router / api / service / repository 的目录都要在 containers 里
"""

import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODULES = ROOT / "app" / "modules"

# 规则三的各层; 目录里有其中任何一个, 就要登记成 container
LAYER_FILES = {"api.py", "service.py", "repository.py", "worker.py"}
LAYER_DIRS = {"services", "repositories", "clients"}


def contracts() -> dict[str, dict]:
    config = tomllib.loads((ROOT / "pyproject.toml").read_text())
    return {c["name"]: c for c in config["tool"]["importlinter"]["contracts"]}


def dotted(path: Path) -> str:
    return ".".join(path.relative_to(ROOT).parts)


def packages() -> list[Path]:
    return sorted(
        p.parent
        for p in MODULES.rglob("__init__.py")
        if "__pycache__" not in p.parts and p.parent != MODULES
    )


def has_layers(package: Path) -> bool:
    names = {p.name for p in package.iterdir()}
    return bool(
        names & LAYER_FILES
        or names & LAYER_DIRS
        or any(n.startswith("router") and n.endswith(".py") for n in names)
    )


def test_every_module_is_independent() -> None:
    [independence] = [c for c in contracts().values() if c["type"] == "independence"]
    top_level = {dotted(p) for p in packages() if p.parent == MODULES}
    assert top_level - set(independence["modules"]) == set(), "加进规则二的 modules"


def test_every_layered_package_is_a_container() -> None:
    [inner] = [c for c in contracts().values() if c.get("containers")]
    layered = {dotted(p) for p in packages() if p.name not in LAYER_DIRS and has_layers(p)}
    assert layered - set(inner["containers"]) == set(), "加进规则三的 containers"
