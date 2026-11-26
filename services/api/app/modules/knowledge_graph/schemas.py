"""知识点图谱的接口数据结构."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

# 关系的种类 (有方向: source → target)
#   is_a           A 是 B 的一种           「部分退款」是「退款」的一种
#   part_of        A 是 B 的一部分          「优惠券校验」是「下单流程」的一部分
#   depends_on     A 依赖 B (先懂 B 才懂 A) 「满减叠加规则」依赖「优惠券类型」
#   confused_with  A 和 B 容易混淆 (无方向)  「折扣」和「满减」
#   related_to     其他相关
RelationType = Literal["is_a", "part_of", "depends_on", "confused_with", "related_to"]
GraphStatus = Literal["none", "building", "ready", "failed"]


class GraphMention(BaseModel):
    """概念出现在哪一节: 点了打开文档、跳到那一节."""

    doc_id: str
    section_id: str
    title: str


class GraphConcept(BaseModel):
    id: str  # 规范化后的名字 (小写、去标点): 同名概念合并成一个
    name: str
    description: str
    community: int  # 属于哪一组 (社区); -1 = 孤立的概念
    degree: int  # 有几条关系
    mentions: list[GraphMention]


class GraphRelation(BaseModel):
    source: str  # 概念 id
    target: str
    type: RelationType
    section_id: str | None = None  # 依据哪一节


class GraphCommunity(BaseModel):
    """一组联系紧密的概念 + 模型写的标题和摘要 (GraphRAG 回答全局问题靠它)."""

    id: int
    title: str
    summary: str
    size: int


class KnowledgeGraph(BaseModel):
    status: GraphStatus
    error: str | None = None
    built_at: datetime | None = None
    progress: str | None = None  # 生成中: 「12 / 30 节」
    concepts: list[GraphConcept] = []
    relations: list[GraphRelation] = []
    communities: list[GraphCommunity] = []
