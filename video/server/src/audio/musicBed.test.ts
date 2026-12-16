import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDuckedVoiceMusicFilter,
  buildProceduralCalmBedFilter,
  buildVisualSyncEvents,
  splitNarrationPhrases,
} from "./musicBed.js";

test("procedural calm bed: chord pad covers full duration, no external source", () => {
  const filter = buildProceduralCalmBedFilter(20);
  assert.match(filter, /sine=frequency=110/);
  assert.match(filter, /lowpass=f=1400/);
  assert.match(filter, /atrim=0:20\.000/);
  assert.doesNotMatch(filter, /https?:/);
});

test("ducking uses voice as sidechain, not fixed music volume", () => {
  const filter = buildDuckedVoiceMusicFilter({
    musicInputIndex: 1,
    voiceInputIndex: 2,
    durationSec: 20,
    loudnormFilter: "loudnorm=I=-14:TP=-2.0",
  });
  assert.match(filter, /\[2:a\].*asplit=2\[vo\]\[sc\]/);
  assert.match(filter, /\[bgm0\]\[sc\]sidechaincompress=threshold=0\.05:ratio=3/);
  assert.match(filter, /loudnorm=I=-14:TP=-2\.0\[aout\]/);
});

test("visual sync events: phrase timestamps inside measured segment bounds", () => {
  const events = buildVisualSyncEvents([
    {
      segmentId: "hook-02",
      sceneId: "hook-02",
      displayText: "Quý 2/2026, theo COFER của IMF, đô la Mỹ còn 56,70% dự trữ toàn cầu.",
      startSec: 2.999,
      endSec: 11.274,
    },
    {
      segmentId: "hook-03",
      displayText: "Euro đứng thứ hai với 20,60%.",
      startSec: 11.574,
      endSec: 15.166,
    },
  ]);
  assert.equal(events[0]!.startSec, 2.999);
  assert.equal(events[0]!.timingSource, "estimated_phrase");
  assert.equal(events.at(-2)!.endSec, 11.274);
  assert.equal(events.at(-1)!.timingSource, "measured_segment");
  for (let i = 1; i < events.length; i++) {
    assert.ok(events[i]!.startSec >= events[i - 1]!.startSec);
  }
});

test("phrase split keeps noun phrases intact", () => {
  assert.deepEqual(splitNarrationPhrases("Đồng tiền ai cũng tin nhất, đang lặng lẽ mất chỗ."), [
    "Đồng tiền ai cũng tin nhất,",
    "đang lặng lẽ mất chỗ.",
  ]);
});
