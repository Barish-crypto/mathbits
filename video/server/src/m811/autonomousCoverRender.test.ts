/**
 * Nối dây autonomousCreator -> generateTikTokCoverImage: options
 * coverRender + rendererDir phải cho cover hero pictogram thật
 * (Vacuum bespoke, băng nổi generic), không text-only.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { buildCoverRenderOptions } from "./autonomousCreator.js";
import { generateTikTokCoverImage } from "./visualFrameQa.js";
import { toCoverHeroPictograms } from "./postPackage.js";

function brightRatio(png: string): number {
  const py = [
    "from PIL import Image",
    `im = Image.open(${JSON.stringify(png)}).convert('RGB')`,
    "assert im.size == (1080, 1920), im.size",
    "px = list(im.getdata())",
    "print(sum(1 for r,g,b in px if r+g+b > 520) / len(px))",
  ].join("\n");
  return Number(
    execFileSync("python3", ["-c", py], { encoding: "utf8", timeout: 60_000 }).trim()
  );
}

const vacuumPlan = {
  hook: { text: "Búa hay lông vũ rơi trước?" },
  payoff: { text: "Trong chân không, lông vũ và búa chạm đất cùng lúc." },
  loopOrCommentPrompt: "Bạn đoán vật nào chạm đất trước?",
  cover: {
    title: "Rơi trong chân không",
    subtitle: null,
    hero: {
      pictograms: [
        { element: "lông vũ", icon: "feather", label: "lông vũ" },
        { element: "búa", icon: "hammer", label: "búa" },
      ],
      textOnly: false,
      hookText: "Búa hay lông vũ rơi trước?",
    },
  },
  captionPost: { text: "Búa hay lông vũ rơi trước?", hashtags: ["#MathBits"] },
  scenes: [],
};

const icePlan = {
  hook: { text: "Đá lạnh hơn nước, sao lại nổi?" },
  payoff: { text: "Băng nhẹ hơn nước lỏng nên nổi trên mặt hồ." },
  loopOrCommentPrompt: "Bạn từng thấy băng chìm chưa?",
  cover: {
    title: "Vì sao băng nổi?",
    subtitle: null,
    hero: {
      pictograms: [
        { element: "băng", icon: "ice", label: "băng" },
        { element: "cá", icon: "fish", label: "cá" },
      ],
      textOnly: false,
      hookText: "Đá lạnh hơn nước, sao lại nổi?",
    },
  },
  captionPost: { text: "Đá lạnh hơn nước, sao lại nổi?", hashtags: ["#MathBits"] },
  scenes: [],
};

describe("autonomousCoverRender", () => {
  it("cả hai call site cover đều truyền options coverRender", () => {
    const source = fs.readFileSync(
      new URL("./autonomousCreator.ts", import.meta.url),
      "utf8"
    );
    const calls = source.match(/generateTikTokCoverImage\(/g) ?? [];
    const wired =
      source.match(
        /buildCoverRenderOptions\(designPlan, selection\.selectedTopic, selection\.domain\)/g
      ) ?? [];
    assert.equal(calls.length, 2);
    assert.equal(wired.length, 2);
  });

  it("options có coverRender validate sạch + rendererDir m89 thật", () => {
    for (const [plan, topic, domain] of [
      [vacuumPlan, "Vacuum Fall Feather vs Hammer Quiz", "physics"],
      [icePlan, "Vì sao băng nổi", "chemistry"],
    ] as const) {
      const opts = buildCoverRenderOptions(plan, topic, domain);
      assert.ok(opts.coverRender, `coverRender rỗng cho ${topic}`);
      assert.ok(fs.existsSync(path.join(opts.rendererDir, "scene_graph_renderer.py")));
      assert.ok(fs.existsSync(path.join(opts.rendererDir, "pictogram_library.py")));
      assert.match(
        (opts.coverRender as { accentColor: string }).accentColor,
        /^#[0-9A-F]{6}$/i
      );
      const icons = (
        opts.coverRender as { hero: { pictograms: Array<{ icon: string }> } }
      ).hero.pictograms.map((p) => p.icon);
      assert.ok(icons.length >= 2, `hero thiếu pictogram: ${icons}`);
    }
  });

  it("cover Birthday không thay placeholder bằng rawTopic Anh lộ đáp án", () => {
    const birthdayPlan = {
      hook: { text: "Mấy người để trùng sinh nhật?" },
      payoff: { text: "Chỉ cần 23 người là xác suất trùng đạt 50,7%." },
      loopOrCommentPrompt: "Bạn đoán bao nhiêu người?",
      cover: {
        title: "Vì sao 1?",
        subtitle: "Khám phá 1",
        hero: {
          pictograms: [
            { element: "mấy người", icon: "person", label: "mấy người" },
            { element: "cặp trùng ngày", icon: "calendar", label: "cặp trùng ngày" },
          ],
          textOnly: false,
          hookText: "Mấy người để trùng sinh nhật?",
        },
      },
      captionPost: { text: "Mấy người để trùng sinh nhật?", hashtags: ["#MathBits"] },
      scenes: [],
    };
    const opts = buildCoverRenderOptions(
      birthdayPlan, "Birthday Paradox 23 People Quiz", "mathematics");
    assert.ok(opts.coverRender, "coverRender Birthday rỗng");
    const text = JSON.stringify(opts.coverRender);
    assert.doesNotMatch(text, /Birthday|Paradox|\b23\b|253|50,7|Vì sao 1/);
  });

  it("cover Vacuum + băng nổi qua options là sân khấu sáng có hình", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cover-wire-"));
    for (const [plan, topic, domain, name] of [
      [vacuumPlan, "Vacuum Fall Feather vs Hammer Quiz", "physics", "vacuum"],
      [icePlan, "Vì sao băng nổi", "chemistry", "ice"],
    ] as const) {
      const out = path.join(dir, `${name}.png`);
      assert.equal(
        await generateTikTokCoverImage(
          "",
          out,
          plan.cover.title,
          domain,
          toCoverHeroPictograms(plan),
          buildCoverRenderOptions(plan, topic, domain)
        ),
        true
      );
      assert.ok(brightRatio(out) > 0.45, `cover ${name} chưa sáng/có hình`);
    }
  });
});
