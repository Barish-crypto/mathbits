import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AlignmentResult, RelevanceScorer, ShotAssetRef, ShotSpec, VisualConcept } from "./types.js";
import type { StockCandidate } from "../providers/adapters/stockCandidate.js";
import { createLimiter, resolveShotAssets, type ResolveShotAssetsInput } from "./shotAssets.js";

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "shot-assets-"));
}

function tokens(s: string): string[] {
  return s.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
}

/** Minimal lexical scorer standing in for A3's visualAlignment. */
const scorer: RelevanceScorer = (concept, asset) => {
  const want = [...new Set(tokens([concept.subject, concept.action, concept.environment].filter(Boolean).join(" ")))];
  const have = new Set(tokens(asset.metadataText));
  const matchedTerms = want.filter((t) => have.has(t));
  const contradictions = concept.negativeTerms.filter((n) => have.has(n.toLowerCase()));
  const score = want.length ? matchedTerms.length / want.length : 0;
  const confidence: AlignmentResult["confidence"] =
    score >= 0.7 ? "high" : score >= 0.45 ? "medium" : score >= 0.25 ? "low" : "uncertain";
  return { score, method: "lexical_metadata", matchedTerms, contradictions, confidence };
};

function concept(subject: string, queries: string[], negativeTerms: string[] = []): VisualConcept {
  return { key: subject.replace(/\s+/g, "_"), subject, negativeTerms, queries, literal: true, confidence: 0.9, source: "lexicon" };
}

function shot(i: number, c: VisualConcept | undefined, over: Partial<ShotSpec> = {}): ShotSpec {
  return {
    shotId: `shot-${i}`,
    sceneId: `scene-${i}`,
    segmentId: `seg-${i}`,
    index: i - 1,
    narrativePurpose: "explanation",
    subject: c?.subject || "",
    composition: i % 2 ? "centered" : "rule_of_thirds_left",
    shotType: i % 2 ? "wide" : "close_up",
    cameraMovement: i % 2 ? "push_in" : "pan_left",
    focalLengthMm: 35,
    depthOfField: "medium",
    lighting: "natural_daylight",
    colorPalette: [],
    durationSec: 2,
    startSec: (i - 1) * 2,
    transitionIn: "hard_cut",
    transitionOut: "hard_cut",
    narrationSegment: "",
    visualConcept: c,
    visualAssets: [],
    continuityReferences: [],
    productionMode: "stock_composite",
    ...over,
  };
}

function cand(provider: "pexels" | "pixabay", photoId: string, metadataText: string, w = 1080, h = 1620): StockCandidate {
  return {
    provider,
    photoId,
    metadataText,
    width: w,
    height: h,
    downloadUrl: `https://example.test/${provider}/${photoId}.jpg`,
    sourceUrl: `https://example.test/${provider}/${photoId}`,
    author: "Someone",
    authorUrl: "https://example.test/u",
    license: "test",
    licenseUrl: "https://example.test/l",
  };
}

interface Fakes {
  input: ResolveShotAssetsInput;
  downloads: string[];
  searches: string[];
}

function fakes(
  results: Record<string, StockCandidate[]>,
  over: Partial<ResolveShotAssetsInput> = {},
  hashes: Record<string, string> = {}
): Fakes {
  const downloads: string[] = [];
  const searches: string[] = [];
  const byProvider = (p: string) => async (q: string) => {
    searches.push(`${p}:${q}`);
    return (results[q] || []).filter((c) => c.provider === p);
  };
  const input: ResolveShotAssetsInput = {
    shots: [],
    workDir: tmpDir(),
    scorer,
    search: { pexels: byProvider("pexels"), pixabay: byProvider("pixabay") },
    download: async (c, out) => {
      downloads.push(`${c.provider}:${c.photoId}`);
      return { localPath: out, bytes: 5000 };
    },
    hash: async (p) => {
      const m = /_(pexels|pixabay)_([^_.]+)\.jpg$/.exec(p);
      return m ? hashes[`${m[1]}:${m[2]}`] ?? null : null;
    },
    ...over,
  };
  return { input, downloads, searches };
}

const coffee = () => concept("takeaway coffee cup", ["takeaway coffee cup", "coffee to go"], ["seeds", "bean"]);

test("best relevant candidate is chosen over a higher-ranked irrelevant one, and only it is downloaded", async () => {
  const f = fakes({
    "takeaway coffee cup": [cand("pexels", "1", "woman walking in a park"), cand("pexels", "2", "takeaway coffee cup on a desk")],
  });
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee())] });
  const s = res.shots[0]!;
  assert.equal(s.visualAssets[0]?.assetId, "pexels:2");
  assert.equal(s.alignment?.confidence, "high");
  assert.deepEqual(f.downloads, ["pexels:2"]);
  assert.equal(res.log[0]!.source, "stock");
  assert.equal(res.log[0]!.candidates, 2);
  assert.ok(s.visualAssets[0]!.localPath.endsWith(path.join("shots", "shot-1_pexels_2.jpg")));
  assert.equal(s.visualAssets[0]!.attribution?.license, "test");
});

test("candidates whose metadata contradicts the concept are rejected", async () => {
  const f = fakes({
    "takeaway coffee cup": [
      cand("pexels", "1", "coffee cup takeaway beside roasted seeds"),
      cand("pixabay", "7", "takeaway coffee paper cup"),
    ],
  });
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee())] });
  assert.equal(res.shots[0]!.visualAssets[0]?.assetId, "pixabay:7");
  const rej = res.log[0]!.rejected.find((r) => r.id === "pexels:1");
  assert.match(rej?.reason || "", /^contradiction: seeds/);
});

test("the same photo is never used in two shots unless continuityReferences declares it", async () => {
  const list = [cand("pexels", "1", "takeaway coffee cup"), cand("pexels", "2", "takeaway coffee cup hand")];
  const f = fakes({ "takeaway coffee cup": list });
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee()), shot(2, coffee())] });
  assert.equal(res.shots[0]!.visualAssets[0]?.assetId, "pexels:1");
  assert.equal(res.shots[1]!.visualAssets[0]?.assetId, "pexels:2");
  assert.match(res.log[1]!.rejected.find((r) => r.id === "pexels:1")?.reason || "", /^used_in_video:shot-1/);
  assert.equal(res.report.repeatedAssetRate, 0);
  // Query results are cached within the run.
  assert.equal(f.searches.filter((s) => s === "pexels:takeaway coffee cup").length, 1);

  const g = fakes({ "takeaway coffee cup": list });
  const res2 = await resolveShotAssets({
    ...g.input,
    shots: [shot(1, coffee()), shot(2, coffee(), { continuityReferences: ["shot-1"], shotType: "close_up" })],
  });
  assert.equal(res2.shots[1]!.visualAssets[0]?.assetId, "pexels:1");
  assert.equal(res2.log[1]!.source, "continuity");
  assert.match(res2.shots[1]!.alignment?.note || "", /intentional continuity reuse of shot-1/);
  assert.equal(res2.report.intentionalReuse, 1);
  assert.equal(res2.report.repeatedAssetRate, 0);
  assert.deepEqual(g.downloads, ["pexels:1"]);
});

test("recentIds (bare or provider-prefixed) are excluded", async () => {
  const f = fakes({
    "takeaway coffee cup": [
      cand("pexels", "1", "takeaway coffee cup"),
      cand("pixabay", "2", "takeaway coffee cup"),
      cand("pexels", "3", "takeaway coffee cup"),
    ],
  });
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee())], recentIds: new Set(["1", "pixabay:2"]) });
  assert.equal(res.shots[0]!.visualAssets[0]?.assetId, "pexels:3");
  const reasons = res.log[0]!.rejected.filter((r) => r.reason === "recent_cross_job").map((r) => r.id);
  assert.deepEqual(reasons.sort(), ["pexels:1", "pixabay:2"]);
});

test("a near-duplicate dHash of another shot's asset is rejected and the next candidate tried", async () => {
  const f = fakes(
    {
      "takeaway coffee cup": [cand("pexels", "1", "takeaway coffee cup")],
      "coffee to go": [cand("pixabay", "5", "takeaway coffee cup"), cand("pixabay", "6", "takeaway coffee cup lid")],
    },
    {},
    { "pexels:1": "ffffffffffffffff", "pixabay:5": "fffffffffffffff0", "pixabay:6": "0f0f0f0f0f0f0f0f" }
  );
  const c2 = concept("takeaway coffee cup", ["coffee to go"]);
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee()), shot(2, c2)] });
  assert.equal(res.shots[1]!.visualAssets[0]?.assetId, "pixabay:6");
  assert.match(res.log[1]!.rejected.find((r) => r.id === "pixabay:5")?.reason || "", /^near_duplicate_of:shot-1 \(hamming 4\)/);
  assert.deepEqual(f.downloads, ["pexels:1", "pixabay:5", "pixabay:6"]);
  assert.equal(res.report.nearDuplicatePairs.length, 0);
});

test("fallback is invoked when no candidates exist; skipStock skips search entirely", async () => {
  const f = fakes({});
  const called: string[] = [];
  const fb = async (s: ShotSpec): Promise<ShotAssetRef> => {
    called.push(s.shotId);
    return { assetId: `svg:${s.shotId}`, localPath: "/tmp/x.svg", provider: "local_svg", kind: "svg", metadataText: "takeaway coffee cup icon" };
  };
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee())], fallback: fb });
  assert.deepEqual(called, ["shot-1"]);
  assert.equal(res.shots[0]!.visualAssets[0]?.assetId, "svg:shot-1");
  assert.equal(res.log[0]!.source, "fallback");
  assert.deepEqual(res.log[0]!.queries, ["takeaway coffee cup", "coffee to go"]);

  const g = fakes({ "takeaway coffee cup": [cand("pexels", "1", "takeaway coffee cup")] });
  const res2 = await resolveShotAssets({ ...g.input, shots: [shot(1, coffee())], skipStock: true, fallback: fb });
  assert.equal(g.searches.length, 0);
  assert.equal(res2.log[0]!.source, "fallback");

  const h = fakes({});
  const res3 = await resolveShotAssets({ ...h.input, shots: [shot(1, coffee())] });
  assert.equal(res3.shots[0]!.visualAssets.length, 0);
  assert.equal(res3.shots[0]!.alignment?.method, "none");
  assert.equal(res3.log[0]!.source, "none");
});

test("low-confidence path keeps the scorer's uncertain alignment without upgrading it", async () => {
  const f = fakes({
    "takeaway coffee cup": [cand("pexels", "1", "office desk with laptop"), cand("pexels", "2", "paper cup on table")],
  });
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee())] });
  const s = res.shots[0]!;
  assert.equal(s.visualAssets[0]?.assetId, "pexels:2");
  assert.equal(s.alignment?.score, 1 / 3);
  assert.equal(s.alignment?.confidence, "low");
  assert.match(s.alignment?.note || "", /below acceptThreshold 0.35/);
  assert.equal(res.log[0]!.source, "stock_low_confidence");
  assert.deepEqual(res.log[0]!.queries, ["takeaway coffee cup", "coffee to go"]);

  const g = fakes({ "takeaway coffee cup": [cand("pexels", "1", "office desk with laptop")] });
  const res2 = await resolveShotAssets({ ...g.input, shots: [shot(1, coffee())] });
  assert.equal(res2.shots[0]!.alignment?.confidence, "uncertain");
  assert.equal(res2.shots[0]!.alignment?.score, 0);
});

test("a fallback beats below-threshold stock; low-confidence stock only when the fallback fails", async () => {
  const pool = { "takeaway coffee cup": [cand("pexels", "2", "paper cup on table")] };
  const ai: ShotAssetRef = { assetId: "pollinations:shot-1", localPath: "/tmp/ai.png", provider: "pollinations", kind: "ai_image", metadataText: "" };
  const f = fakes(pool);
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee())], fallback: async () => ai });
  assert.equal(res.log[0]!.source, "fallback");
  assert.equal(res.shots[0]!.visualAssets[0]?.assetId, "pollinations:shot-1");
  assert.match(res.shots[0]!.alignment?.note || "", /no stock above acceptThreshold/);
  assert.deepEqual(f.downloads, []);

  const g = fakes(pool);
  const res2 = await resolveShotAssets({ ...g.input, shots: [shot(1, coffee())], fallback: async () => null });
  assert.equal(res2.log[0]!.source, "stock_low_confidence");
  assert.equal(res2.shots[0]!.visualAssets[0]?.assetId, "pexels:2");
});

test("partially relevant stock beats a procedural plate; irrelevant stock does not", async () => {
  const plate: ShotAssetRef = { assetId: "procedural:shot-1", localPath: "", provider: "procedural_3d", kind: "procedural", metadataText: "" };
  const f = fakes({ "takeaway coffee cup": [cand("pexels", "2", "paper cup on table")] });
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee())], fallback: async () => plate });
  assert.equal(res.log[0]!.source, "stock_low_confidence");
  assert.equal(res.shots[0]!.visualAssets[0]?.assetId, "pexels:2");

  const g = fakes({ "takeaway coffee cup": [cand("pexels", "1", "office desk with laptop")] });
  const res2 = await resolveShotAssets({ ...g.input, shots: [shot(1, coffee())], fallback: async () => plate });
  assert.equal(res2.log[0]!.source, "fallback");
  assert.equal(res2.shots[0]!.visualAssets[0]?.kind, "procedural");
});

test("extreme landscape is skipped when a portrait-friendly alternative exists", async () => {
  const f = fakes({
    "takeaway coffee cup": [cand("pexels", "1", "takeaway coffee cup", 4000, 1500), cand("pexels", "2", "takeaway coffee cup", 1080, 1350)],
  });
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee())] });
  assert.equal(res.shots[0]!.visualAssets[0]?.assetId, "pexels:2");
  assert.match(res.log[0]!.rejected.find((r) => r.id === "pexels:1")?.reason || "", /^extreme_landscape/);

  const g = fakes({ "takeaway coffee cup": [cand("pexels", "1", "takeaway coffee cup", 4000, 1500)] });
  const res2 = await resolveShotAssets({ ...g.input, shots: [shot(1, coffee())] });
  assert.equal(res2.shots[0]!.visualAssets[0]?.assetId, "pexels:1");
});

test("search failures are logged and skipped; a download failure moves to the next candidate", async () => {
  const f = fakes({ "takeaway coffee cup": [cand("pixabay", "1", "takeaway coffee cup"), cand("pixabay", "2", "takeaway coffee cup")] });
  f.input.search!.pexels = async () => {
    throw new Error("Pexels search HTTP 500");
  };
  const baseDownload = f.input.download!;
  f.input.download = async (c, out) => {
    if (c.photoId === "1") throw new Error("Pixabay download HTTP 404");
    return baseDownload(c, out);
  };
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, coffee())] });
  assert.equal(res.shots[0]!.visualAssets[0]?.assetId, "pixabay:2");
  assert.equal(res.log[0]!.errors?.[0]?.provider, "pexels");
  assert.match(res.log[0]!.rejected.find((r) => r.id === "pixabay:1")?.reason || "", /^download_failed/);
});

test("network concurrency never exceeds the limit (and is clamped to 4)", async () => {
  for (const [requested, expectedMax] of [
    [2, 2],
    [10, 4],
  ] as const) {
    let inFlight = 0;
    let peak = 0;
    const slow = (p: "pexels" | "pixabay") => async (q: string) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight--;
      return [cand(p, `${p}-${q}`, `takeaway coffee cup ${q}`)];
    };
    const shots = Array.from({ length: 8 }, (_, i) => shot(i + 1, concept("takeaway coffee cup", [`q${i}`])));
    const res = await resolveShotAssets({
      shots,
      workDir: tmpDir(),
      scorer,
      concurrency: requested,
      search: { pexels: slow("pexels"), pixabay: slow("pixabay") },
      download: async (_c, out) => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight--;
        return { localPath: out, bytes: 1 };
      },
      hash: async () => null,
    });
    assert.ok(peak <= expectedMax, `peak ${peak} > ${expectedMax}`);
    assert.equal(peak, expectedMax, "searches should actually run in parallel up to the limit");
    assert.equal(res.report.uniqueAssets, 8);
  }
});

test("createLimiter hands slots off without exceeding max", async () => {
  const limit = createLimiter(3);
  let active = 0;
  let peak = 0;
  await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      limit(async () => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, i % 3));
        active--;
      })
    )
  );
  assert.equal(peak, 3);
});

test("report counts and the run log file reflect the resolved shots", async () => {
  const f = fakes(
    {
      "takeaway coffee cup": [cand("pexels", "1", "takeaway coffee cup"), cand("pexels", "2", "takeaway coffee cup")],
      "salary envelope": [cand("pixabay", "9", "salary envelope cash")],
    },
    {},
    { "pexels:1": "ffffffffffffffff", "pexels:2": "0000000000000000", "pixabay:9": "00000000ffffffff" }
  );
  const salary = concept("salary envelope", ["salary envelope"]);
  const shots = [
    shot(1, coffee(), { shotType: "wide", composition: "centered", cameraMovement: "push_in" }),
    shot(2, coffee(), { shotType: "close_up", composition: "centered", cameraMovement: "push_in", continuityReferences: ["shot-1"] }),
    shot(3, salary, { shotType: "medium", composition: "split", cameraMovement: "pan_left" }),
    shot(4, coffee(), { shotType: "medium", composition: "centered", cameraMovement: "static" }),
  ];
  const res = await resolveShotAssets({ ...f.input, shots });
  assert.deepEqual(
    res.shots.map((s) => s.visualAssets[0]?.assetId),
    ["pexels:1", "pexels:1", "pixabay:9", "pexels:2"]
  );
  assert.deepEqual(res.report, {
    uniqueAssets: 3,
    totalShots: 4,
    repeatedAssetRate: 0,
    intentionalReuse: 1,
    repeatedCompositions: 1,
    repeatedCameraMoves: 1,
    shotTypeVariety: 3 / 4,
    nearDuplicatePairs: [{ a: "shot-1", b: "shot-2", hamming: 0, intentional: true }],
  });
  const file = JSON.parse(fs.readFileSync(path.join(f.input.workDir, "shot_assets_log.json"), "utf8"));
  assert.equal(file.log.length, 4);
  assert.equal(file.acceptThreshold, 0.35);
  assert.deepEqual(file.report, res.report);
  // Input shots are not mutated.
  assert.equal(shots[0]!.visualAssets.length, 0);
});

test("maxQueriesPerShot bounds the queries tried", async () => {
  const f = fakes({});
  const c = concept("takeaway coffee cup", ["a", "b", "c", "d"]);
  const res = await resolveShotAssets({ ...f.input, shots: [shot(1, c)], maxQueriesPerShot: 2 });
  assert.deepEqual(res.log[0]!.queries, ["a", "b"]);
  const res2 = await resolveShotAssets({ ...f.input, shots: [shot(1, c)] });
  assert.deepEqual(res2.log[0]!.queries, ["a", "b", "c"]);
});

test("live Pexels/Pixabay retrieval for 'takeaway coffee cup'", { skip: process.env.RUN_LIVE_STOCK !== "1" }, async () => {
  const { pexelsSearchCandidates, isPexelsConfigured } = await import("../providers/adapters/pexelsAdapter.js");
  const { pixabaySearchCandidates, isPixabayConfigured } = await import("../providers/adapters/pixabayAdapter.js");
  const q = "takeaway coffee cup";
  const stats: Record<string, unknown> = {};
  if (isPexelsConfigured()) {
    const px = await pexelsSearchCandidates(q);
    stats.pexels = { candidates: px.length, withMetadata: px.filter((c) => c.metadataText).length, sample: px.slice(0, 3).map((c) => c.metadataText) };
  }
  if (isPixabayConfigured()) {
    const pb = await pixabaySearchCandidates(q);
    stats.pixabay = { candidates: pb.length, withMetadata: pb.filter((c) => c.metadataText).length, sample: pb.slice(0, 3).map((c) => c.metadataText) };
  }
  const workDir = tmpDir();
  const res = await resolveShotAssets({ shots: [shot(1, concept(q, [q], ["seeds", "bean", "beans"]))], workDir, scorer, concurrency: 2 });
  const a = res.shots[0]!.visualAssets[0];
  stats.resolved = { chosen: a?.assetId, score: res.shots[0]!.alignment?.score, confidence: res.shots[0]!.alignment?.confidence, dHash: a?.dHash, metadata: a?.metadataText, rejected: res.log[0]!.rejected.length, candidates: res.log[0]!.candidates };
  console.log("LIVE_STOCK", JSON.stringify(stats));
  assert.ok(a, "expected a resolved asset");
  assert.ok(fs.statSync(a.localPath).size > 1000);
  assert.match(a.dHash || "", /^[0-9a-f]{16}$/);
});
