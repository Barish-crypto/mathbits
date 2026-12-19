import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  applyFunnelToPostReady,
  createRevenueModeForTest,
  type FunnelCaptionPack,
} from "./revenueMode.js";

function tmpRevenueDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "m811-revenue-"));
}

describe("M811 Revenue Mode (funnel + SaaS)", () => {
  it("bootstraps free-plan credits and consumes one render credit", () => {
    const dir = tmpRevenueDir();
    const rm = createRevenueModeForTest(dir);
    const tenant = rm.getOrCreateTenant("t1");
    assert.equal(tenant.planId, "free");
    assert.equal(tenant.creditsRemaining, 30);

    const first = rm.consumeRenderCredit({ tenantId: "t1", jobId: "job_a" });
    assert.equal(first.ok, true);
    assert.equal(first.state.creditsRemaining, 29);
    assert.equal(first.state.creditsUsedThisPeriod, 1);

    const status = rm.getStatus("t1");
    assert.equal(status.mode, "funnel+saas");
    assert.equal(status.saas.liveChargesEnabled, false);
    assert.equal(status.saas.stripeConnected, false);
    assert.equal(status.ledger.saasCreditsConsumed, 1);
    assert.ok(status.honestLabel.toLowerCase().includes("stripe"));
    assert.match(status.honestLabel, /Local revenue ledger/i);
  });

  it("enforces credit exhaustion only when enforceCredits=true", () => {
    const dir = tmpRevenueDir();
    const rm = createRevenueModeForTest(dir);
    rm.updateConfig({ saas: { enforceCredits: true } });
    const tenantsPath = path.join(dir, "tenants.json");
    fs.writeFileSync(
      tenantsPath,
      JSON.stringify({
        tenants: {
          t2: {
            tenantId: "t2",
            planId: "free",
            creditsRemaining: 0,
            creditsUsedThisPeriod: 30,
            periodStartIso: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
      }),
      "utf8"
    );
    const blocked = rm.consumeRenderCredit({ tenantId: "t2", jobId: "job_b" });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.enforced, true);
    assert.match(String(blocked.error), /SAAS_CREDITS_EXHAUSTED/);
  });

  it("builds funnel caption pack and merges into post_ready copy", () => {
    const dir = tmpRevenueDir();
    const rm = createRevenueModeForTest(dir);
    rm.updateConfig({
      funnel: {
        enabled: true,
        productName: "STEM Pack Demo",
        productUrl: "https://gumroad.com/l/mathbits-demo",
        ctaVi: "Link trong bio 👇",
        ctaEn: "Link in bio 👇",
        bioHintVi: "Dán link vào bio",
        bioHintEn: "Paste link in bio",
        utmSource: "test_src",
      },
    });
    const pack = rm.buildFunnelCaptionPack("vi");
    assert.equal(pack.enabled, true);
    assert.equal(pack.productConfigured, true);
    assert.ok(pack.trackingUrl?.includes("utm_source=test_src"));
    assert.match(pack.captionSuffix, /Link trong bio/);

    const merged = applyFunnelToPostReady({
      captionBody: "Hook STEM.\n#MathBits #hocnhanh",
      hashtagLine: "#MathBits #hocnhanh",
      pack,
    });
    assert.match(merged.captionBody, /Link trong bio/);
    assert.match(merged.captionBody, /STEM Pack Demo/);
    assert.match(merged.hashtagLine, /#MathBitsPack/);
    assert.match(merged.hashtagLine, /#LinkInBio/);

    rm.recordFunnelImpression({ tenantId: "t3", jobId: "job_c", topic: "ISS Myth" });
    rm.recordFunnelSale({ tenantId: "t3", amountUsd: 9.0, note: "test sale" });
    const status = rm.getStatus("t3");
    assert.equal(status.ledger.funnelImpressions, 1);
    assert.equal(status.ledger.funnelSales, 1);
    assert.equal(status.ledger.funnelRevenueUsdRecorded, 9);
    assert.equal(status.funnel.productConfigured, true);
  });

  it("applyFunnelToPostReady is a no-op when funnel disabled", () => {
    const pack: FunnelCaptionPack = {
      enabled: false,
      productConfigured: false,
      productName: "x",
      productUrl: "",
      ctaLine: "cta",
      bioHint: "bio",
      trackingUrl: null,
      captionSuffix: "\ncta",
      hashtags: ["#Nope"],
    };
    const merged = applyFunnelToPostReady({
      captionBody: "Body\n#A",
      hashtagLine: "#A",
      pack,
    });
    assert.equal(merged.captionBody, "Body\n#A");
    assert.equal(merged.hashtagLine, "#A");
  });

  it("setTenantPlan upgrades credits locally without claiming Stripe charge", () => {
    const dir = tmpRevenueDir();
    const rm = createRevenueModeForTest(dir);
    const next = rm.setTenantPlan("t4", "starter");
    assert.equal(next.planId, "starter");
    assert.equal(next.creditsRemaining, 120);
    const ledger = rm.listLedger(20);
    const planEv = ledger.find((e) => e.kind === "saas_plan_change");
    assert.ok(planEv);
    assert.equal(planEv!.amountUsd, 19);
    assert.match(String(planEv!.note), /Stripe NOT charged/i);
  });
});
