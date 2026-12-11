import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALGORITHM_TOPIC_SUGGESTIONS,
  CREATE_SUBJECT_GROUPS,
  buildGradeStyleHint,
  clampGradeLevel,
  findSubjectForTopic,
  findSubjectTopic,
  gradeLabel,
  groupTopicsByGradeBand,
  subjectGroupsForGrade,
  topicFitsGrade,
} from "./createSubjectCatalog";

describe("createSubjectCatalog", () => {
  it("covers every subject group with at least one topic", () => {
    assert.ok(CREATE_SUBJECT_GROUPS.length >= 7);
    for (const g of CREATE_SUBJECT_GROUPS) {
      assert.ok(g.topics.length > 0);
      for (const t of g.topics) {
        assert.ok(t.gradeMin >= 6);
        assert.ok(t.gradeMax <= 12);
        assert.ok(t.gradeMin <= t.gradeMax);
      }
    }
  });

  it("lists Merge Sort, quadratic, DNA, H2O, orbit, neural for Create", () => {
    const flat = ALGORITHM_TOPIC_SUGGESTIONS.join(" | ");
    assert.match(flat, /Merge Sort/i);
    assert.match(flat, /Hàm bậc hai/i);
    assert.match(flat, /Đạo hàm/i);
    assert.match(flat, /DNA/i);
    assert.match(flat, /H₂O|nước/i);
    assert.match(flat, /Quỹ đạo/i);
    assert.match(flat, /nơ-ron|neural/i);
    assert.match(flat, /tế bào/i);
    assert.match(flat, /Mặt Trời/i);
  });

  it("maps topics back to subject groups", () => {
    assert.equal(findSubjectForTopic("Merge Sort chia để trị")?.id, "algorithms");
    assert.equal(findSubjectForTopic("Hàm bậc hai y = x² − 2x − 3")?.id, "mathematics");
    assert.equal(findSubjectForTopic("Nhân bản DNA")?.id, "biology");
    assert.equal(findSubjectForTopic("nope"), undefined);
  });

  it("filters topics by grade 6–12", () => {
    const g6 = subjectGroupsForGrade(6);
    const g6Topics = g6.flatMap((g) => g.topics.map((t) => t.topic));
    assert.equal(g6Topics.some((t) => /tế bào/i.test(t)), true);
    assert.equal(g6Topics.some((t) => /Mặt Trời/i.test(t)), true);
    assert.equal(g6Topics.some((t) => /phân số|số tự nhiên|phần trăm/i.test(t)), true);
    assert.equal(g6Topics.some((t) => /Merge Sort/i.test(t)), false);
    assert.equal(g6Topics.some((t) => /đạo hàm/i.test(t)), false);

    const math = CREATE_SUBJECT_GROUPS.find((g) => g.id === "mathematics")!;
    assert.ok(math.topics.length >= 35);
    for (const grade of [6, 7, 8, 9, 10, 11, 12] as const) {
      assert.equal(math.topics.some((t) => topicFitsGrade(t, grade)), true);
    }

    const g12 = subjectGroupsForGrade(12);
    const g12Topics = g12.flatMap((g) => g.topics.map((t) => t.topic));
    assert.equal(g12Topics.some((t) => /Merge Sort/i.test(t)), true);
    assert.equal(g12Topics.some((t) => /đạo hàm/i.test(t)), true);
    assert.equal(g12Topics.some((t) => /tích phân|số phức/i.test(t)), true);
    assert.equal(g12Topics.some((t) => /tế bào/i.test(t)), false);

    assert.equal(topicFitsGrade(findSubjectTopic("Nhân bản DNA")!, 10), true);
    assert.equal(topicFitsGrade(findSubjectTopic("Nhân bản DNA")!, 6), false);
  });

  it("clamps grade and builds styleHint", () => {
    assert.equal(clampGradeLevel(5), 6);
    assert.equal(clampGradeLevel(99), 12);
    assert.equal(clampGradeLevel("9"), 9);
    assert.equal(gradeLabel(9, "vi"), "Lớp 9");
    assert.match(buildGradeStyleHint(9, "vi"), /lớp 9/i);
    assert.match(buildGradeStyleHint(9, "en"), /grade 9/i);
  });

  it("groups math curriculum topics by grade band", () => {
    const math = CREATE_SUBJECT_GROUPS.find((g) => g.id === "mathematics")!;
    const bands = groupTopicsByGradeBand(math.topics, "vi");
    assert.ok(bands.length > 3);
    assert.equal(bands.some((b) => /Lớp 6/.test(b.label)), true);
    assert.equal(bands.flatMap((b) => b.topics).length, math.topics.length);
  });
});
