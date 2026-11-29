"""学习链路 (Learn): 用 LangGraph 编排一轮学习 - 出题 → 作答 → 批改 → (追问) → 收获.

    state.py   一轮学习的状态 (所有节点共享)
    ports.py   图要用的外部依赖的接口: 取原文, 出题, 批改, 辅导决定下一步
    nodes.py   每个节点 (函数) 和条件边的判断函数
    graph.py   把节点和边搭成图, 编译
    adaptive.py  自适应的一轮 (模型决定下一步)
    tutor.py + prompts.py  调模型出题、批改、追问; demo.py  演示版 (不调模型, e2e 测试用户用)
    checkpoint.py  MongoDB 存档器; progress.py  软状态规则 (纯函数)

这个包只管编排, 不读写数据库: 取原文的真实现在 learn/services/passages.py, 通过 ports.py 的接口交进来
(pyproject.toml 的 import-linter 规则四会检查).

现在怎么走: docs/agents.md 第三、四部分 (设计稿 docs/ideas/agent/learn-graph.md). 基础概念: docs/learning/agent/langgraph-agent.md.
只用 LangGraph 做编排 (路线由代码决定, 模型只负责节点里的事), 代码里不用 LangChain 的接口.
"""
