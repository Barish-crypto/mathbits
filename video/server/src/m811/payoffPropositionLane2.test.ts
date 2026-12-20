/**
 * Làn 2 tự cải tiến: payoff không được mang tiền tố nhãn planning
 * ("Payoff: ...") — chữ meta pipeline lọt lên màn hình. Probe 19/12/2026
 * cho thấy "Payoff: cơ thể chứa 7×10²⁷ nguyên tử." qua cổng mệnh đề.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { payoffPropositionIssues } from "./designPlan.js";

const CLAIM = "N ≈ (m / M) · N_A; ≈ 7×10²⁷ atom (người ≈70 kg, chủ yếu H₂O).";

describe("payoff proposition: planning label prefixes", () => {
  it("blocks Payoff:/Hook:/Stat:/KEY: prefixes", () => {
    for (const bad of [
      "Payoff: cơ thể chứa khoảng 7×10²⁷ nguyên tử.",
      "Hook: cơ thể chứa khoảng 7×10²⁷ nguyên tử.",
      "Stat: cơ thể chứa khoảng 7×10²⁷ nguyên tử.",
      "KEY: cơ thể chứa khoảng 7×10²⁷ nguyên tử.",
    ]) {
      assert.ok(
        payoffPropositionIssues(bad, CLAIM).some((i) =>
          /tiền tố nhãn planning|placeholder\/KEY/.test(i)
        ),
        bad
      );
    }
  });

  it("plain proposition still passes", () => {
    assert.deepEqual(
      payoffPropositionIssues("Cơ thể chứa khoảng 7×10²⁷ nguyên tử.", CLAIM),
      []
    );
  });
});
