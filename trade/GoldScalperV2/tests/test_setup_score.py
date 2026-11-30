import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from learn_setup import entry_allowed, fit_model, score_features


def _row(alignment, net):
    # 10 readings known before the close, then the closed result.
    return [alignment] * 5 + [15.0, 20.0, 13.0, 1.0, 1.2, net]


def test_a_short_history_does_not_block():
    model = fit_model([_row(1, 1.0)] * 10)
    assert model["ready"] is False
    assert entry_allowed(_row(-1, 0.0)[:10], model) is True
    assert score_features(_row(-1, 0.0)[:10], model) is None


def test_score_uses_the_entry_readings_and_can_refuse_the_losing_pattern():
    examples = [_row(1, 1.0)] * 40 + [_row(-1, -1.0)] * 40
    model = fit_model(examples)
    assert model["ready"] is True
    assert model["count"] == 80
    win = score_features(_row(1, 999.0)[:10], model)
    loss = score_features(_row(-1, -999.0)[:10], model)
    assert win >= model["threshold"]
    assert loss < model["threshold"]
    assert entry_allowed(_row(1, 0.0)[:10], model) is True
    assert entry_allowed(_row(-1, 0.0)[:10], model) is False


def test_one_sided_results_stay_off():
    model = fit_model([_row(1, -1.0)] * 80)
    assert model["ready"] is False


if __name__ == "__main__":
    test_a_short_history_does_not_block()
    test_score_uses_the_entry_readings_and_can_refuse_the_losing_pattern()
    test_one_sided_results_stay_off()
    print("ok")
