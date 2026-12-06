/**
 * M15.3 demo — analyze ≥3 real free jobs (tech / edu / product).
 * Blocker if fewer than 3 valid MP4s (>100KB with reports).
 * $0 · no push · no fake files.
 */
import fs from "node:fs";
import path from "node:path";
import { AnalysisIntelligenceEngine } from "../src/analysis/analysisEngine.js";
import { suggestHookAbFromLibrary } from "../src/analysis/experiments.js";

const FREE = path.resolve(process.cwd(), "outputs", "free");
const OUT = path.resolve(process.cwd(), "outputs", "analysis", "demo_m15_3.json");

type Cat = "technology" | "educational" | "product";

function categorize(topic: string): Cat {
  const t = topic.toLowerCase();
  if (/wasm|web|api|code|ai|software|tech|lập trình|máy tính/.test(t)) return "technology";
  if (/học|fact|giải thích|khoa học|sách|đọc|educational|beginner/.test(t)) return "educational";
  return "product";
}

function listValidJobs(): Array<{ id: string; topic: string; bytes: number; cat: Cat }> {
  if (!fs.existsSync(FREE)) return [];
  const rows: Array<{ id: string; topic: string; bytes: number; cat: Cat }> = [];
  for (const id of fs.readdirSync(FREE)) {
    const dir = path.join(FREE, id);
    const mp4 = path.join(dir, "final.mp4");
    if (!fs.existsSync(mp4)) continue;
    const bytes = fs.statSync(mp4).size;
    if (bytes < 100_000) continue;
    let topic = id;
    const man = path.join(dir, "manifest.json");
    if (fs.existsSync(man)) {
      try {
        const m = JSON.parse(fs.readFileSync(man, "utf8")) as { topic?: string };
        if (m.topic) topic = m.topic;
      } catch {
        /* ignore */
      }
    }
    rows.push({ id, topic, bytes, cat: categorize(topic) });
  }
  rows.sort((a, b) => b.bytes - a.bytes);
  return rows;
}

function pickThree(all: ReturnType<typeof listValidJobs>) {
  const picked: typeof all = [];
  for (const cat of ["technology", "educational", "product"] as Cat[]) {
    const hit = all.find((j) => j.cat === cat && !picked.includes(j));
    if (hit) picked.push(hit);
  }
  for (const j of all) {
    if (picked.length >= 3) break;
    if (!picked.includes(j)) picked.push(j);
  }
  return picked.slice(0, 3);
}

async function main() {
  const all = listValidJobs();
  const picked = pickThree(all);
  if (picked.length < 3) {
    console.error(
      JSON.stringify(
        {
          ok: false,
          blocker: true,
          reason: `Need ≥3 valid free MP4s (>100KB); found ${picked.length}`,
          available: all.map((j) => ({ id: j.id, bytes: j.bytes, cat: j.cat })),
        },
        null,
        2
      )
    );
    process.exit(2);
  }

  const engine = new AnalysisIntelligenceEngine();
  const results = [];

  for (const j of picked) {
    console.error(`Analyzing ${j.id} (${j.cat})…`);
    const full = await engine.run({ mode: "full", videoJobId: j.id, demo: false });
    const script = await engine.run({
      mode: "script",
      videoJobId: j.id,
      historyParentId: full.id,
    });
    const visual = await engine.run({ mode: "visual", videoJobId: j.id, historyParentId: full.id });
    const audio = await engine.run({ mode: "audio", videoJobId: j.id, historyParentId: full.id });
    // subtitle covered in deep/full; run content+fact via deep slice
    const deep = await engine.run({ mode: "deep", videoJobId: j.id, historyParentId: full.id });
    const hooksExp = suggestHookAbFromLibrary(j.topic);

    const mp4 = full.modules.find((m) => m.module === "mp4");
    const sub = deep.modules.find((m) => m.module === "subtitle");
    const fact = deep.modules.find((m) => m.module === "fact");

    results.push({
      videoJobId: j.id,
      category: j.cat,
      topic: j.topic,
      bytes: j.bytes,
      fullJobId: full.id,
      scriptJobId: script.id,
      visualJobId: visual.id,
      audioJobId: audio.id,
      deepJobId: deep.id,
      scores: full.scores,
      performance: full.performance.status,
      mp4: {
        status: mp4?.status,
        score: mp4?.score,
        evidence: mp4?.evidence?.slice(0, 4),
        gate: full.mp4?.gatePassed,
        frames: full.mp4?.frameSamplePaths?.length || 0,
      },
      subtitle: { status: sub?.status, score: sub?.score },
      fact: { status: fact?.status, score: fact?.score },
      hookExperiment: { id: hooksExp.id, variants: hooksExp.variants.map((v) => v.id), significance: hooksExp.significance },
      recommendations: full.recommendations.length,
    });
  }

  const report = {
    ok: true,
    milestone: "M15.3",
    spendCents: 0,
    demoAt: new Date().toISOString(),
    jobs: results,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify(report, null, 2));
  console.error(`Wrote ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
