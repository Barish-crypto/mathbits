import assert from "node:assert/strict";
import test from "node:test";
import { prepareTtsText } from "./pronunciation.js";

// Regression (Paul QA verdict 11aa392f): the COFER hook sample said
// Q1/2025, but 56,70% / 20,60% are COFER 2026Q2 figures. The spoken
// quarter label must stay 2026Q2 in every written form.
test("COFER quarter label: 2026Q2 figures are spoken as quý hai 2026, never Q1/2025", () => {
  for (const written of ["Quý 2/2026", "Q2/2026", "2026Q2"]) {
    const spoken = prepareTtsText(
      `${written}, theo COFER của IMF, đô la Mỹ còn 56,70% dự trữ ngoại hối toàn cầu.`,
      "vi"
    );
    assert.match(spoken, /quý hai năm hai nghìn/);
    assert.match(spoken, /hai mươi sáu/);
    assert.doesNotMatch(spoken, /quý một|hai mươi lăm/);
    assert.match(spoken, /năm mươi sáu phẩy bảy mươi phần trăm/);
  }
});
