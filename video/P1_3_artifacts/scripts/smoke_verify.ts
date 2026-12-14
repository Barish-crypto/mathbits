import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { verifyP1Frames, renderReferenceRaw } from "../../server/src/m89/p1FrameVerification.js";

const W = 120;
const H = 160;
const FPS = 10;
const DUR = 2;
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "p13-smoke-"));
const SRC = `testsrc2=size=${W}x${H}:rate=${FPS}:duration=${DUR}`;

const CAM = `zoompan=z='1+0.05*min(1,on/20)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS}`;
const LIGHT = `colorbalance=rs=0.06:gs=0.01:bs=-0.05:rm=0.06:gm=0.01:bm=-0.05:rh=0.06:gh=0.01:bh=-0.05,eq=contrast=1.02:saturation=1.04`;
const ACCENT = `drawbox=x=0:y=0:w=${W}:h=4:color=0xf6b73c@0.95:t=fill`;

function run(name: string, vf: string): string {
  const out = path.join(ROOT, `${name}.mp4`);
  const args = ["-y", "-v", "error", "-f", "lavfi", "-i", SRC];
  if (vf) args.push("-vf", vf);
  args.push("-r", String(FPS), "-t", String(DUR), "-c:v", "libx264", "-pix_fmt", "yuv420p", out);
  const r = spawnSync("ffmpeg", args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`${name}: ${r.stderr}`);
  return out;
}

const final = run("final", [CAM, LIGHT, ACCENT].join(","));
const refs = {
  base: path.join(ROOT, "base.rgb"),
  noCamera: path.join(ROOT, "nocam.rgb"),
  noLighting: path.join(ROOT, "nolight.rgb"),
  noMedium: path.join(ROOT, "nomed.rgb"),
};
function ref(name: string, vf: string): string {
  const buf = renderReferenceRaw({ lavfiSource: SRC, vf, localTimeSec: 1, width: W, height: H });
  fs.writeFileSync(name, buf);
  return name;
}
refs.base = ref(refs.base, "");
refs.noCamera = ref(refs.noCamera, [LIGHT, ACCENT].join(","));
refs.noLighting = ref(refs.noLighting, [CAM, ACCENT].join(","));
refs.noMedium = ref(refs.noMedium, [CAM, LIGHT].join(","));

const analyses = [
  {
    camera: { supported: true, operation: "push-in", filter: CAM },
    lighting: { supported: true, operation: "warm", filter: LIGHT, colorShift: { rs: 0.06, gs: 0.01, bs: -0.05 } },
    medium: { supported: true, operation: "accent", filter: ACCENT },
    filters: [CAM, LIGHT, ACCENT],
  },
];

const summary = verifyP1Frames({
  mp4Path: final,
  sceneDurations: [DUR],
  sceneStartOffsets: [0],
  fps: FPS,
  width: W,
  height: H,
  analyses,
  sceneHasDirection: [true],
  references: [
    { sceneIndex: 0, variant: "base", localTimeSec: 1, width: W, height: H, filePath: refs.base },
    { sceneIndex: 0, variant: "noCamera", localTimeSec: 1, width: W, height: H, filePath: refs.noCamera },
    { sceneIndex: 0, variant: "noLighting", localTimeSec: 1, width: W, height: H, filePath: refs.noLighting },
    { sceneIndex: 0, variant: "noMedium", localTimeSec: 1, width: W, height: H, filePath: refs.noMedium },
  ],
  mode: "deep",
});

console.log(JSON.stringify({ overall: summary.overallStatus, scenes: summary.scenes.map((s) => ({ status: s.status, fields: s.fields.map((f) => [f.field, f.status, f.result, f.evidence]) })) }, null, 2));
fs.rmSync(ROOT, { recursive: true, force: true });