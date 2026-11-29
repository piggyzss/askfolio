"""演示用的出题和批改: 不调模型, 结果固定. 只给开发环境里的 e2e 测试用户 (config.learn_demo_users).

为什么要它: e2e 跑在本地开发服务器上, 用的是真的平台模型. 每跑一次都出题批改, 既花钱, 结果又每次不同
(断言写不稳). 和手机号登录的 FakeSms 一样: 开发环境给一个固定的替身, 线上不会启用.

规则 (测试按它写断言):
  出题    每段原文取第一句 (跳过标题行) 做材料
          快速检查: "哪一句出自 <节名>?", 正确选项就是那一句, 另两个固定的错误选项 (选项照样打乱)
          用自己的话讲: 要点就是那一句        闪卡: 正面是节名, 背面是那一句
  批改    写了 20 个字以上算讲全了 (right); 少于 20 个字算漏了要点 (missing, 会追问一次)
  追问    固定一句 "What is the main point of this section?"
  决策    (自适应的一轮) 第一个还在练的目标: 最近两道都错了、还没讲过 → 讲一讲 (讲那一句);
          否则出一道快速检查 (同上).
          说明固定是 "Practicing “<节名>”." / "A short explanation first."
"""

from collections.abc import Sequence

from app.modules.learn.graph.ports import Decision, ExplainGrade, GoalView
from app.modules.learn.graph.state import Mode, Passage, Question
from app.modules.learn.graph.tutor import KIND, locate, shuffle_choices
from app.rag.sections import lead_sentence

WRONG_CHOICES = ["This sentence is not in the document.", "None of the above."]
FOLLOW_UP = "What is the main point of this section?"
ENOUGH = 20


class DemoTutor:
    async def write_batch(
        self, plan: Sequence[tuple[Passage, Mode]], learner: str = "", avoid: Sequence[str] = ()
    ) -> list[Question]:
        questions: list[Question] = []
        for i, (p, mode) in enumerate(plan):
            point = lead_sentence(p["text"]) or p["text"].strip()[:160]
            title = p["section_title"]
            kind = KIND[mode]
            choices: list[str] | None = None
            answer: int | str = point
            prompt = f"In your own words, what does “{title}” say?"
            if kind == "choice":
                choices, answer = shuffle_choices([point, *WRONG_CHOICES], 0, seed=f"q{i}")
                prompt = f"Which of these comes from “{title}”?"
            elif kind == "card":
                prompt = title
            questions.append(
                {
                    "id": f"q{i}",
                    "kind": kind,  # type: ignore[typeddict-item]
                    "section_id": p["section_id"],
                    "prompt": prompt,
                    "choices": choices,
                    "answer": answer,
                    "explanation": f"The section says: {point} [1]",
                    "sources": [locate(p, point)],
                    "takeaway": point,
                }
            )
        return questions

    async def grade_explanation(
        self, question: Question, passages: Sequence[Passage], answer: str
    ) -> ExplainGrade:
        if len(answer.strip()) >= ENOUGH:
            return ExplainGrade("right", "You covered the main point.", "")
        # 和真的批改一样, 漏了要点时顺带给出追问 (追问节点直接用, 不再调 write_follow_up)
        return ExplainGrade("missing", "You started on the right track.", "the main point", FOLLOW_UP)

    async def write_follow_up(
        self, question: Question, passages: Sequence[Passage], answer: str, missing: str
    ) -> str:
        return FOLLOW_UP

    async def decide(
        self,
        goals: Sequence[GoalView],
        remaining: int,
        question_id: str,
        notes: Sequence[str] = (),
    ) -> Decision:
        view = next(v for v in goals if v.status == "practicing")
        p = view.passage
        last = [r for _, r in view.attempts][-2:]
        if not view.taught and len(last) == 2 and not any(r["right"] for r in last):
            point = lead_sentence(p["text"]) or p["text"].strip()[:160]
            return Decision(
                action="teach",
                section_id=p["section_id"],
                note="A short explanation first.",
                lesson={
                    "section_id": p["section_id"],
                    "text": f"The key point: {point} [1]",
                    "sources": [locate(p, point)],
                },
            )
        [question] = await self.write_batch([(p, "quick")])
        return Decision(
            action="ask",
            section_id=p["section_id"],
            note=f"Practicing “{p['section_title']}”.",
            question={**question, "id": question_id},
        )
