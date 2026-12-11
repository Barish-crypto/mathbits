/**
 * Wave 17 real E2E: one real create run on a catalog topic that has NO curated STEM spec
 * (previously drew the fixed Huffman tree). Uses an isolated store so the user's job
 * history / dedup queue is untouched. Produces a real FFmpeg MP4 via the M8.11 pipeline.
 */
import path from "node:path";
import { M810UniversalExperienceCreator } from "../src/m810/index.js";
import { M811AutonomousCreatorService } from "../src/m811/index.js";

const topic = process.argv[2] ?? "Photosynthesis";
const storeDir = path.resolve(process.cwd(), "data", "m811_verify_wave17");
const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(storeDir, "m810_store") });
const svc = new M811AutonomousCreatorService({ storeDir, m810Creator: m810 });

const res = await svc.triggerAutonomousCreate({
  tenantId: "wave17-verify",
  ownerId: "wave17-verify",
  topic,
  async: false,
  produceVideo: true,
});
const mp4 = res.job.artifacts.find((a) => a.kind === "video_mp4");
console.log(
  JSON.stringify(
    {
      jobId: res.job.jobId,
      state: res.job.state,
      selectedTopic: res.job.topicSelection?.selectedTopic,
      domain: res.job.topicSelection?.domain,
      mp4Path: mp4?.path ?? null,
      mp4Validation: mp4?.validationStatus ?? null,
    },
    null,
    2
  )
);
