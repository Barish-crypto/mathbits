import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getFFmpegCommand } from "../utils/platform.js";
import type { LightingProfileId, NarrativePurpose } from "./types.js";
import {
  PROFILES,
  LIGHTING_PROFILE_IDS,
  STYLE_RULES,
  allowStyleTransition,
  explainStylePick,
  foldText,
  getStyleProfile,
  gradeFilter,
  pickStyleForBrief,
  shotGradeIntensity,
  styleConsistencyScore,
} from "./styleProfiles.js";

const ALL_IDS: LightingProfileId[] = [
  "natural_daylight",
  "golden_hour",
  "blue_hour",
  "studio",
  "soft_cinematic",
  "high_contrast",
  "low_key",
  "dramatic_backlight",
  "rim_light",
  "atmospheric",
  "product",
  "documentary",
];

function ffmpegAvailable(): boolean {
  try {
    execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("style profiles", () => {
  it("defines all 12 profiles within contract ranges", () => {
    assert.deepEqual([...LIGHTING_PROFILE_IDS].sort(), [...ALL_IDS].sort());
    for (const id of ALL_IDS) {
      const p = PROFILES[id];
      assert.equal(p.id, id);
      assert.ok(p.label.length > 0);
      assert.ok(p.exposure >= -0.2 && p.exposure <= 0.2, `${id} exposure`);
      assert.ok(p.contrast >= 0.7 && p.contrast <= 1.5, `${id} contrast`);
      assert.ok(p.saturation >= 0 && p.saturation <= 2, `${id} saturation`);
      assert.ok(p.colorTemperatureK >= 2500 && p.colorTemperatureK <= 10000, `${id} temp`);
      for (const k of ["highlights", "shadows"] as const) assert.ok(p[k] >= -1 && p[k] <= 1, `${id} ${k}`);
      for (const k of ["vignette", "grain"] as const) assert.ok(p[k] >= 0 && p[k] <= 1, `${id} ${k}`);
      assert.ok(p.palette.length >= 2);
      // restrained: keeps burned-in white captions readable
      assert.ok(Math.abs(p.exposure) <= 0.08 && p.contrast <= 1.25 && p.saturation <= 1.15 && p.vignette <= 0.5);
    }
  });

  it("getStyleProfile returns independent copies", () => {
    const a = getStyleProfile("golden_hour");
    a.palette.push("mutated");
    a.exposure = 0.2;
    assert.equal(PROFILES.golden_hour.exposure, 0.02);
    assert.ok(!PROFILES.golden_hour.palette.includes("mutated"));
    assert.throws(() => getStyleProfile("nope" as LightingProfileId));
  });
});

describe("gradeFilter", () => {
  it("intensity 0 yields empty string; default is full intensity", () => {
    for (const id of ALL_IDS) {
      assert.equal(gradeFilter(PROFILES[id], { intensity: 0 }), "");
      assert.equal(gradeFilter(PROFILES[id]), gradeFilter(PROFILES[id], { intensity: 1 }));
      assert.ok(gradeFilter(PROFILES[id]).length > 0);
    }
    assert.equal(gradeFilter(PROFILES.low_key, { intensity: -3 }), "");
  });

  it("builds the expected stages and skips neutral ones", () => {
    const low = gradeFilter(PROFILES.low_key);
    assert.match(low, /^eq=brightness=-0\.06:contrast=1\.15:saturation=0\.85,/);
    assert.match(low, /curves=master='0\/0 0\.25\/0\.232 0\.75\/0\.744 1\/0\.997'/);
    assert.match(low, /colortemperature=temperature=7200:mix=0\.5,format=yuv420p,vignette=angle=0\.471:dither=0,/);
    assert.match(low, /noise=alls=2:allf=t$/);
    assert.ok(!/geq/.test(low));

    const studio = gradeFilter(PROFILES.studio);
    assert.ok(!studio.includes("colortemperature"), "6500K is neutral");
    assert.ok(!studio.includes("noise"), "grain 0 skipped");

    const product = gradeFilter(PROFILES.product);
    assert.ok(!product.includes("colortemperature") && !product.includes("noise"));
    assert.ok(!gradeFilter({ ...PROFILES.studio, highlights: 0, vignette: 0.3 }).includes("format="), "no RGB stage → no format hop");
  });

  it("intensity scales toward neutral", () => {
    const half = gradeFilter(PROFILES.low_key, { intensity: 0.5 });
    assert.match(half, /eq=brightness=-0\.03:contrast=1\.075:saturation=0\.925/);
    assert.match(half, /colortemperature=temperature=6850/);
    const tiny = gradeFilter(PROFILES.golden_hour, { intensity: 0.05 });
    assert.ok(!tiny.includes("colortemperature"), "near-6500 skipped");
    assert.ok(!tiny.includes("noise"));
  });

  const hasFfmpeg = ffmpegAvailable();
  it("every profile's grade is accepted by FFmpeg (yuv420p output)", { skip: !hasFfmpeg && "ffmpeg missing" }, () => {
    for (const id of ALL_IDS) {
      for (const intensity of [1, 0.85]) {
        const grade = gradeFilter(PROFILES[id], { intensity });
        try {
          execFileSync(
            getFFmpegCommand(),
            ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x568:d=0.2", "-vf", `${grade},format=yuv420p`, "-f", "null", "-"],
            { stdio: ["ignore", "pipe", "pipe"] },
          );
        } catch (err) {
          const stderr = (err as { stderr?: Buffer }).stderr?.toString() ?? String(err);
          assert.fail(`${id}@${intensity} rejected: ${grade}\n${stderr}`);
        }
      }
    }
    const brand = gradeFilter(pickStyleForBrief({ topic: "", brandId: "xam-nhung-co-tam" }));
    execFileSync(getFFmpegCommand(), ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x568:d=0.2", "-vf", `${brand},format=yuv420p`, "-f", "null", "-"]);
  });

  describe("grade cost benchmark (STYLE_GRADE_BENCH=1)", { skip: (!hasFfmpeg || process.env.STYLE_GRADE_BENCH !== "1") && "set STYLE_GRADE_BENCH=1" }, () => {
    let dir = "";
    before(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), "grade-bench-"));
    });
    after(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    });

    it("renders 3s 1080x1920 30fps with and without the heaviest grade", () => {
      const render = (vf: string, name: string): number => {
        const t0 = performance.now();
        execFileSync(getFFmpegCommand(), [
          "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:r=30:d=3",
          "-vf", vf, "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", path.join(dir, name),
        ]);
        return performance.now() - t0;
      };
      const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
      const runs = 3;
      const base = median(Array.from({ length: runs }, (_, k) => render("format=yuv420p", `base${k}.mp4`)));
      const results: Record<string, number> = {};
      for (const id of ["low_key", "atmospheric", "studio"] as LightingProfileId[]) {
        const vf = `${gradeFilter(PROFILES[id])},format=yuv420p`;
        results[id] = median(Array.from({ length: runs }, (_, k) => render(vf, `${id}${k}.mp4`)));
      }
      console.log(`[grade-bench] ungraded=${base.toFixed(0)}ms ${Object.entries(results).map(([k, v]) => `${k}=${v.toFixed(0)}ms`).join(" ")}`);
      assert.ok(base > 0);
    });
  });
});

describe("pickStyleForBrief", () => {
  const pick = (topic: string, extra: { styleHint?: string; brandId?: string; nicheId?: string } = {}) =>
    pickStyleForBrief({ topic, ...extra }).id;

  it("folds Vietnamese diacritics", () => {
    assert.equal(foldText("Chia Lương, cafe mang đi!"), " chia luong cafe mang di ");
  });

  it("money / spending / cafe → natural_daylight or documentary (with and without diacritics)", () => {
    for (const t of ["Chia lương kiểu không hoàn hảo", "Chia luong kieu khong hoan hao", "Tại sao cafe mang đi 'rẻ' lại đắt hơn", "cafe mang di", "How to budget your salary", "Coffee spending habits"]) {
      assert.ok(["natural_daylight", "documentary"].includes(pick(t)), t);
    }
    assert.equal(pick("cafe mang đi"), "natural_daylight");
    assert.equal(pick("Chia lương"), "documentary");
    assert.equal(pick("Chia luong"), "documentary");
  });

  it("sleep / night → blue_hour", () => {
    for (const t of ["mất ngủ", "mat ngu", "Tại sao scroll đêm làm bạn đói", "thức khuya", "Better sleep tonight", "evening routine"]) {
      assert.equal(pick(t), "blue_hour", t);
    }
  });

  it("ambiguous folded words do not misfire", () => {
    assert.equal(pick("đem theo sạc"), "natural_daylight", "đem ≠ đêm");
    assert.equal(pick("lúc nào cũng vậy"), "natural_daylight", "nào ≠ não");
    assert.equal(pick("tiện lợi"), "natural_daylight", "tiện ≠ tiền");
    assert.equal(pick("nói với bản thân"), "natural_daylight", "bản thân ≠ bạn thân");
    assert.equal(pick("đi cafe với bạn thân"), "golden_hour");
  });

  it("emotion / brain → soft_cinematic", () => {
    for (const t of ["Não bạn thích drama hơn giải pháp", "Overthinking and anxiety", "cảm xúc nhẹ", "cam xuc", "lo âu"]) {
      assert.equal(pick(t), "soft_cinematic", t);
    }
  });

  it("work → studio, deadline pressure → high_contrast", () => {
    assert.equal(pick("Cách trả lời phỏng vấn"), "studio");
    assert.equal(pick("Họp 15 phút: câu hỏi duy nhất"), "studio");
    assert.equal(pick("job interview tips"), "studio");
    assert.equal(pick("Inbox zero kiểu lười nhưng vẫn kịp deadline"), "high_contrast");
    assert.equal(pick("ap luc deadline"), "high_contrast");
  });

  it("relationships → golden_hour; product → product; mystery → low_key", () => {
    assert.equal(pick("Tin nhắn 'oke' đang phá mối quan hệ"), "golden_hour");
    assert.equal(pick("bạn bè và gia đình"), "golden_hour");
    assert.equal(pick("friends and family"), "golden_hour");
    assert.equal(pick("Review app quản lý tiền"), "product");
    assert.equal(pick("best productivity tools"), "product");
    assert.equal(pick("A dramatic mystery"), "low_key");
    assert.equal(pick("bí ẩn chưa có lời giải"), "low_key");
  });

  it("explicit profile id in styleHint wins; nicheId used when topic has no keyword", () => {
    assert.equal(pick("mất ngủ", { styleHint: "golden_hour please" }), "golden_hour");
    assert.equal(pick("mất ngủ", { styleHint: "low key" }), "low_key");
    assert.equal(pick("một câu nói khi overthink", { nicheId: "graphs-ml" }), "soft_cinematic");
    assert.equal(pick("câu trả lời khi phỏng vấn fresher", { nicheId: "data-structures" }), "studio");
    assert.equal(pick("tin nhắn với crush", { nicheId: "searching" }), "golden_hour");
    assert.equal(pick("chia lương cuối tháng", { nicheId: "complexity" }), "documentary");
  });

  it("brand MathBits (xam-nhung-co-tam) defaults to educational daylight", () => {
    const r = explainStylePick({ topic: "topic không khớp rule", brandId: "xam-nhung-co-tam" });
    assert.equal(r.profile.id, "natural_daylight");
    assert.equal(r.source, "brand_default");
    assert.ok(r.profile.colorTemperatureK < PROFILES.natural_daylight.colorTemperatureK);
    assert.ok(r.profile.exposure > PROFILES.natural_daylight.exposure);
    const withHint = explainStylePick({
      topic: "Binary Search cơ bản",
      brandId: "xam-nhung-co-tam",
      nicheId: "sorting",
      styleHint: "faceless vertical clean educational typography, teal accent diagrams, algorithm board B-roll, no faces",
    });
    assert.equal(withHint.profile.id, "natural_daylight");
    assert.ok(withHint.profile.colorTemperatureK < 6000, "brand daylight bias still applies");
    assert.equal(pick("Chia lương", { brandId: "xam-nhung-co-tam" }), "documentary");
    assert.equal(pick("random words"), "natural_daylight");
  });

  it("is deterministic and the rule table only references known profiles", () => {
    const b = { topic: "mất ngủ vì lo âu", brandId: "xam-nhung-co-tam" };
    assert.deepEqual(pickStyleForBrief(b), pickStyleForBrief(b));
    for (const r of STYLE_RULES) assert.ok(ALL_IDS.includes(r.profile), r.id);
  });
});

describe("per-shot consistency", () => {
  it("shotGradeIntensity: hook/payoff full, others 0.85–0.9", () => {
    assert.equal(shotGradeIntensity("hook"), 1);
    assert.equal(shotGradeIntensity("payoff"), 1);
    const others: NarrativePurpose[] = ["context", "problem", "explanation", "example", "evidence", "emphasis", "transition", "cta"];
    for (const p of others) {
      const v = shotGradeIntensity(p);
      assert.ok(v >= 0.85 && v <= 0.9, p);
    }
  });

  it("allowStyleTransition only for deliberate turns", () => {
    assert.equal(allowStyleTransition("problem", "payoff"), true);
    assert.equal(allowStyleTransition("payoff", "problem"), false);
    assert.equal(allowStyleTransition("hook", "context"), false);
    assert.equal(allowStyleTransition("example", "example"), false);
  });

  it("styleConsistencyScore: 1 for identical, drops with variation, clamps at 0", () => {
    assert.equal(styleConsistencyScore([120, 120, 120], [40, 40, 40]), 1);
    assert.equal(styleConsistencyScore([], []), 1);
    assert.equal(styleConsistencyScore([100], [30]), 1);
    const mild = styleConsistencyScore([118, 122, 120, 121], [38, 41, 40, 39]);
    const wild = styleConsistencyScore([30, 200, 60, 180], [5, 80, 10, 70]);
    assert.ok(mild > 0.9, `mild ${mild}`);
    assert.ok(wild < 0.2, `wild ${wild}`);
    assert.ok(mild > wild);
    assert.equal(styleConsistencyScore([0, 255, 0, 255], [0, 100, 0, 100]), 0);
    assert.equal(styleConsistencyScore([0, 0], [0, 0]), 1);
    const s = styleConsistencyScore([100, 110, 90], [Number.NaN, 40, 42]);
    assert.ok(s > 0 && s <= 1);
  });
});
