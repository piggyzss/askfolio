"""按样卷出题 (docs/ideas/learn/exam-from-sample.md): 读样卷的格式 → 用自己的资料出一整套 → 计时作答 → 判分.

prompts.py   三段提示词: 读样卷的格式、出一部分题、批改简答题
writer.py    调模型的那一层 (ExamWriter): 真的 (LLMExamWriter) 和演示用的 (DemoExamWriter)
grading.py   客观题判分 (纯函数): 选择、判断、填空
repository.py  exams 集合
service.py   把上面几样串起来, 路由在 learn/router.py
"""
