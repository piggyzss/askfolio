"""学习链路 (Learn): 用 LangGraph 编排一轮学习 - 出题 → 作答 → 批改 → (追问) → 收获.

    state.py   一轮学习的状态 (所有节点共享)
    ports.py   图要用的外部依赖的接口: 取原文, 出题
    nodes.py   每个节点 (函数) 和条件边的判断函数
    graph.py   把节点和边搭成图, 编译

设计: docs/ideas/agent/learn-graph.md. 基础概念: docs/learning/agent/langgraph-agent.md.
只用 LangGraph 做编排 (路线由代码决定, 模型只负责节点里的事), 代码里不用 LangChain 的接口.
"""
