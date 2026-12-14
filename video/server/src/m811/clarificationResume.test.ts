import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { M810UniversalExperienceCreator } from "../m810/index.js";
import { M811AutonomousCreatorService } from "./autonomousCreator.js";
import type { GeneralResearchSource, GeneralSourceFetcher } from "./generalResearch.js";

function emSource(sourceId: string, provider: GeneralSourceFetcher["provider"], title: string, abstract: string): GeneralResearchSource {
  return {
    sourceId,
    provider,
    title,
    doi: `10.1000/${sourceId.replace(/[^a-z0-9]+/gi, ".")}`,
    url: null,
    year: 2020,
    authors: ["A. Researcher"],
    venue: "Journal of Examples",
    workType: "article",
    citedByCount: 200,
    abstract,
    relevance: 0,
    quality: 0,
    retrievedAt: new Date().toISOString(),
  };
}

const EM_SOURCES: GeneralResearchSource[] = [
  emSource(
    "openalex:em1",
    "openalex",
    "Electromagnetic waves travel at the speed of light",
    "Electromagnetic waves are oscillations of electric and magnetic fields that travel through vacuum at the speed of light, about 300000 kilometres per second. Visible light, radio waves and X-rays are all electromagnetic waves differing only in wavelength and frequency."
  ),
  emSource(
    "crossref:em2",
    "crossref",
    "The electromagnetic spectrum from radio to gamma rays",
    "The electromagnetic spectrum orders electromagnetic waves by wavelength, from long radio waves to short gamma rays, while every band travels at the speed of light about 300000 kilometres per second in vacuum. Frequency rises as wavelength falls across the spectrum."
  ),
  emSource(
    "openalex:em3",
    "openalex",
    "Maxwell equations and electromagnetic radiation",
    "Maxwell equations predict self-propagating electromagnetic waves in which changing electric fields generate magnetic fields and changing magnetic fields generate electric fields. These waves carry energy through vacuum without needing a material medium."
  ),
];

describe("clarification resume (lát cắt 5)", () => {
  it("ambiguous topic pauses in AWAITING_CLARIFICATION, answer resumes same job", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-clarify-"));
    const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(dir, "m810") });
    const svc = new M811AutonomousCreatorService({
      storeDir: path.join(dir, "m811"),
      m810Creator: m810,
      generalResearch: {
        fetchers: [
          { provider: "openalex", fetchSources: async () => EM_SOURCES.slice(0, 2) },
          { provider: "crossref", fetchSources: async () => EM_SOURCES.slice(1) },
        ],
        disableLlm: true,
      },
    });

    const started = await svc.triggerAutonomousCreate({
      tenantId: "tenant-clarify",
      ownerId: "tenant-clarify",
      topic: "Giải thích về sóng",
      async: false,
      produceVideo: false,
    });
    assert.equal(started.job.state, "AWAITING_CLARIFICATION");
    assert.equal(started.job.clarification?.status, "pending");
    assert.ok(started.job.clarification?.question.includes("sóng"));
    const jobId = started.job.jobId;

    await assert.rejects(
      () => svc.answerClarification(jobId, "tenant-clarify", "   ", { async: false }),
      /CLARIFICATION_ANSWER_EMPTY/
    );

    const resumed = await svc.answerClarification(jobId, "tenant-clarify", "sóng điện từ", {
      async: false,
    });
    assert.equal(resumed.jobId, jobId, "resume must keep the same job id");
    assert.equal(resumed.clarification?.status, "answered");
    assert.equal(resumed.clarification?.resumeCount, 1);
    assert.ok(
      resumed.stateHistory.some(
        (h) => h.from === "AWAITING_CLARIFICATION" && h.to === "QUEUED"
      ),
      "state history must show clarification resume"
    );
    assert.notEqual(resumed.state, "AWAITING_CLARIFICATION");
    // Sau khi làm rõ, TopicBrief không còn bị chặn vì mơ hồ.
    assert.notEqual(resumed.topicBrief?.coverage.downgrade, "needs_clarification");

    await assert.rejects(
      () => svc.answerClarification(jobId, "tenant-clarify", "sóng âm", { async: false }),
      /CLARIFICATION_NOT_PENDING/
    );
  });
});
