import fs from "node:fs";
import path from "node:path";
import { getSharedM81Engine, type M81VisualizationExperience } from "../src/m81/index.js";

const outDir = path.resolve(process.cwd(), "data", "m81_demos");
fs.mkdirSync(outDir, { recursive: true });
const engine = getSharedM81Engine();

function esc(s: string): string {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderExperienceToSvg(exp: M81VisualizationExperience): string {
  const s = exp.scene;
  const lines = s.relationships
    .map((r) => {
      const a = s.objects.find((o) => o.id === r.fromObjectId);
      const b = s.objects.find((o) => o.id === r.toObjectId);
      if (!a || !b) return "";
      const x1 = a.x + a.width / 2;
      const y1 = a.y + a.height / 2;
      const x2 = b.x + b.width / 2;
      const y2 = b.y + b.height / 2;
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#38bdf8" stroke-width="2" />` +
        `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 6}" fill="#cbd5e1" font-size="11" text-anchor="middle">${esc(r.label)}</text>`;
    })
    .join("\n");

  const boxes = s.objects
    .map(
      (o) =>
        `<rect x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" rx="10" fill="${o.color}" stroke="${o.highlighted ? "#facc15" : "#334155"}" stroke-width="2" />` +
        `<text x="${o.x + 12}" y="${o.y + 28}" fill="#ffffff" font-size="13" font-weight="bold">${esc(o.label)}</text>` +
        `<text x="${o.x + 12}" y="${o.y + 50}" fill="#e2e8f0" font-size="11">${esc(o.subtitle ?? "")}</text>` +
        `<text x="${o.x + 12}" y="${o.y + o.height - 14}" fill="#bfdbfe" font-size="10">Concept: ${esc(o.conceptRef)}</text>`
    )
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.width} ${s.height}" width="${s.width}" height="${s.height}" style="background:#020617;font-family:sans-serif">
  <text x="24" y="34" fill="#ffffff" font-size="17" font-weight="bold">${esc(s.title)}</text>
  ${lines}
  ${boxes}
</svg>`;
}

let btc = engine.createExperience({ topic: "Thuật toán Bitcoin", params: { nonce: 0, difficultyZeros: 2 } });
btc = engine.applyInteraction(btc, { action: "mine_next_valid_nonce" });
fs.writeFileSync(path.join(outDir, "demo_bitcoin_pow.svg"), renderExperienceToSvg(btc), "utf-8");

let nn = engine.createExperience({ topic: "Mạng nơ-ron nhân tạo" });
nn = engine.applyInteraction(nn, { action: "update_parameter", parameterKey: "w11", parameterValue: 1.5 });
fs.writeFileSync(path.join(outDir, "demo_neural_network.svg"), renderExperienceToSvg(nn), "utf-8");

let ga = engine.createExperience({ topic: "Thuật toán di truyền" });
for (let i = 0; i < 5; i++) ga = engine.applyInteraction(ga, { action: "run_next_generation" });
fs.writeFileSync(path.join(outDir, "demo_genetic_algorithm.svg"), renderExperienceToSvg(ga), "utf-8");

console.log(
  JSON.stringify(
    {
      btc: {
        valid: (btc.scene.engineState as any).isValidBlock,
        nonce: (btc.scene.engineState as any).params.nonce,
        hashPrefix: (btc.scene.engineState as any).doubleSha256.slice(0, 16),
        validation: btc.validation.status,
      },
      nn: {
        yHat: (nn.scene.engineState as any).yHat,
        a1: (nn.scene.engineState as any).a1,
        validation: nn.validation.status,
      },
      ga: {
        generation: (ga.scene.engineState as any).params.generation,
        bestFitness: (ga.scene.engineState as any).bestFitness,
        validation: ga.validation.status,
      },
    },
    null,
    2
  )
);
