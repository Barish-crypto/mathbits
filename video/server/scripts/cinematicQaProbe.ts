/**
 * M30.1 cinematic QA probe on any final MP4 ($0, local ffmpeg).
 *
 *   npx tsx scripts/cinematicQaProbe.ts <video.mp4> [shot_plan.json] [--out report.json] [--target <sec>]
 *
 * shot_plan.json may be a DirectedSequence or a bare ShotSpec[]; without it,
 * pseudo-shots are derived from scdet cuts (or equal 2.5s windows).
 */
import fs from "node:fs";
import path from "node:path";
import {
  buildCinematicReport,
  derivePseudoShots,
  probeTechnical,
  runSignalPass,
  writeReport,
} from "../src/direction/cinematicQa.js";
import type { DirectedSequence, ShotSpec } from "../src/direction/types.js";

function usage(): never {
  console.error("usage: npx tsx scripts/cinematicQaProbe.ts <video.mp4> [shot_plan.json] [--out report.json] [--target <sec>]");
  process.exit(2);
}

function parseArgs(argv: string[]) {
  const pos: string[] = [];
  let out: string | undefined;
  let target: number | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--out") out = argv[++i];
    else if (a === "--target") target = Number(argv[++i]);
    else pos.push(a);
  }
  if (!pos[0]) usage();
  return { video: path.resolve(pos[0]), plan: pos[1] ? path.resolve(pos[1]) : undefined, out, target };
}

function emptySequence(shots: ShotSpec[], durationSec: number, approach: string): DirectedSequence {
  return {
    version: "m30.1",
    brief: { topic: "", language: "", durationSec },
    approach,
    style: {
      id: "natural_daylight",
      label: "unknown",
      exposure: 0,
      contrast: 1,
      saturation: 1,
      colorTemperatureK: 6500,
      highlights: 0,
      shadows: 0,
      vignette: 0,
      grain: 0,
      palette: [],
    },
    segments: [],
    shots,
    totalSec: durationSec,
    notes: [],
    approved: false,
    revisions: 0,
    createdAt: new Date().toISOString(),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(args.video)) throw new Error(`video not found: ${args.video}`);
  const t0 = Date.now();
  const technical = await probeTechnical(args.video);
  const tProbe = Date.now() - t0;
  const pass = await runSignalPass(args.video, { durationSec: technical.durationSec });

  let sequence: DirectedSequence;
  let pseudo: "scdet" | "windows" | undefined;
  if (args.plan) {
    const raw = JSON.parse(fs.readFileSync(args.plan, "utf8")) as DirectedSequence | ShotSpec[];
    sequence = Array.isArray(raw) ? emptySequence(raw, technical.durationSec, "shot plan file") : raw;
  } else {
    const derived = derivePseudoShots(technical.durationSec, pass.cuts);
    pseudo = derived.mode;
    sequence = emptySequence(derived.shots, technical.durationSec, `legacy output; pseudo-shots from ${derived.mode}`);
  }

  const tReport0 = Date.now();
  const report = await buildCinematicReport(args.video, sequence, technical, pass, { targetDurationSec: args.target, pseudoShots: pseudo });
  const tReport = Date.now() - tReport0;
  const outPath = path.resolve(args.out ?? path.join(path.dirname(args.video), "cinematic_qa.json"));
  const timing = { ffprobeMs: tProbe, signalPassMs: pass.elapsedMs, dhashAndReportMs: tReport, totalMs: Date.now() - t0, framesAnalyzed: pass.frames.length };
  writeReport({ ...report, probeTiming: timing } as typeof report, outPath);

  const t = report.technical;
  const m = report.metrics;
  console.log(`video   ${args.video}`);
  console.log(`tech    ${t.width}x${t.height} ${t.fps}fps ${t.durationSec}s ${t.videoCodec}/${t.audioCodec}`);
  console.log(`shots   ${m.plannedShots}${pseudo ? ` (pseudo: ${pseudo})` : ""}; cuts ${m.detectedCuts}; distinct visuals ${m.distinctShotVisuals}`);
  console.log(`motion  mean YDIF ${m.meanMotion}; per shot ${m.motionPerShot.map((s) => `${s.shotId}=${s.ydif}`).join(" ")}`);
  console.log(`signal  black ${m.blackSegments}; frozen ${m.frozenSegments} (${m.frozenSec}s); colour consistency ${m.colorConsistency}; duration CV ${m.shotDurationCv}`);
  console.log(`timing  ${JSON.stringify(timing)}`);
  console.log(`result  ${report.passed ? "PASS" : "FAIL"}; ${report.findings.length} findings`);
  for (const f of report.findings) {
    const ev = f.evidence.map((e) => `${e.metric}=${e.value}${e.threshold !== undefined ? ` (thr ${e.threshold})` : ""}${e.timeSec !== undefined ? ` @${e.timeSec}s` : ""}`).join("; ");
    console.log(`  [${f.severity}] ${f.id}${f.shotId ? ` <${f.shotId}>` : ""} ${f.component ?? ""}: ${f.message} | ${ev}`);
  }
  console.log(`json    ${outPath}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
