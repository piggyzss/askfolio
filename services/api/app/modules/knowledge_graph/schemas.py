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
#   leads_to       流程里的下一步 (A 之后是 B). 现在不再生成, 只有以前生成的图里有
RelationType = Literal["is_a", "part_of", "depends_on", "confused_with", "related_to", "leads_to"]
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
    community: int  # 属于哪一团; -1 = 孤立的概念 (只有整理失败、退回第一版时才会有)
    hub: bool = False  # 这一团的主干 (第二版): 前端画成大一点的点, 连向中心; 团里的概念连向它
    degree: int  # 有几条关系
    mentions: list[GraphMention]


class GraphEvidence(BaseModel):
    """一条联系的出处: 原文里的一句 (逐字核对过), 点了打开文档、在这个位置标亮."""

    doc_id: str
    section_id: str
    title: str
    quote: str
    char_start: int  # 在全文里的位置 (码点), 和回答的出处同一套
    char_end: int


class GraphRelation(BaseModel):
    source: str  # 概念 id
    target: str
    type: RelationType
    section_id: str | None = None  # 依据哪一节
    label: str | None = None  # 关系名 (第二版整理给的联系: 「依赖」「用于」…)
    kind: str | None = None  # "link" = 整理给的联系 (有出处才留下); 没有 = 抽取时的细关系. 以前生成的图里还可能有 "flow" (流程), 前端不画
    why: str | None = None  # 为什么相连 (一句话, 根据出处写的)
    evidence: list[GraphEvidence] = []  # 出处: 原文里的一两句


class GraphCommunity(BaseModel):
    """一组联系紧密的概念 + 模型写的标题和摘要 (GraphRAG 回答全局问题靠它)."""

    id: int
    title: str  # 第二版: 主干的名字
    summary: str
    size: int
    hub: str | None = None  # 主干的概念 id (第二版)


class GraphDocument(BaseModel):
    """知识库里的一份文档: 图上每个知识点标出它来自哪几份 (按这个列表的顺序给颜色)."""

    id: str
    name: str


class KnowledgeGraph(BaseModel):
    status: GraphStatus
    error: str | None = None
    built_at: datetime | None = None
    progress: str | None = None  # 生成中: 「12 / 30 节」
    documents: list[GraphDocument] = []  # 生成时处理好的文档 (按上传顺序)
    topic: str | None = None  # 中心主题 (第二版; 模型根据知识库名、文档和概念推断). 退回第一版时没有
    concepts: list[GraphConcept] = []
    relations: list[GraphRelation] = []
    communities: list[GraphCommunity] = []
