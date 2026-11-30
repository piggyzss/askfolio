"""间隔重复复习 (docs/ideas/agent/learner-agent.md 第 3 项): 答过的题变成复习卡片, 按 FSRS 排下次什么时候复习.

schedule.py    FSRS 的包装 (纯函数): 新卡片的第一次排期、复习一次后的下次排期
repositories/  cards.py review_cards 集合 (每张卡的最新状态); logs.py review_logs 集合 (每复习一次一条)
service.py     从一轮的作答生成卡片、取到期的、复习一张
"""
