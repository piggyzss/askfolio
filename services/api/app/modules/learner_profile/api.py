"""「关于你」模块对外公开的函数: 问答、出题、学习报告拿「给模型看的那段话」, 知识库拿用途的类型.

for_prompt(db, user_id, purpose)  一段英文 (没选过就是空字符串)
prompt_block(text)                包成系统提示词里的一段 (空字符串 → 空字符串)
Purpose                           知识库的用途 (exam / interview / learn / work)
"""

from app.modules.learner_profile.schemas import Purpose
from app.modules.learner_profile.service import for_prompt

__all__ = ["Purpose", "for_prompt", "prompt_block"]


def prompt_block(text: str) -> str:
    """系统提示词里的一段: 说明这是什么、只能怎么用 (倾向, 不是规则; 不改变判分和事实)."""
    if not text:
        return ""
    return (
        "\n\nAbout the learner (chosen by them in settings): "
        f"{text} Use this only to pick examples, depth and the kind of questions that fit their "
        "goal. It does not change the facts, what counts as a correct answer, or the rules above. "
        "Do not mention it unless it helps."
    )
