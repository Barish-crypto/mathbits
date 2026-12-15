import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildFormatBOverlayCues,
  buildOverlayFilter,
  layoutOverlayCue,
  normalizeOverlayCues,
  scaleOverlayCuesToDuration,
  validateOverlayCues,
  wrapOverlayText,
} from "./textOverlay.js";

const W = 1080;
const H = 1920;

describe("text overlay timeline", () => {
  it("accepts labeled-number milestone up to 6 words, rejects longer", () => {
    const ok = [{ role: "milestone" as const, text: "Đô la 56,70% · 2026Q2", fromSec: 3.5, toSec: 5.5 }];
    assert.deepEqual(validateOverlayCues(ok, { width: W, height: H, durationSec: 32 }), []);
    const bad = [{ role: "milestone" as const, text: "Đô la chiếm tới 56,70 phần trăm dự trữ", fromSec: 3.5, toSec: 5.5 }];
    assert.ok(validateOverlayCues(bad, { width: W, height: H, durationSec: 32 }).some((i) => i.includes("vượt 6 từ")));
  });

  it("builds the Format B cue timeline from the experiment spec", () => {
    const cues = buildFormatBOverlayCues({
      hook: "1.000.000 số. Chỉ 20 lần đoán.",
      label: "Mỗi lần đoán, loại một nửa",
      payoff: "Tìm thấy. 20 lần là tối đa.",
      commentPrompt: "2.000.000 số thì mấy lần?",
      durationSec: 24,
    });
    assert.deepEqual(
      cues.map((c) => [c.role, c.fromSec, c.toSec]),
      [
        ["hook", 0, 2],
        ["label", 6, 9],
        ["payoff", 17, 21],
        ["comment", 21, 24],
      ]
    );
    assert.deepEqual(validateOverlayCues(cues, { width: W, height: H, durationSec: 24 }), []);
  });

  it("keeps hook text inside the safe zone at 1080x1920", () => {
    const box = layoutOverlayCue(
      { fromSec: 0, toSec: 2, text: "Thuật toán tìm kiếm nhị phân", role: "hook" },
      W,
      H
    );
    assert.equal(box.x, 72);
    assert.equal(box.width, 828);
    assert.equal(box.y, 300);
    assert.ok(box.fontSize >= 64);
    assert.equal(box.overflow, false);
  });
});

describe("text overlay wrap and QA", () => {
  it("wraps Vietnamese hook text to at most two lines", () => {
    const { lines, overflow } = wrapOverlayText(
      "1.000.000 số. Chỉ 20 lần đoán.",
      23,
      2
    );
    assert.equal(overflow, false);
    assert.ok(lines.length <= 2);
    assert.equal(lines.join(" "), "1.000.000 số. Chỉ 20 lần đoán.");
  });

  it("auto-fits canonical-length hooks by shrinking font instead of failing QA", () => {
    // 8-word Vietnamese hook: overflows 2 lines at 72px, fits at auto-fit size.
    const cue = {
      fromSec: 0,
      toSec: 2,
      text: "Thuật toán loại bỏ một nửa khoảng tìm kiếm mỗi lần đoán",
      role: "hook" as const,
    };
    const box = layoutOverlayCue(cue, W, H);
    assert.equal(box.overflow, false);
    assert.ok(box.fontSize < 72 && box.fontSize >= 44, `auto-fit font ${box.fontSize}`);
    assert.deepEqual(validateOverlayCues([cue], { width: W, height: H, durationSec: 24 }), []);
  });

  it("flags overflow instead of truncating silently", () => {
    const issues = validateOverlayCues(
      [
        {
          fromSec: 0,
          toSec: 2,
          text: "Đây là một câu hook dài quá mức cho phép hiển thị trên màn hình điện thoại dọc kể cả khi đã thu nhỏ phông chữ xuống mức tối thiểu còn đọc được",
          role: "hook",
        },
      ],
      { width: W, height: H, durationSec: 24 }
    );
    assert.ok(issues.some((i) => i.includes("overflows")));
  });

  it("flags bad timeline, overlap and cues past the video end", () => {
    const issues = validateOverlayCues(
      [
        { fromSec: 0, toSec: 5, text: "Hook", role: "hook" },
        { fromSec: 4, toSec: 30, text: "Payoff", role: "payoff" },
        { fromSec: 10, toSec: 9, text: "Ngược", role: "label" },
      ],
      { width: W, height: H, durationSec: 24 }
    );
    assert.ok(issues.some((i) => i.includes("overlap")));
    assert.ok(issues.some((i) => i.includes("exceeds video duration")));
    assert.ok(issues.some((i) => i.includes("toSec must be after fromSec")));
  });

  it("scales plan cues onto the xfade-shortened effective timeline", () => {
    // Regression: 28s Format C plan, 4 scenes -> xfade rút còn 26.95s;
    // comment cue kết thúc ở 28s từng làm render fail TEXT_OVERLAY_QA_FAILED.
    const cues = buildFormatBOverlayCues({
      hook: "Hook", label: "Nhãn", payoff: "Payoff",
      commentPrompt: "Comment?", durationSec: 28,
    });
    const scaled = scaleOverlayCuesToDuration(cues, 28, 26.95);
    assert.ok(scaled.every((c) => c.toSec <= 26.95), JSON.stringify(scaled));
    assert.equal(scaled[scaled.length - 1]!.toSec, 26.95);
    assert.deepEqual(
      validateOverlayCues(scaled, { width: W, height: H, durationSec: 26.95 }),
      []
    );
    // Không rút ngắn thì giữ nguyên cue.
    assert.equal(scaleOverlayCuesToDuration(cues, 28, 28), cues);
  });

  it("normalizes API input and rejects unknown roles", () => {
    assert.deepEqual(
      normalizeOverlayCues([{ fromSec: 0, toSec: 2, text: " Hook ", role: "hook" }]),
      [{ fromSec: 0, toSec: 2, text: "Hook", role: "hook" }]
    );
    assert.deepEqual(normalizeOverlayCues(undefined), []);
    assert.throws(
      () => normalizeOverlayCues([{ fromSec: 0, toSec: 2, text: "x", role: "banner" }]),
      /M89_INVALID_TEXT_OVERLAY/
    );
  });
});

describe("text overlay filter build", () => {
  it("builds drawbox+drawtext with textfiles and enable windows", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "overlay-test-"));
    try {
      const filter = buildOverlayFilter({
        cues: buildFormatBOverlayCues({
          hook: "1.000.000 số. Chỉ 20 lần đoán.",
          payoff: "Tìm thấy. 20 lần là tối đa.",
          commentPrompt: "2.000.000 số thì mấy lần?",
          durationSec: 24,
        }),
        width: W,
        height: H,
        durationSec: 24,
        textfileDir: dir,
        fontPath: "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
      });
      assert.ok(filter.includes("drawbox="));
      assert.ok(filter.includes("drawtext=fontfile="));
      assert.ok(filter.includes("enable='between(t,0.00,2.00)'"));
      assert.ok(filter.includes("enable='between(t,21.00,24.00)'"));
      const written = fs.readdirSync(dir).filter((f) => f.startsWith("overlay_"));
      assert.ok(written.length >= 3);
      const allText = written
        .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
        .join(" ");
      assert.ok(allText.includes("đoán"));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails loudly when no font is available", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "overlay-test-"));
    try {
      assert.throws(
        () =>
          buildOverlayFilter({
            cues: [{ fromSec: 0, toSec: 2, text: "Hook", role: "hook" }],
            width: W,
            height: H,
            durationSec: 24,
            textfileDir: dir,
            fontPath: null,
          }),
        /TEXT_OVERLAY_FONT_MISSING/
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
