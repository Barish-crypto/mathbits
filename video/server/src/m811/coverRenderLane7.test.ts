/**
 * Làn 7: generateTikTokCoverImage nhận coverRender + rendererDir, dispatch
 * bespoke (goldfish/vacuum) trước generic draw_cover_render (snippet làn 10)
 * trước fallback text-only. Cover băng nổi phải có băng + cá thật (generic),
 * cover Vacuum lông vũ/búa đi bespoke.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { generateTikTokCoverImage } from "./visualFrameQa.js";
import {
  buildCoverRenderPayload,
  buildPostPackage,
  validateCoverRenderPayload,
} from "./postPackage.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RENDERER_DIR = path.resolve(HERE, "../m89");
const AUDIT_DIR = path.resolve(
  os.homedir(),
  "workspace/your_files/mathbits/lane7-visual-audit"
);

function pixelStats(png: string): { bright: number; saturated: number; dark: number } {
  const py = [
    "from PIL import Image",
    `im = Image.open(${JSON.stringify(png)}).convert('RGB')`,
    "assert im.size == (1080, 1920), im.size",
    "px = list(im.getdata())",
    "bright = sum(1 for r,g,b in px if r+g+b > 520) / len(px)",
    "sat = sum(1 for r,g,b in px if max(r,g,b)-min(r,g,b) > 70) / len(px)",
    "dark = sum(1 for r,g,b in px if r+g+b < 220) / len(px)",
    "print(round(bright,4), round(sat,4), round(dark,4))",
  ].join("\n");
  const out = execFileSync("python3", ["-c", py], { encoding: "utf8", timeout: 60_000 });
  const [bright, saturated, dark] = out.trim().split(/\s+/).map(Number);
  return { bright, saturated, dark };
}

describe("coverRenderLane7", () => {
  it("cover băng nổi generic có băng + cá thật, không text-only", async () => {
    const hook = "Đá lạnh hơn nước, sao lại nổi trên mặt?";
    const pkg = buildPostPackage({
      hook,
      topic: "Vì sao băng nổi",
      domain: "chemistry",
      payoff: "Băng có mật độ khoảng 0,917 g/cm³ nên nhẹ hơn nước lỏng",
      answerTokens: ["0,917"],
      elements: ["băng", "cá"],
      caption: "Đá lạnh hơn nước, sao lại nổi trên mặt? Hồ đóng băng mà cá vẫn sống.",
      commentPrompt: "Bạn từng thấy băng chìm bao giờ chưa?",
    });
    const coverRender = buildCoverRenderPayload(pkg.cover, { accentColor: "#FB7185" });
    const issues = validateCoverRenderPayload(coverRender, {
      elements: ["băng", "cá"],
      hook,
    });
    assert.deepEqual(
      issues.filter((i) => i.severity === "error"),
      [],
      JSON.stringify(issues)
    );
    const icons = (
      coverRender as { hero: { pictograms: Array<{ icon: string }> } }
    ).hero.pictograms.map((p) => p.icon);
    assert.ok(icons.includes("ice"), `thiếu icon băng: ${icons}`);
    assert.ok(icons.includes("fish"), `thiếu icon cá: ${icons}`);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cover-ice-"));
    const out = path.join(dir, "cover-ice.png");
    assert.equal(
      await generateTikTokCoverImage("", out, hook, "chemistry", undefined, {
        coverRender,
        rendererDir: RENDERER_DIR,
      }),
      true
    );
    const head = fs.readFileSync(out);
    assert.equal(head.readUInt32BE(16), 1080);
    assert.equal(head.readUInt32BE(20), 1920);
    const stats = pixelStats(out);
    // Nền sáng generic + pictogram màu: text-only nền tối không đạt cả hai.
    assert.ok(stats.bright > 0.45, `nền chưa sáng: ${JSON.stringify(stats)}`);
    assert.ok(stats.saturated > 0.01, `thiếu pixel pictogram màu: ${JSON.stringify(stats)}`);
    fs.mkdirSync(AUDIT_DIR, { recursive: true });
    fs.copyFileSync(out, path.join(AUDIT_DIR, "cover-ice.png"));
  });

  it("cover generic núi lửa/cây căn giữa hero, nửa dưới có nền cảnh", async () => {
    const hook = "Núi lửa phun trào nuôi cây thế nào?";
    const pkg = buildPostPackage({
      hook,
      topic: "Núi lửa và cây xanh",
      domain: "geography",
      payoff: "Tro núi lửa giàu khoáng chất giúp đất màu mỡ cho cây",
      elements: ["núi lửa", "cây"],
      caption: "Tro núi lửa giàu khoáng chất. Đất quanh núi lửa rất màu mỡ.",
      commentPrompt: "Bạn từng thấy cây mọc trên đất núi lửa chưa?",
    });
    const coverRender = buildCoverRenderPayload(pkg.cover, {});
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cover-generic2-"));
    const out = path.join(dir, "cover-generic2.png");
    assert.equal(
      await generateTikTokCoverImage("", out, hook, "geography", undefined, {
        coverRender,
        rendererDir: RENDERER_DIR,
      }),
      true
    );
    // Nửa dưới (y 1300-1600, trên hook) phải có pixel màu nền cảnh/hero,
    // không còn khoảng trống trơn 464px như layout cũ.
    const py = [
      "from PIL import Image",
      `im = Image.open(${JSON.stringify(out)}).convert('RGB')`,
      "band = [im.getpixel((x, y)) for y in range(1300, 1600, 4) for x in range(0, 1080, 4)]",
      "sat = sum(1 for r,g,b in band if max(r,g,b)-min(r,g,b) > 45) / len(band)",
      "print(round(sat,4))",
    ].join("\n");
    const sat = Number(
      execFileSync("python3", ["-c", py], { encoding: "utf8", timeout: 60_000 }).trim()
    );
    assert.ok(sat > 0.05, `nửa dưới vẫn trống: sat=${sat}`);
    fs.mkdirSync(AUDIT_DIR, { recursive: true });
    fs.copyFileSync(out, path.join(AUDIT_DIR, "cover-generic2.png"));
  });

  // Vòng 55: spec hero.hook bám dưới nhãn; renderer tắt offset căn
  // giữa cũ, vẽ hook theo spec, không đè nhãn/căn giữa hai lần.
  for (const c of [
    {
      name: "magnet",
      hook: "Nam châm hút đinh sắt thế nào?",
      topic: "Nam châm và đinh sắt",
      domain: "physics",
      payoff: "Từ trường nam châm hút vật liệu sắt từ như đinh sắt",
      elements: ["nam châm", "đinh sắt"],
      icons: ["magnet", "nail"],
      caption: "Nam châm hút đinh sắt nhờ từ trường. Đinh sắt là vật liệu sắt từ.",
      commentPrompt: "Bạn từng thử nam châm hút đinh chưa?",
    },
    {
      name: "cell",
      hook: "ADN nằm ở đâu trong tế bào?",
      topic: "Tế bào và ADN",
      domain: "biology",
      payoff: "ADN nằm trong nhân tế bào và chứa thông tin di truyền",
      elements: ["tế bào", "ADN"],
      icons: ["cell", "dna"],
      caption: "ADN nằm trong nhân tế bào. Nó chứa thông tin di truyền của cơ thể.",
      commentPrompt: "Bạn biết ADN dài bao nhiêu không?",
    },
    {
      // Vòng 57: vòng sóng satellite tràn dưới box đè nhãn; renderer
      // vẽ pictogram lên lớp trong suốt, cắt đúng box trước khi dán.
      name: "satellite",
      hook: "Vệ tinh bay nhanh hơn máy bay bao nhiêu?",
      topic: "Vệ tinh và máy bay",
      domain: "physics",
      payoff: "Vệ tinh quỹ đạo thấp bay khoảng 7,8 km/s, nhanh hơn máy bay nhiều lần",
      elements: ["vệ tinh", "máy bay"],
      icons: ["satellite", "airplane"],
      caption: "Vệ tinh quỹ đạo thấp bay khoảng 7,8 km/s. Máy bay chở khách chậm hơn nhiều.",
      commentPrompt: "Bạn đoán vệ tinh bay nhanh gấp mấy lần máy bay?",
    },
    {
      // Vòng 58: khói volcano/tia nắng sky tràn box không bị cắt cụt;
      // renderer thu toàn bộ hình vừa box đệm 4px căn giữa.
      name: "volcano",
      hook: "Núi lửa phun khói cao tới đâu?",
      topic: "Núi lửa và bầu trời",
      domain: "geography",
      payoff: "Cột khói núi lửa lớn có thể vươn cao hàng chục kilomet vào bầu trời",
      elements: ["núi lửa", "bầu trời"],
      icons: ["volcano", "sky"],
      caption: "Cột khói núi lửa lớn vươn cao hàng chục kilomet. Nó lan rộng trên bầu trời.",
      commentPrompt: "Bạn đoán khói núi lửa cao bao nhiêu?",
    },
    {
      // Vòng 59: drawer computer/spring crash ở box nhỏ; renderer bắt
      // exception, vẽ lại box gấp đôi rồi thu về nửa, nhãn sạch.
      name: "computer",
      hook: "Máy tính và lò xo giống nhau ở đâu?",
      topic: "Máy tính và lò xo",
      domain: "physics",
      payoff: "Lò xo trữ năng lượng đàn hồi, máy tính xử lý thông tin bằng mạch điện",
      elements: ["máy tính", "lò xo"],
      icons: ["computer", "spring"],
      caption: "Lò xo trữ năng lượng đàn hồi. Máy tính xử lý thông tin bằng mạch điện.",
      commentPrompt: "Bạn đoán lò xo nén mạnh gấp đôi thì lực thế nào?",
    },
  ]) {
    it(`cover generic ${c.name} hook spec bám dưới nhãn, không đè`, async () => {
      const pkg = buildPostPackage({
        hook: c.hook,
        topic: c.topic,
        domain: c.domain,
        payoff: c.payoff,
        elements: c.elements,
        caption: c.caption,
        commentPrompt: c.commentPrompt,
      });
      const coverRender = buildCoverRenderPayload(pkg.cover, {});
      const issues = validateCoverRenderPayload(coverRender, {
        elements: c.elements,
        hook: c.hook,
      });
      assert.deepEqual(
        issues.filter((i) => i.severity === "error"),
        [],
        JSON.stringify(issues)
      );
      const hero = (
        coverRender as {
          hero: {
            pictograms: Array<{
              icon: string;
              box: { width: number };
              labelBox: { y: number; height: number };
            }>;
            hook?: { lines: string[]; box: { x: number; y: number; width: number; height: number } };
          };
        }
      ).hero;
      for (const icon of c.icons) {
        assert.ok(
          hero.pictograms.some((p) => p.icon === icon),
          `thiếu icon ${icon}: ${hero.pictograms.map((p) => p.icon)}`
        );
      }
      assert.ok(hero.hook?.lines.length, "spec thiếu hero.hook");
      const labelBottom = Math.max(
        ...hero.pictograms.map((p) => p.labelBox.y + p.labelBox.height)
      );
      assert.ok(
        hero.hook.box.y >= labelBottom,
        `hook đè nhãn: hookY=${hero.hook.box.y} labelBottom=${labelBottom}`
      );
      assert.ok(
        Math.max(...hero.pictograms.map((p) => p.box.width)) >= 360,
        "hero chưa phóng lớn"
      );

      const dir = fs.mkdtempSync(path.join(os.tmpdir(), `cover-${c.name}-`));
      const out = path.join(dir, `cover-${c.name}.png`);
      assert.equal(
        await generateTikTokCoverImage("", out, c.hook, c.domain, undefined, {
          coverRender,
          rendererDir: RENDERER_DIR,
        }),
        true
      );
      // Pixel đỏ hook phải nằm trong hook box của spec (không neo H-300 cũ).
      const hb = hero.hook.box;
      const py = [
        "from PIL import Image",
        `im = Image.open(${JSON.stringify(out)}).convert('RGB')`,
        `box = im.crop((${hb.x}, ${hb.y}, ${hb.x + hb.width}, ${hb.y + hb.height}))`,
        "px = list(box.getdata())",
        "red = sum(1 for r,g,b in px if r > 150 and g < 110 and b < 110) / len(px)",
        "print(round(red,4))",
      ].join("\n");
      const red = Number(
        execFileSync("python3", ["-c", py], { encoding: "utf8", timeout: 60_000 }).trim()
      );
      assert.ok(red > 0.005, `hook spec chưa vẽ trong box: red=${red}`);
      const stats = pixelStats(out);
      assert.ok(stats.bright > 0.45, `nền chưa sáng: ${JSON.stringify(stats)}`);
      assert.ok(stats.saturated > 0.01, `thiếu pictogram màu: ${JSON.stringify(stats)}`);
      fs.mkdirSync(AUDIT_DIR, { recursive: true });
      fs.copyFileSync(out, path.join(AUDIT_DIR, `cover-${c.name}.png`));
    });
  }

  it("cover Vacuum lông vũ/búa đi bespoke trước generic", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cover-vacuum-"));
    const out = path.join(dir, "cover-vacuum.png");
    assert.equal(
      await generateTikTokCoverImage(
        "",
        out,
        "Búa hay lông vũ rơi trước?",
        "physics",
        [{ icon: "feather" }, { icon: "iron_ball" }, { icon: "hammer" }, { icon: "moon" }],
        // coverRender rỗng: bespoke vẫn phải thắng, không rơi text-only.
        { coverRender: null, rendererDir: RENDERER_DIR }
      ),
      true
    );
    const head = fs.readFileSync(out);
    assert.equal(head.readUInt32BE(16), 1080);
    assert.equal(head.readUInt32BE(20), 1920);
    const stats = pixelStats(out);
    assert.ok(stats.bright > 0.45, `sân khấu chưa sáng: ${JSON.stringify(stats)}`);
    assert.ok(stats.dark > 0.02, `thiếu vật nặng/chữ navy: ${JSON.stringify(stats)}`);
    fs.mkdirSync(AUDIT_DIR, { recursive: true });
    fs.copyFileSync(out, path.join(AUDIT_DIR, "cover-vacuum.png"));
  });

  it("cover Vacuum plan lông vũ + búa không tự thêm bi sắt", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cover-vacuum-v4-"));
    const out = path.join(dir, "cover-vacuum-v4.png");
    assert.equal(
      await generateTikTokCoverImage(
        "",
        out,
        "Rơi trong chân không",
        "physics",
        // Đúng plan Vacuum v4: feather/hammer/ground/moon, không iron_ball.
        [
          { icon: "feather" },
          { icon: "hammer" },
          { icon: "ground" },
          { icon: "moon" },
        ],
        { coverRender: null, rendererDir: RENDERER_DIR }
      ),
      true
    );
    // Cột giữa (nơi bi sắt từng đứng) phải là nền sáng trống; hai cột
    // lông vũ/búa phải có hình thật.
    const py = [
      "from PIL import Image",
      `im = Image.open(${JSON.stringify(out)}).convert('RGB')`,
      "def dark_frac(box):",
      "    px = list(im.crop(box).getdata())",
      "    return sum(1 for r,g,b in px if r+g+b < 330) / len(px)",
      "print(round(dark_frac((470, 840, 575, 1220)), 4),",
      "      round(dark_frac((120, 840, 540, 1220)), 4),",
      "      round(dark_frac((540, 840, 960, 1220)), 4))",
    ].join("\n");
    const [center, left, right] = execFileSync("python3", ["-c", py], {
      encoding: "utf8",
      timeout: 60_000,
    })
      .trim()
      .split(/\s+/)
      .map(Number);
    assert.ok(center < 0.02, `cột giữa còn vật nặng/bi sắt: dark=${center}`);
    assert.ok(left > 0.02, `thiếu lông vũ cột trái: dark=${left}`);
    assert.ok(right > 0.02, `thiếu búa cột phải: dark=${right}`);
    const stats = pixelStats(out);
    assert.ok(stats.bright > 0.45, `sân khấu chưa sáng: ${JSON.stringify(stats)}`);
    fs.mkdirSync(AUDIT_DIR, { recursive: true });
    fs.copyFileSync(out, path.join(AUDIT_DIR, "cover-vacuum-v4.png"));
  });
});
