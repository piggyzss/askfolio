"""学习链路的评测: 切节, 出题有没有依据, 批改和金标一不一致, 追问会不会泄露答案.

    cd services/api && uv run python -m eval.learn.run     # 调真模型, 花钱 (几分钱)

结果写到 eval/learn/report.md (给人看) 和 eval/learn/baseline.json (下次对比用).
"""
