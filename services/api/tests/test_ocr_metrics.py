"""拍照识别评测的指标 (eval/ocr/metrics.py)."""

import pytest
from eval.ocr.metrics import cer, edit_distance, fabrication, normalize, wer


def test_normalize_ignores_layout_and_markdown():
    tidy = normalize("# 光合作用\n\n- **光反应**：把光能 变成化学能。")
    assert tidy == normalize("光合作用 光反应:把光能变成化学能.") == "光合作用光反应把光能变成化学能"


def test_edit_distance():
    assert edit_distance("kitten", "sitting") == 3
    assert edit_distance("", "abc") == 3
    assert edit_distance("光反应", "光反映") == 1


def test_cer_is_zero_for_identical_text_and_counts_chinese_by_character():
    assert cer("光反应在类囊体里进行。", "光反应在类囊体里进行。") == 0
    assert cer("光反映在类囊体里进行。", "光反应在类囊体里进行。") == pytest.approx(1 / 10)


def test_wer_only_counts_english_words():
    assert wer("Light reactions make ATP", "Light reactions make ATP") == 0
    assert wer("Light reaction make ATP", "Light reactions make ATP") == pytest.approx(1 / 4)
    assert wer("只有中文", "只有中文") is None


def test_fabrication_counts_characters_that_are_not_in_the_truth():
    # 漏字不算编造, 多出来的字才算
    assert fabrication("光反应", "光反应在类囊体里进行") == 0
    assert fabrication("光反应和暗反应", "光反应") == pytest.approx(4 / 7)
    assert fabrication("", "光反应") == 0
