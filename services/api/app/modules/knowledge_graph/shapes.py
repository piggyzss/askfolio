"""生成图谱的流程里传来传去的几种数据长什么样 (只是类型标注, 运行时就是普通的 dict).

为什么用 TypedDict 而不是 dataclass / Pydantic: 这些数据本来就是 dict (模型的 JSON 解析出来、原样存进 MongoDB、
评测的快照存成 JSON 文件), 换成对象要到处转换; TypedDict 不改运行时的任何东西, 只让 mypy 和读代码的人知道
「一个概念有哪些字段」, 拼错字段名能在检查时发现.

    SectionInput  一节原文 (service.load_sections 给出, 也存进评测快照)
    Concept       一个概念; community / hub / degree 是整理 (organize.apply / fallback) 之后才有的
    Relation      一条关系; label / kind 是整理给的联系才有, why / evidence 是找到出处之后才有
    Cluster       一团: 主干、标题、一句话、多少个概念
    Quote         一句证据: 原文里的哪一段 (char_start / char_end 是在整份文档里的位置)
"""

from typing import NotRequired, TypedDict


class SectionInput(TypedDict):
    doc_id: str
    section_id: str
    title: str
    text: str
    char_start: int  # text 的第 0 个字在整份文档里的位置 (证据换算成全文位置用)


class Mention(TypedDict):
    """概念出现在哪一节."""

    doc_id: str
    section_id: str
    title: str


class Concept(TypedDict):
    key: str  # 规范化的名字 (communities.key_of), 合并、连线都用它
    name: str
    description: str
    mentions: list[Mention]
    community: NotRequired[int]  # 属于第几团; -1 = 还没归团 (第一版里是孤立的)
    hub: NotRequired[bool]  # 是不是这一团的主干
    degree: NotRequired[int]  # 连了几条关系


Concepts = dict[str, Concept]  # key → 概念


class Quote(TypedDict):
    doc_id: str
    section_id: str
    title: str
    quote: str
    char_start: int
    char_end: int


class Relation(TypedDict):
    source: str  # 概念的 key
    target: str
    type: str  # merge.RELATION_TYPES 之一
    section_id: str | None  # 抽取时依据的那一节; 整理给的联系没有
    label: NotRequired[str | None]  # 联系的名字 (整理给的)
    kind: NotRequired[str]  # "link" = 整理给的联系 (要找出处)
    why: NotRequired[str | None]  # 为什么相连 (找出处那一步写的)
    evidence: NotRequired[list[Quote]]


class Cluster(TypedDict):
    id: int
    hub: str  # 主干概念的 key
    title: str
    summary: str
    size: NotRequired[int]


class Proof(TypedDict):
    """一条联系找到的出处."""

    why: str | None
    evidence: list[Quote]


class LinkToCheck(TypedDict):
    """找出处时交给模型的一条联系 (两端用概念名, 模型看得懂)."""

    id: int
    source: str
    target: str
    label: str


class EvidenceBatch(TypedDict):
    links: list[LinkToCheck]
    sections: dict[str, SectionInput]  # 标签 (S1, S2…) → 那一节
