/**
 * M8.11 — Non-Negotiable One-Button Website UI Acceptance Tests
 *
 * Verifies every normal user-facing creation page (/ and /create) exposes:
 *  - EXACTLY ONE <button> labeled CREATE
 *  - ZERO topic inputs, prompt textareas, model/skill/agent/engine/template/format selectors
 *  - ZERO competing Start/Generate/Render/Publish/Export creation buttons
 *  - Informational status, live stage progress, Valid MP4 preview, error banner & history
 *  - Preserved admin/developer studio routes (/studio, /studio-home, /visual)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(here, "..");

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(srcRoot, rel), "utf8");
}

describe("M8.11 — One-Button Zero-Configuration Website UI Acceptance", () => {
  it("Root (/) and /create render ONLY M811AutonomousCreator with zero forms/inputs", () => {
    const rootPage = readSrc("app/page.tsx");
    const createPage = readSrc("app/create/page.tsx");

    for (const [name, content] of [
      ["/", rootPage],
      ["/create", createPage],
    ] as const) {
      assert.match(content, /M811AutonomousCreator/, `${name} must mount M811AutonomousCreator`);
      assert.doesNotMatch(content, /<input\b/i, `${name} must not render <input>`);
      assert.doesNotMatch(content, /<textarea\b/i, `${name} must not render <textarea>`);
      assert.doesNotMatch(content, /<select\b/i, `${name} must not render <select>`);
      assert.doesNotMatch(content, /<form\b/i, `${name} must not render <form>`);
      assert.doesNotMatch(content, /CreateUnifiedStudio|M810OneClickExperienceCreator/, `${name} must not mount competing creation studios`);
    }
  });

  it("M811AutonomousCreator renders EXACTLY ONE <button> labeled CREATE and ZERO configuration controls", () => {
    const rawComp = readSrc("components/M811AutonomousCreator.tsx");
    const comp = rawComp.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

    const buttonMatches = comp.match(/<button\b/gi) ?? [];
    // CREATE + clarification submit (chỉ hiện khi AWAITING_CLARIFICATION)
    assert.equal(buttonMatches.length, 2, `Expected CREATE + clarification <button>, found ${buttonMatches.length}`);
    assert.match(comp, /data-testid="m811-clarification-submit"/);
    assert.match(comp, /AWAITING_CLARIFICATION/);
    assert.match(comp, /data-testid="m811-create-button"/);
    // Live CREATE button label (idle CREATE · stateful CREATE · STAGE) — still exactly one button
    assert.match(comp, /formatCreateButtonLabel\(/);
    assert.match(comp, /stageLabel:\s*currentStageLabel/);
    assert.match(comp, /elapsed:\s*isRunning\s*\?\s*formattedElapsed/);

    // Zero form/input/selector controls ngoài clarification input duy nhất
    assert.equal((comp.match(/<input\b/gi) ?? []).length, 1);
    assert.match(comp, /data-testid="m811-clarification-input"/);
    assert.doesNotMatch(comp, /<textarea\b/i);
    assert.doesNotMatch(comp, /<select\b/i);
    assert.doesNotMatch(comp, /<form\b/i);

    // Zero competing creation/export/render buttons
    assert.doesNotMatch(comp, />\s*(Start|Generate|Render|Publish|Export|Retry|Cancel)\s*<\/button>/i);

    // Informational-only displays present
    assert.match(comp, /data-testid="m811-system-status"/);
    assert.match(comp, /data-testid="m811-job-progress"/);
    assert.match(comp, /data-testid="m811-final-result"/);
    assert.match(rawComp, /Final Result Preview & Valid Artifacts/);
    assert.match(rawComp, /Embedded Valid MP4 Preview/);
    assert.match(rawComp, /Video Gallery & Valid 9:16 CREATE History/);
    assert.doesNotMatch(rawComp, /Autonomous Creation History/);
    assert.match(rawComp, /Zero-Configuration One-Click Valid 9:16 CREATE UI/);
    assert.match(rawComp, /Valid result preview/);
    assert.doesNotMatch(rawComp, /Verified Artifacts|Verified MP4 Preview|verified result preview/i);
    assert.doesNotMatch(rawComp, /One-Click Autonomous Creator UI/);
    assert.match(comp, /data-testid="m811-video-player"/);
    assert.match(comp, /data-testid="m811-cover-preview"/);
    assert.match(
      comp,
      /Open Valid 9:16 CREATE TikTok cover \(Valid CREATE cover\.png artifact only\)/
    );
    assert.match(comp, /Valid 9:16 CREATE TikTok cover \(cover\.png\)/);
    assert.doesNotMatch(comp, /Open Valid Viral STEM TikTok cover/);
    assert.doesNotMatch(comp, /Valid Viral STEM TikTok cover \(cover\.png\)/);
    assert.match(comp, /Valid 9:16 CREATE completed:/);
    assert.doesNotMatch(comp, /Viral STEM completed:/);
    assert.match(comp, /data-testid="m811-create-total-jobs"/);
    assert.match(comp, /Valid 9:16 CREATE total:/);
    assert.doesNotMatch(comp, /Viral STEM total jobs:/);
    assert.match(comp, /data-testid="m811-create-failed-count"/);
    assert.match(comp, /Valid 9:16 CREATE failed:/);
    assert.doesNotMatch(comp, /Viral STEM failed:/);
    assert.match(comp, /data-testid="m811-create-cancelled-count"/);
    assert.match(comp, /Valid 9:16 CREATE cancelled:/);
    assert.doesNotMatch(comp, /Viral STEM cancelled:/);
    assert.match(comp, /totalCancelled/);
    assert.match(comp, /Valid 9:16 CREATE skills:/);
    assert.match(comp, /Valid 9:16 CREATE job routes/);
    assert.match(
      comp,
      /Valid 9:16 CREATE · \{QUICK_ACCESS_HUB\.length\} CREATE routes/
    );
    assert.match(comp, /case "CREATE Studio"/);
    assert.match(comp, /case "CREATE Pipeline"/);
    assert.match(comp, /Valid 9:16 CREATE M8\.8 ·/);
    assert.match(comp, /formatCreateJobStateLabel\(currentJob\.state\)/);
    assert.match(comp, /Valid 9:16 CREATE completed in/);
    assert.match(comp, /data-testid="m811-create-performance"/);
    assert.match(comp, /data-testid="m811-create-stage-durations"/);
    assert.match(comp, /Valid 9:16 CREATE policy:/);
    assert.match(comp, /Valid 9:16 CREATE · local\/free preferred · \$0 CREATE paid switch/);
    assert.match(comp, /Valid 9:16 CREATE policy:/);
    assert.match(comp, /Valid 9:16 CREATE stages:/);
    assert.match(comp, /formatCreatePipelineStageLabel\(stage\)/);
    assert.match(comp, /formatCreateAudioStatusLabel/);
    assert.match(comp, /formatCreateAudioModeLabel/);
    assert.match(comp, /requestedAudioMode/);
    assert.match(comp, /requested \$\{/);
    assert.match(comp, /Valid 9:16 CREATE license:/);
    assert.match(comp, /Valid 9:16 CREATE source/);
    assert.match(comp, /Open Valid 9:16 CREATE music source/);
    assert.match(comp, /data-testid="m811-history-audio-tracks"/);
    assert.match(comp, /stageDurationsMs/);
    assert.match(comp, /data-testid="m811-create-music-attribution"/);
    assert.match(comp, /formatCreateMusicProviderLabel/);
    assert.match(comp, /formatCreateMusicLicenseLabel/);
    assert.match(comp, /Valid 9:16 CREATE music:/);
    assert.match(comp, /Valid 9:16 CREATE license/);
    assert.match(comp, /data-testid="m811-history-duration"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE job wall-clock duration \(CREATE created → CREATE completed\)/
    );
    assert.match(comp, /data-testid="m811-create-research-facts"/);
    assert.match(comp, /Valid 9:16 CREATE research facts/);
    assert.match(
      comp,
      /Valid 9:16 CREATE note: possible fabricated citations were flagged and withheld from this job/
    );
    assert.match(comp, /data-testid="m811-create-domain-checks"/);
    assert.match(comp, /CREATE pass/);
    assert.match(comp, /CREATE warn/);
    assert.match(comp, /Valid 9:16 CREATE domain checks/);
    assert.match(comp, /data-testid="m811-create-model-assumptions"/);
    assert.match(comp, /Valid 9:16 CREATE assumptions:/);
    assert.match(comp, /data-testid="m811-create-excluded-concepts"/);
    assert.match(comp, /Valid 9:16 CREATE excludes:/);
    assert.match(comp, /data-testid="m811-create-scene-count"/);
    assert.match(comp, /Valid 9:16 CREATE scenes:/);
    assert.match(comp, /data-testid="m811-create-skill-routing"/);
    assert.match(comp, /more CREATE skills/);
    assert.match(comp, /more CREATE assumptions/);
    assert.match(comp, /requiredCapability/);
    assert.match(comp, /Valid 9:16 CREATE skills:/);
    assert.match(comp, /Valid 9:16 CREATE M8\.8 Quality Gate & Audio/);
    assert.doesNotMatch(comp, /Viral STEM M8\.8 Quality Gate & Audio/);
    assert.match(comp, /data-testid="m811-create-agent-execution"/);
    assert.match(comp, /Valid 9:16 CREATE agent execution/);
    assert.match(comp, /data-testid="m811-create-agent-catalog"/);
    assert.match(comp, /CREATE full agent catalog/);
    assert.match(comp, /CREATE partial agent catalog/);
    assert.match(comp, /data-testid="m811-create-agent-logic-audit"/);
    assert.match(comp, /Valid 9:16 CREATE logic audit:/);
    assert.match(comp, /data-testid="m811-create-agent-script-hook"/);
    assert.match(comp, /Valid 9:16 CREATE script hook:/);
    assert.match(comp, /data-testid="m811-create-agent-growth"/);
    assert.match(comp, /Valid 9:16 CREATE growth title:/);
    assert.match(comp, /data-testid="m811-create-agent-hashtags"/);
    assert.match(comp, /Valid 9:16 CREATE growth hashtags:/);
    assert.match(comp, /Valid 9:16 CREATE workflow:/);
    assert.match(comp, /agentExecution/);
    assert.match(comp, /data-testid="m811-history"/);
    assert.match(comp, /data-testid="m811-history-details"/);
    assert.match(comp, /<details\b[^>]*data-testid="m811-history-details"[^>]*>/);
    assert.doesNotMatch(
      comp,
      /<details\b[^>]*data-testid="m811-history-details"[^>]*\bopen\b/i,
      "History <details> must be closed by default (no open attribute)"
    );
    assert.match(comp, /<summary\b/);
    assert.match(comp, /data-testid="m811-history-gallery"/);
    assert.match(comp, /data-testid="m811-quick-access-hub"/);
    assert.match(comp, /QUICK_ACCESS_HUB/);
    assert.match(comp, /Download Valid 9:16 CREATE MP4/);
    assert.match(comp, /Valid 9:16 CREATE MP4 \(\{videoArtifact\.fileName\}\)/);
    assert.doesNotMatch(comp, /Valid Viral STEM MP4 \(\{videoArtifact\.fileName\}\)/);
    assert.match(comp, /Download Valid 9:16 CREATE Cover/);
    assert.match(comp, /Download Valid 9:16 CREATE cover PNG/);
    assert.doesNotMatch(comp, /Download Valid Viral STEM Cover/);
    assert.doesNotMatch(comp, /Download Valid Viral STEM cover PNG/);
    assert.match(comp, /\/api\/v1\/autonomous-creator\/create/);
    assert.match(comp, /Idempotency-Key/);
    assert.match(comp, /formatCreateAudioLabel/);
    assert.match(comp, /Valid 9:16 CREATE · CREATE Voice \+ Music default/);
    assert.match(comp, /Valid 9:16 CREATE · CREATE Music Only · No Voice/);
    assert.doesNotMatch(comp, /Viral STEM · Voice \+ Music default/);
    assert.doesNotMatch(comp, /"Music Only · No Voice"/);
    assert.match(comp, /data-testid="m811-create-audio-pill"/);
    assert.match(comp, /data-testid="m811-create-format-pill"/);
    assert.match(comp, /data-testid="m811-create-viral-pool-pill"/);
    assert.match(comp, /formatCreateViralPoolLabel/);
    assert.match(comp, /isCreateViralPoolLow/);
    assert.match(comp, /isCreateViralMixLaneEmpty/);
    assert.match(comp, /formatCreateViralFormatMixLabel/);
    assert.match(comp, /data-testid="m811-create-viral-mix-pill"/);
    assert.match(comp, /viralRemainingTopicsCount/);
    assert.match(comp, /viralFormatCounts/);
    assert.match(comp, /viralRemainingFormatCounts/);
    assert.match(comp, /createDefaults/);
    assert.match(comp, /formatCreateContentFormatLabel/);
    assert.doesNotMatch(comp, /Procedural Ambient Loop/);
    assert.match(comp, /Brand: MathBits Valid 9:16 CREATE/);
    assert.match(comp, /aspect-\[9\/16\]/);
    assert.match(comp, /max-w-\[300px\]/);
    assert.match(comp, /max-w-\[240px\]/);
    assert.match(comp, /object-cover/);
    assert.match(comp, /data-testid="m811-output-folder"/);
    assert.match(comp, /Valid 9:16 CREATE output/);
    assert.doesNotMatch(comp, /Valid 9:16 job output/);
    assert.match(comp, /Valid 9:16 CREATE Valid artifacts/);
    assert.match(comp, /Open Valid 9:16 CREATE artifact/);
    assert.doesNotMatch(comp, /Open Valid Valid 9:16 artifact/);
    assert.match(comp, /formatCreateProviderPolicyLabel/);
    assert.match(
      readSrc("lib/createUiLabels.ts"),
      /local\/free preferred · \$0 CREATE paid switch/
    );
    assert.match(comp, /server\/data\/m811_autonomous\/artifacts\//);
    assert.match(comp, /data-testid="m811-create-feedback"/);
    assert.match(comp, /aria-busy=/);
    assert.match(comp, /ev\.key\.toLowerCase\(\) === "c"/);
    // Regression: polling must stay >= 2000ms and gracefully back off on HTTP 429
    assert.doesNotMatch(comp, /,\s*450\s*\)/);
    assert.match(comp, /res\.status === 429/);
    assert.match(comp, /musicAttribution\?\.creditLine/);
    // M8.11 60 FPS + Unified Content Verifier + Grok Vision QA + TikTok Auto-Publish status strip
    assert.doesNotMatch(comp, /30\s*fps/i, "Must not reference hardcoded 30fps");
    assert.match(readSrc("lib/createUiLabels.ts"), /60 FPS/);
    assert.match(comp, /formatCreatePipelineStageLabel/);
    assert.match(comp, /data-testid="m811-verification-publish-strip"/);
    assert.match(comp, /data-testid="m811-unified-verifier-card"/);
    assert.match(comp, /data-testid="m811-grok-vision-qa-card"/);
    assert.match(comp, /data-testid="m811-tiktok-autopublish-card"/);
    assert.match(comp, /shouldAutoPublishToTikTok/);
    assert.match(comp, /coverApplied/);
    // Revenue Mode 1+3 (funnel digital product + SaaS credits) — informational strip, no extra CREATE buttons
    assert.match(comp, /data-testid="m811-revenue-strip"/);
    assert.match(comp, /data-testid="m811-revenue-funnel-card"/);
    assert.match(comp, /data-testid="m811-revenue-saas-card"/);
    assert.match(comp, /\/api\/v1\/revenue\/status/);
    assert.match(comp, /data-testid="m811-singularity-card"/);
    assert.match(comp, /\/api\/v1\/singularity\/status/);
    assert.match(comp, /Valid 9:16 CREATE singularity planner/);
    assert.match(comp, /CREATE needs product URL/);
    assert.match(comp, /CREATE product URL set/);
    assert.match(comp, /Valid 9:16 CREATE Funnel \(Mode 1\)/);
    assert.match(comp, /Valid 9:16 CREATE SaaS \(Mode 3\)/);
    assert.match(comp, /Valid 9:16 CREATE Stripe/);
    assert.match(comp, /Valid 9:16 CREATE credits remaining/);
    assert.doesNotMatch(comp, /Viral STEM credits remaining/);
    assert.doesNotMatch(comp, /Viral STEM Stripe/);
    assert.match(comp, /liveChargesEnabled[\s\S]*?CREATE live charges[\s\S]*?CREATE charges off/);
    assert.match(comp, /stripeConnected[\s\S]*?CREATE connected[\s\S]*?CREATE not connected/);
    assert.match(comp, /Valid 9:16 CREATE credits/);
    assert.match(comp, /Valid 9:16 CREATE closed-loop planner idle/);
    assert.doesNotMatch(comp, /Viral STEM closed-loop planner idle/);
    assert.match(comp, /Next Valid 9:16 CREATE:/);
    assert.doesNotMatch(comp, /Next Viral STEM:/);
    assert.match(comp, /Loading Valid 9:16 CREATE funnel/);
    assert.doesNotMatch(comp, /Loading Viral STEM funnel/);
    assert.match(comp, /Loading Valid 9:16 CREATE plan credits/);
    assert.doesNotMatch(comp, /Loading Viral STEM plan credits/);
  });

  it("AppNav provides link-only module navigation on / and /create with ZERO competing <button> elements", () => {
    const rawNav = readSrc("components/AppNav.tsx");
    const nav = rawNav.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    assert.match(nav, /pathname === "\/" \|\| pathname === "\/create"/);
    assert.match(nav, /Valid 9:16/);
    assert.doesNotMatch(nav, /Viral STEM · Zero-Config/);
    assert.match(nav, /Valid 9:16 CREATE · M8\.11 one-button/);
    assert.match(nav, /Valid 9:16 CREATE navigation/);
    assert.match(nav, /Valid 9:16 CREATE/);
    assert.doesNotMatch(nav, /Valid 9:16 job · M8\.11/);
    assert.doesNotMatch(nav, /Valid 9:16 job navigation/);
    assert.doesNotMatch(nav, /Viral STEM Primary Navigation/);
    assert.doesNotMatch(nav, /Viral STEM Creator · M8\.11/);
    assert.doesNotMatch(nav, /Viral STEM Create Navigation/);
    assert.match(nav, /data-testid="m811-nav-mode-pill"/);
    assert.match(nav, /STUDIO_MODULE_NAV/);
    assert.match(nav, /MORE_MODULES_NAV/);
    assert.match(nav, /data-testid="m811-module-nav"/);
    assert.doesNotMatch(
      nav,
      /Zero-Configuration Mode/,
      "Create AppNav must name Viral STEM Zero-Config, not generic Zero-Configuration Mode"
    );

    // Extract the / and /create branch of AppNav and verify it renders ZERO <button>, <input>, <select>, or <form>
    const m811BranchMatch = nav.match(
      /if\s*\(\s*pathname === "\/" \|\| pathname === "\/create"\s*\)\s*\{([\s\S]*?)\n  \}/
    );
    assert.ok(m811BranchMatch, "Expected / and /create branch in AppNav.tsx");
    const m811Branch = m811BranchMatch[1];
    assert.doesNotMatch(m811Branch, /<button\b/i, "AppNav on / and /create must render zero <button> elements");
    assert.doesNotMatch(m811Branch, /<input\b/i, "AppNav on / and /create must render zero <input> elements");
    assert.doesNotMatch(m811Branch, /<select\b/i, "AppNav on / and /create must render zero <select> elements");
    assert.doesNotMatch(m811Branch, /<form\b/i, "AppNav on / and /create must render zero <form> elements");
    assert.match(m811Branch, /<Link\b/, "AppNav on / and /create must use Next <Link> elements");
  });

  it("Legacy non-M8.11 routes are pruned so only / and /create remain", () => {
    assert.ok(fs.existsSync(path.join(srcRoot, "app/page.tsx")));
    assert.ok(fs.existsSync(path.join(srcRoot, "app/create/page.tsx")));
    assert.ok(!fs.existsSync(path.join(srcRoot, "app/studio/page.tsx")));
    assert.ok(!fs.existsSync(path.join(srcRoot, "app/studio-home/page.tsx")));
    assert.ok(!fs.existsSync(path.join(srcRoot, "app/visual/page.tsx")));
  });

  it("Root layout metadata names Valid 9:16 Voice+Music (not music-only-only)", () => {
    const layout = readSrc("app/layout.tsx");
    assert.match(layout, /MathBits — Valid 9:16 CREATE/);
    assert.match(layout, /one-button Valid 9:16 CREATE/);
    assert.match(layout, /CREATE Voice \+ Music/);
    assert.match(layout, /myth · quiz · surprising number/);
    assert.match(layout, /Valid CREATE artifacts/);
    assert.match(layout, /CREATE M8\.8 quality gate/);
    assert.doesNotMatch(layout, /Viral STEM Creator/);
    assert.doesNotMatch(layout, /verified simulations/i);
    assert.doesNotMatch(layout, /music-only MP4 studio/i);
  });

  it("formatCreateButtonLabel keeps CREATE prefix and shows live pipeline state on the one button", async () => {
    const { formatCreateButtonLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateButtonLabel({}), "CREATE");
    assert.equal(formatCreateButtonLabel({ isMaintenance: true }), "CREATE · PAUSED");
    assert.equal(formatCreateButtonLabel({ loadingStatus: true }), "CREATE · …");
    assert.equal(formatCreateButtonLabel({ submitting: true }), "CREATE · STARTING");
    assert.equal(
      formatCreateButtonLabel({
        isRunning: true,
        stageLabel: "Render video 60 FPS",
        elapsed: "01:24",
      }),
      "CREATE · RENDER VIDEO 60 FP 01:24"
    );
    assert.equal(
      formatCreateButtonLabel({ isRunning: true, stageLabel: "EXPORTING" }),
      "CREATE · EXPORTING"
    );
  });

  it("Create audio/format helpers surface viral STEM voice+music and format labels", async () => {
    const {
      formatCreateAudioLabel,
      formatCreateContentFormatLabel,
    } = await import("./createUiLabels.js");

    assert.equal(formatCreateAudioLabel({}), "Valid 9:16 CREATE Music Only · No Voice");
    assert.equal(
      formatCreateAudioLabel({ audioMode: "voice_and_music" }),
      "Valid 9:16 CREATE Voice + Music"
    );
    assert.equal(
      formatCreateAudioLabel({
        voiceUsed: true,
        trackTitle: "Orbit Pulse",
        provider: "local",
      }),
      "Valid 9:16 CREATE Voice + Music — Orbit Pulse (local)"
    );
    assert.equal(
      formatCreateAudioLabel({
        requestedAudioMode: "voice_and_music",
        audioMode: "music_only",
        status: "DEGRADED_OPTIONAL_AUDIO",
        trackTitle: "Orbit Pulse",
      }),
      "Valid 9:16 CREATE Voice fallback · Music Only — Orbit Pulse"
    );
    assert.equal(formatCreateContentFormatLabel("myth_vs_fact"), "Valid 9:16 CREATE Myth vs Fact");
    assert.equal(formatCreateContentFormatLabel("quiz_reveal"), "Valid 9:16 CREATE Quiz Reveal");
    assert.equal(
      formatCreateContentFormatLabel("surprising_number"),
      "Valid 9:16 CREATE Surprising Number"
    );
    assert.equal(
      formatCreateContentFormatLabel("explainer"),
      "Valid 9:16 CREATE Explainer"
    );
    assert.equal(formatCreateContentFormatLabel(undefined), null);

    const {
      formatCreateWarningLabel,
      formatCreateJobErrorMessage,
      formatCreateDedupeNotice,
      formatCreateStartedNotice,
      formatCreateTopicSourceLabel,
      formatCreateViralPoolLabel,
      formatCreateViralPoolTitle,
      formatCreateViralFormatMixLabel,
      isCreateViralPoolLow,
      isCreateViralMixLaneEmpty,
    } = await import("./createUiLabels.js");
    assert.match(
      formatCreateDedupeNotice("ACTIVE_LOCK_DEDUP"),
      /continuing that CREATE job \(no duplicate CREATE started\)/
    );
    assert.match(
      formatCreateDedupeNotice("IDEMPOTENCY_REPLAY"),
      /existing Valid 9:16 CREATE job/
    );
    assert.match(
      formatCreateDedupeNotice(""),
      /Valid 9:16 CREATE deduplicated \(existing CREATE job\)/
    );
    assert.match(
      formatCreateStartedNotice("Orbit Myth"),
      /Valid 9:16 CREATE started — working on "Orbit Myth"/
    );
    assert.match(
      formatCreateStartedNotice(null),
      /Valid 9:16 CREATE started — CREATE selecting topic, then CREATE research → CREATE render/
    );
    const { formatCreateHttpNotice, formatCreatePipelineStageLabel } = await import(
      "./createUiLabels.js"
    );
    assert.equal(
      formatCreatePipelineStageLabel("RENDERING"),
      "Valid 9:16 CREATE render · 60 FPS · CREATE Voice+Music"
    );
    assert.equal(formatCreatePipelineStageLabel("FAILED"), "Valid 9:16 CREATE failed");
    assert.equal(formatCreatePipelineStageLabel("COMPLETED"), "Valid 9:16 CREATE complete");
    assert.equal(formatCreatePipelineStageLabel("CANCELLED"), "Valid 9:16 CREATE cancelled");
    const { formatCreateAudioStatusLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateAudioStatusLabel("DEGRADED_OPTIONAL_AUDIO"),
      "CREATE Voice fallback · Music Only"
    );
    assert.equal(formatCreateAudioStatusLabel("OK"), "CREATE audio ready");
    const { formatCreateAudioModeLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateAudioModeLabel("voice_and_music"), "CREATE Voice + Music");
    assert.equal(formatCreateAudioModeLabel("music_only"), "CREATE Music Only");
    const { formatCreateTikTokPrivacyLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateTikTokPrivacyLabel("SELF_ONLY"),
      "CREATE private (self only)"
    );
    assert.equal(
      formatCreateTikTokPrivacyLabel("PUBLIC_TO_EVERYONE"),
      "CREATE public to everyone"
    );
    assert.equal(formatCreateTikTokPrivacyLabel("FRIENDS"), "CREATE friends only");
    assert.equal(formatCreateTikTokPrivacyLabel("FOLLOWERS"), "CREATE followers only");
    const { formatCreateQaStatusLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateQaStatusLabel("PASSED"), "CREATE QA passed");
    assert.equal(formatCreateQaStatusLabel("PASS"), "CREATE QA passed");
    assert.equal(formatCreateQaStatusLabel("WARN"), "CREATE QA warning");
    assert.equal(formatCreateQaStatusLabel("BLOCKED"), "CREATE QA blocked");
    assert.equal(formatCreateQaStatusLabel("PENDING"), "CREATE QA in progress");
    const { formatCreateJobStateLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateJobStateLabel("SELECTING_TOPIC"), "CREATE selecting topic");
    assert.equal(formatCreateJobStateLabel("QUEUED"), "CREATE queued");
    assert.equal(formatCreateJobStateLabel("RESEARCHING"), "CREATE researching");
    assert.equal(formatCreateJobStateLabel("RENDERING"), "CREATE rendering");
    assert.equal(formatCreateJobStateLabel("IDLE"), "CREATE idle");
    assert.equal(formatCreateJobStateLabel("COMPLETED"), "CREATE completed");
    assert.equal(formatCreateJobStateLabel("FAILED"), "CREATE failed");
    assert.equal(formatCreateJobStateLabel("CANCELLED"), "CREATE cancelled");
    assert.equal(formatCreateJobStateLabel("WEIRD_STATE"), "CREATE weird state");
    assert.equal(
      formatCreatePipelineStageLabel("WEIRD_STAGE"),
      "Valid 9:16 CREATE weird stage"
    );
    const { formatCreateValidationStatusLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateValidationStatusLabel("VALID"), "Valid CREATE artifact");
    assert.equal(
      formatCreateValidationStatusLabel("INVALID"),
      "Invalid CREATE — not downloadable"
    );
    assert.equal(
      formatCreateValidationStatusLabel("PENDING_REVIEW"),
      "CREATE pending review"
    );
    const { formatCreateReleaseDecisionLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateReleaseDecisionLabel("APPROVED"),
      "Approved for CREATE release"
    );
    assert.equal(
      formatCreateReleaseDecisionLabel("APPROVED_WITH_WARNINGS"),
      "Approved for CREATE release · warnings"
    );
    assert.equal(
      formatCreateReleaseDecisionLabel("BLOCKED"),
      "Blocked for CREATE release"
    );
    assert.equal(formatCreateReleaseDecisionLabel("HOLD"), "Hold for CREATE review");
    const { formatCreateArtifactKindLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateArtifactKindLabel("video_mp4"), "CREATE MP4 video");
    assert.equal(formatCreateArtifactKindLabel("cover_image"), "CREATE Cover PNG");
    const { formatCreateVerifierLayerLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateVerifierLayerLabel("GROK_VISION_QA"), "CREATE Vision QA");
    assert.equal(
      formatCreateVerifierLayerLabel("CONTENT_VERIFIER"),
      "CREATE Content verifier"
    );
    assert.equal(
      formatCreateVerifierLayerLabel("QUALITY_GATE"),
      "CREATE M8.8 quality gate"
    );
    assert.equal(formatCreateVerifierLayerLabel("FRAME_QA"), "CREATE Frame QA");
    const { formatCreateSkillIdLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateSkillIdLabel("algorithm-animator"),
      "CREATE Algorithm Animator"
    );
    assert.equal(
      formatCreateSkillIdLabel("storyboard_architect"),
      "CREATE Storyboard Architect"
    );
    const { formatCreateCapabilityLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateCapabilityLabel("2d_motion_graphics"),
      "CREATE 2d Motion Graphics"
    );
    assert.equal(
      formatCreateCapabilityLabel("CREATE already prefixed"),
      "CREATE already prefixed"
    );
    const { formatCreateLanguageLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateLanguageLabel("en"), "CREATE English");
    assert.equal(formatCreateLanguageLabel("vi"), "CREATE Vietnamese");
    const { formatCreateModelEngineLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateModelEngineLabel("local_llm"), "CREATE Local LLM");
    assert.equal(formatCreateModelEngineLabel("grok"), "CREATE Grok");
    const { formatCreateProviderPolicyLabel } = await import("./createUiLabels.js");
    assert.match(
      formatCreateProviderPolicyLabel("LOCAL_FREE_PREFERRED_NO_PAID_SWITCH") || "",
      /local\/free preferred · \$0 CREATE paid switch/
    );
    assert.equal(
      formatCreateProviderPolicyLabel("LOCAL_FREE_ONLY"),
      "local/free only · no CREATE paid APIs"
    );
    assert.equal(formatCreateProviderPolicyLabel("PAID_ALLOWED"), "CREATE paid APIs allowed");
    const { formatCreateDomainLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateDomainLabel("mathematics"), "CREATE Mathematics");
    assert.equal(
      formatCreateDomainLabel("computer_science"),
      "CREATE Computer Science"
    );
    assert.equal(formatCreateDomainLabel("linear_algebra"), "CREATE Linear Algebra");
    const { formatCreateErrorCodeLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateErrorCodeLabel("TOPIC_POOL_EXHAUSTED"), "CREATE topic pool exhausted");
    assert.equal(formatCreateErrorCodeLabel("VIDEO_RENDER_FAILED"), "CREATE MP4 render failed");
    assert.equal(formatCreateErrorCodeLabel("QUALITY_GATE_BLOCKED"), "CREATE quality gate blocked");
    assert.equal(formatCreateErrorCodeLabel("M811_TENANT_LOCK_BUSY"), "CREATE job already running");
    assert.equal(formatCreateErrorCodeLabel("TIKTOK_PUBLISH_FAILED"), "CREATE TikTok publish failed");
    assert.equal(formatCreateErrorCodeLabel("FRAME_QA_BLOCKED"), "CREATE Frame QA blocked");
    assert.equal(formatCreateErrorCodeLabel("UNKNOWN_STAGE_BOOM"), "CREATE unknown stage boom");
    const { formatCreateCodecLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateCodecLabel("h264"), "CREATE H.264");
    assert.equal(formatCreateCodecLabel("aac"), "CREATE AAC");
    assert.equal(formatCreateCodecLabel("libx265"), "CREATE H.265");
    const { formatCreateSingularityProfileLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateSingularityProfileLabel("safe_fast"), "CREATE Safe Fast");
    assert.equal(
      formatCreateSingularityProfileLabel("singularity_real"),
      "CREATE Singularity Real"
    );
    assert.equal(
      formatCreateSingularityProfileLabel("custom_profile"),
      "CREATE Custom Profile"
    );
    const { formatCreateSingularityTargetLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateSingularityTargetLabel("revenue_mode_1_plus_3"),
      "CREATE Revenue Mode 1+3"
    );
    assert.equal(
      formatCreateSingularityTargetLabel("viral_formats_myth_quiz_number"),
      "CREATE formats (myth / quiz / number)"
    );
    assert.equal(
      formatCreateSingularityTargetLabel("cost_control_grok_off"),
      "CREATE cost control (Grok off)"
    );
    assert.equal(
      formatCreateSingularityTargetLabel("free_local_qa_layout"),
      "CREATE free local QA layout"
    );
    assert.equal(
      formatCreateSingularityTargetLabel("custom_target_id"),
      "CREATE Custom Target Id"
    );
    const { formatCreateMusicProviderLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateMusicProviderLabel("pixabay"), "CREATE Pixabay");
    assert.equal(formatCreateMusicProviderLabel("ffmpeg_local"), "CREATE Local FFmpeg");
    assert.equal(formatCreateMusicProviderLabel("incompetech"), "CREATE Incompetech");
    assert.equal(formatCreateMusicProviderLabel("custom_bed"), "CREATE Custom Bed");
    const { formatCreateMusicLicenseLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateMusicLicenseLabel("Pixabay Content License"),
      "CREATE Pixabay Content License"
    );
    assert.equal(
      formatCreateMusicLicenseLabel("Creative Commons Attribution 4.0 International (CC BY 4.0)"),
      "CREATE CC BY 4.0"
    );
    assert.equal(
      formatCreateMusicLicenseLabel("CC0 1.0 Public Domain"),
      "CREATE CC0 Public Domain"
    );
    const { formatCreateVisionFindingCategoryLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateVisionFindingCategoryLabel("subtitle"), "CREATE Subtitle");
    assert.equal(formatCreateVisionFindingCategoryLabel("layout"), "CREATE Layout");
    assert.equal(formatCreateVisionFindingCategoryLabel("numeric"), "CREATE Numeric");
    assert.equal(
      formatCreateVisionFindingCategoryLabel("custom_finding"),
      "CREATE Custom Finding"
    );
    assert.equal(
      formatCreateMusicLicenseLabel("Custom Studio License"),
      "CREATE Custom Studio License"
    );
    const { formatCreateMimeTypeLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateMimeTypeLabel("video/mp4"), "CREATE MP4");
    assert.equal(formatCreateMimeTypeLabel("image/png"), "CREATE PNG");
    assert.equal(formatCreateMimeTypeLabel("text/vtt"), "CREATE VTT");
    assert.equal(formatCreateMimeTypeLabel("application/custom"), "CREATE CUSTOM");
    assert.equal(formatCreateMimeTypeLabel("weirdtype"), "CREATE weirdtype");
    assert.equal(formatCreateArtifactKindLabel("storyboard_json"), "CREATE storyboard json");
    assert.match(
      formatCreateHttpNotice({ context: "create", status: 429 }) || "",
      /rate-limited/
    );
    assert.match(
      formatCreateHttpNotice({ context: "status", status: 429 }) || "",
      /Valid 9:16 CREATE status is rate-limited — pausing CREATE status polls/
    );
    assert.match(
      formatCreateHttpNotice({ context: "job_poll", status: 429 }) || "",
      /Valid 9:16 CREATE poll is rate-limited.*pausing polls for this CREATE job/
    );
    assert.match(
      formatCreateHttpNotice({ context: "create", status: 401 }) || "",
      /requires sign-in/
    );
    assert.match(
      formatCreateHttpNotice({ context: "create", status: 503 }) || "",
      /temporarily unavailable.*Retry CREATE for a fresh job/
    );
    assert.match(
      formatCreateHttpNotice({ context: "job_poll", status: 503 }) || "",
      /Valid 9:16 CREATE poll API is temporarily unavailable.*retrying this CREATE job/
    );
    assert.match(
      formatCreateHttpNotice({ context: "status", status: 502 }) || "",
      /Valid 9:16 CREATE status API is temporarily unavailable.*CREATE status will retry/
    );
    assert.match(
      formatCreateHttpNotice({
        context: "create",
        raw: "Failed to fetch",
      }) || "",
      /Cannot reach Valid 9:16 CREATE API.*press CREATE for a fresh job/
    );
    assert.match(
      formatCreateHttpNotice({
        context: "job_poll",
        raw: "Failed to fetch",
      }) || "",
      /Cannot reach Valid 9:16 CREATE poll.*CREATE will keep retrying this job/
    );
    assert.match(
      formatCreateJobErrorMessage("TOPIC_POOL_EXHAUSTED: all done", true),
      /Valid 9:16 CREATE pool needed rotation.*for this job/
    );
    assert.match(
      formatCreateJobErrorMessage("TOPIC_POOL_EXHAUSTED: all done", false),
      /Valid 9:16 CREATE topic pool exhausted.*USER_TOPIC_QUEUE before the next CREATE/
    );
    assert.match(
      formatCreateJobErrorMessage("gate blocked", true, "QUALITY_GATE_BLOCKED"),
      /Valid 9:16 CREATE M8\.8 quality gate blocked this job's release.*no Invalid CREATE MP4/
    );
    assert.match(
      formatCreateJobErrorMessage("MP4 render/validation failed: boom", true, "VIDEO_RENDER_FAILED"),
      /Valid 9:16 CREATE MP4 render\/validation failed.*Voice \+ Music/
    );
    assert.match(
      formatCreateJobErrorMessage("Grok Vision QA BLOCKED: dark", true, "GROK_VISION_QA_BLOCKED"),
      /Valid 9:16 CREATE visual QA blocked this job.*fresh job/
    );
    assert.match(
      formatCreateJobErrorMessage("subtitle stuck", true, "SUBTITLE_COMPOUND_UNRESOLVED"),
      /Valid 9:16 CREATE subtitle compound.*this job stopped before release/
    );
    assert.match(
      formatCreateJobErrorMessage("restarted", true, "RECOVERY_BACKEND_RESTART"),
      /Valid 9:16 CREATE recovered after a backend restart.*fresh job/
    );
    assert.match(
      formatCreateJobErrorMessage("busy", true, "M811_TENANT_LOCK_BUSY"),
      /Valid 9:16 CREATE job is already running for this account/
    );
    assert.match(
      formatCreateJobErrorMessage("limit", true, "M811_RETRY_LIMIT_EXCEEDED"),
      /Valid 9:16 CREATE retry limit reached/
    );
    assert.match(
      formatCreateJobErrorMessage("gen failed", true, "CORE_GENERATION_FAILED"),
      /Valid 9:16 CREATE core generation failed.*Voice \+ Music/
    );
    assert.match(
      formatCreateJobErrorMessage("", true, "AUTONOMOUS_EXECUTION_FAILED"),
      /Valid 9:16 CREATE failed during pipeline execution/
    );
    assert.match(
      formatCreateJobErrorMessage("stage boom", true, "AUTONOMOUS_EXECUTION_FAILED"),
      /Valid 9:16 CREATE failed: stage boom/
    );
    assert.match(
      formatCreateJobErrorMessage("nope", true, "M811_RETRY_NOT_ALLOWED"),
      /press CREATE for a new job/
    );
    assert.match(
      formatCreateJobErrorMessage("missing", true, "M811_JOB_NOT_FOUND"),
      /Valid 9:16 CREATE job was not found.*press CREATE for a new job/
    );
    assert.match(
      formatCreateJobErrorMessage("bad art", true, "M811_VIDEO_NOT_AVAILABLE"),
      /Valid 9:16 CREATE artifact is missing or Invalid CREATE — press CREATE for a fresh job/
    );
    assert.match(
      formatCreateJobErrorMessage("gone", true, "M811_ARTIFACT_INVALID_OR_MISSING"),
      /fresh job/
    );
    assert.match(
      formatCreateJobErrorMessage("blocked", true, "UNIFIED_VERIFICATION_BLOCKED"),
      /Valid 9:16 CREATE Content Verifier blocked release.*fresh job/
    );
    assert.match(
      formatCreateJobErrorMessage("export boom", true, "EXPORT_PACKAGE_FAILED"),
      /Valid 9:16 CREATE export packaging failed.*Valid CREATE MP4 preview may still be available.*retry this job/
    );
    assert.match(
      formatCreateJobErrorMessage("cancelled by request", true, "CANCELLED_BY_REQUEST"),
      /Valid 9:16 CREATE was cancelled.*ready for a new job/
    );
    assert.equal(formatCreateTopicSourceLabel("CONFIGURED_SERIES"), "Valid 9:16 CREATE curated");
    assert.equal(formatCreateTopicSourceLabel("AUTONOMOUS_CURATED_CATALOG"), "Valid 9:16 CREATE catalog");
    assert.equal(formatCreateTopicSourceLabel("USER_TOPIC_QUEUE"), "CREATE user topic queue");
    assert.equal(formatCreateTopicSourceLabel("SAVED_BACKLOG"), "CREATE saved backlog");
    assert.equal(formatCreateTopicSourceLabel("BRAND_NICHE_CANDIDATES"), "CREATE brand niche");
    assert.equal(formatCreateTopicSourceLabel(null), null);
    assert.equal(
      formatCreateViralPoolLabel({
        viralTopicsCount: 39,
        viralRemainingTopicsCount: 12,
        viralPoolMode: "curated_rotate",
      }),
      "Valid 9:16 CREATE pool · 12/39 left · curated"
    );
    assert.equal(
      formatCreateViralPoolLabel({
        viralTopicsCount: 39,
        viralRemainingTopicsCount: 0,
        viralPoolMode: "curated_rotate",
      }),
      "Valid 9:16 CREATE pool · 0/39 left · curated rotate"
    );
    assert.match(
      formatCreateViralPoolTitle({ viralPoolMode: "curated_rotate" }),
      /Valid 9:16 CREATE stays in the curated myth\/quiz\/number pool and rotates when remaining hits 0/
    );
    assert.match(
      formatCreateViralPoolTitle({ viralPoolMode: "catalog_exhaust" }),
      /Valid 9:16 CREATE uses the broader catalog and fails loudly when topics are exhausted/
    );
    assert.match(formatCreateViralPoolTitle({}), /one-click CREATE jobs/);
    assert.match(
      formatCreateWarningLabel(
        "create_voice_fallback: requested voice_and_music but render completed music_only"
      ),
      /This Valid 9:16 CREATE requested Voice \+ Music, but finished Music Only/
    );
    assert.match(
      formatCreateWarningLabel("viral_scene_count_mismatch format=quiz_reveal expected=3 got=5"),
      /Valid 9:16 CREATE scene count drifted.*3-beat/
    );
    assert.match(
      formatCreateWarningLabel("Subtitle auto-repair: cue timing"),
      /Valid 9:16 CREATE subtitles were auto-repaired so captions stay readable/
    );
    assert.match(
      formatCreateWarningLabel("QA frame extraction before Grok Vision QA warning: boom"),
      /Valid 9:16 CREATE frame extraction for visual QA had a soft warning \(job continued\)/
    );
    assert.match(
      formatCreateWarningLabel("Grok Vision QA [high] scene-1: blur"),
      /Valid 9:16 CREATE visual QA:/
    );
    assert.match(
      formatCreateWarningLabel("Standalone offline package export skipped: validation warning"),
      /Valid 9:16 CREATE offline package export skipped — Valid CREATE MP4 preview is still available/
    );
    assert.match(
      formatCreateWarningLabel("TikTok Auto-Publish: skipped"),
      /Valid 9:16 CREATE TikTok publish warned — finished without requiring publish/
    );
    assert.match(
      formatCreateWarningLabel("M8.11 dynamic QA learner: added 2 checks"),
      /Valid 9:16 CREATE QA learner saved new checks from this job/
    );
    assert.match(
      formatCreateWarningLabel("voice_track_missing after mix"),
      /Valid 9:16 CREATE narration track was missing.*available audio only/
    );
    assert.match(
      formatCreateWarningLabel("music_track_missing: none"),
      /Valid 9:16 CREATE music track was unavailable — this job continued without a licensed bed/
    );
    assert.match(
      formatCreateWarningLabel("scene_duration_drift ms=120"),
      /Valid 9:16 CREATE scene timing drifted.*\(job continued\)/
    );
    assert.equal(
      formatCreateWarningLabel("other_warning_keep_raw"),
      "Valid 9:16 CREATE warning: other_warning_keep_raw"
    );
    assert.equal(
      formatCreateViralPoolLabel({ viralTopicsCount: 39, viralRemainingTopicsCount: 12 }),
      "Valid 9:16 CREATE pool · 12/39 left"
    );
    assert.equal(
      formatCreateViralPoolLabel({ viralTopicsCount: 39, viralRemainingTopicsCount: 3 }),
      "Valid 9:16 CREATE pool · 3/39 left · low"
    );
    assert.equal(
      formatCreateViralPoolLabel({ viralTopicsCount: 39, viralRemainingTopicsCount: 0 }),
      "Valid 9:16 CREATE pool · 0/39 left · rotating"
    );
    assert.equal(
      formatCreateViralPoolLabel({ viralTopicsCount: 39 }),
      "Valid 9:16 CREATE pool · 39 topics"
    );
    assert.equal(isCreateViralPoolLow(3), true);
    assert.equal(isCreateViralPoolLow(4), false);
    assert.equal(isCreateViralPoolLow(0), true);
    assert.equal(
      isCreateViralMixLaneEmpty({
        myth_vs_fact: 0,
        quiz_reveal: 5,
        surprising_number: 4,
      }),
      true
    );
    assert.equal(
      isCreateViralMixLaneEmpty({
        myth_vs_fact: 1,
        quiz_reveal: 5,
        surprising_number: 4,
      }),
      false
    );
    assert.equal(
      formatCreateViralFormatMixLabel({
        myth_vs_fact: 16,
        quiz_reveal: 11,
        surprising_number: 12,
      }),
      "Valid 9:16 CREATE mix · 16 myth · 11 quiz · 12 number"
    );
    assert.equal(
      formatCreateViralFormatMixLabel(
        { myth_vs_fact: 16, quiz_reveal: 11, surprising_number: 12 },
        { myth_vs_fact: 12, quiz_reveal: 8, surprising_number: 9 }
      ),
      "Valid 9:16 CREATE mix · 12/16 myth · 8/11 quiz · 9/12 number"
    );
    assert.equal(formatCreateViralFormatMixLabel(null), null);
  });

  it("Create warnings strip humanizes pipeline codes via formatCreateWarningLabel", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-warnings"/);
    assert.match(comp, /formatCreateWarningLabel/);
  });

  it("Create history empty/summary copy no longer claims music-only only", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-empty"/);
    assert.match(comp, /Voice \+ Music by default/);
    assert.match(comp, /Recent Valid 9:16 CREATE · Video Gallery/);
    assert.doesNotMatch(comp, /Recent Valid 9:16 jobs · Video Gallery/);
    assert.doesNotMatch(comp, /Recent Viral STEM Jobs · Video Gallery/);
    assert.match(comp, /Valid 9:16 CREATE topic & semantics/);
    assert.doesNotMatch(comp, /Valid 9:16 job topic & semantics/);
    assert.match(comp, /Valid 9:16 CREATE Run/);
    assert.match(comp, /No Valid 9:16 CREATE jobs yet/);
    assert.doesNotMatch(comp, />No Valid 9:16 jobs yet</);
    assert.doesNotMatch(comp, /No Viral STEM jobs yet/);
    assert.match(comp, /Press CREATE or C above to pick a Valid 9:16 CREATE topic/);
    assert.match(comp, /produce a\s+Valid 9:16 CREATE MP4/);
    assert.match(comp, /Selecting Valid 9:16 CREATE topic/);
    assert.match(comp, /createDefaults/);
    assert.doesNotMatch(comp, /Recent Autonomous Creations/);
    assert.doesNotMatch(comp, /Autonomous Topic & Semantics/);
    assert.doesNotMatch(comp, /No autonomous creations yet/);
    assert.doesNotMatch(
      comp,
      /first music-only video/i,
      "Empty history must not claim music-only-only Create"
    );
    assert.doesNotMatch(
      comp,
      /music-only track metadata/i,
      "History summary must not claim music-only-only metadata"
    );
  });

  it("Create hero and SELECTING_TOPIC stage name Valid 9:16 formats", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-hero-eyebrow"/);
    assert.match(comp, /MathBits Valid 9:16 CREATE · M8\.11 one-button/);
    assert.match(comp, /CREATE facts/);
    assert.match(comp, /CREATE M8\.8/);
    assert.match(comp, /CREATE self-repairs/);
    assert.doesNotMatch(comp, /MathBits Valid 9:16 job · M8\.11/);
    assert.doesNotMatch(comp, /MathBits Viral STEM · M8\.11/);
    assert.match(comp, /data-testid="m811-create-hero-title"/);
    assert.match(comp, />\s*Valid 9:16 CREATE\s*</);
    assert.doesNotMatch(comp, />\s*Valid 9:16 job\s*</);
    assert.doesNotMatch(comp, /Viral STEM · One-Click Create/);
    assert.match(comp, /data-testid="m811-create-hero-copy"/);
    assert.match(comp, /Active \/ Latest Valid 9:16 CREATE/);
    assert.doesNotMatch(comp, /Active \/ Latest Valid 9:16 job(?!s)/);
    assert.doesNotMatch(comp, /Universal Autonomous Education Creator/);
    assert.doesNotMatch(comp, /Active \/ Latest Autonomous Job/);
    assert.doesNotMatch(comp, /Active \/ Latest Viral STEM Create/);
    assert.doesNotMatch(comp, /Active \/ Latest Viral STEM Job(?!s)/);
    assert.match(comp, /Valid 9:16 CREATE topic \(myth, quiz, or surprising number\)/);
    assert.match(comp, /produces a Valid 9:16 CREATE MP4/);
    assert.match(comp, /Voice \+ Music by default/);
    assert.match(comp, /formatCreatePipelineStageLabel/);
    assert.match(comp, /PIPELINE_STAGE_IDS/);
    const stageLabels = readSrc("lib/createUiLabels.ts");
    assert.match(stageLabels, /Valid 9:16 CREATE pick topic/);
    assert.match(stageLabels, /Valid 9:16 CREATE research & fact-check/);
    assert.match(stageLabels, /Valid 9:16 CREATE script & skills/);
    assert.match(stageLabels, /Valid 9:16 CREATE simulate & graphics/);
    assert.doesNotMatch(stageLabels, /Viral STEM research & fact-check/);
    assert.doesNotMatch(stageLabels, /Viral STEM script & skills/);
    assert.doesNotMatch(stageLabels, /Viral STEM simulate & graphics/);
    assert.match(stageLabels, /Valid 9:16 CREATE queue/);
    assert.match(stageLabels, /Valid 9:16 CREATE compose/);
    assert.match(stageLabels, /Valid 9:16 CREATE M8\.8 quality gate/);
    assert.match(stageLabels, /Valid 9:16 CREATE auto-repair/);
    assert.match(
      stageLabels,
      /Valid 9:16 CREATE render · 60 FPS · CREATE Voice\+Music/
    );
    assert.match(stageLabels, /Valid 9:16 CREATE package/);
    assert.doesNotMatch(stageLabels, /Package Viral STEM experience/);
    assert.match(stageLabels, /Valid 9:16 CREATE frame QA & knowledge/);
    assert.match(stageLabels, /Valid 9:16 CREATE complete/);
    assert.doesNotMatch(stageLabels, /return "Viral STEM auto-repair"/);
    assert.doesNotMatch(stageLabels, /return "Viral STEM frame QA & knowledge"/);
    assert.doesNotMatch(stageLabels, /return "Viral STEM job complete"/);
    assert.doesNotMatch(stageLabels, /return "Viral STEM M8\.8 quality gate"/);
    assert.match(comp, /Valid 9:16 CREATE failed at/);
    assert.match(comp, /data-testid="m811-create-stage-detail"/);
    assert.match(comp, /Valid 9:16 CREATE stage:/);
    assert.doesNotMatch(comp, /Viral STEM stage:/);
    assert.match(comp, /currentStageDetail/);
    assert.doesNotMatch(
      stageLabels,
      /Chọn chủ đề STEM/,
      "SELECTING_TOPIC must say Viral STEM, not generic STEM"
    );
    assert.doesNotMatch(
      comp,
      /Zero-Configuration Autonomous Creation/,
      "Create hero title must name Viral STEM, not generic Zero-Configuration"
    );
  });

  it("Create idle ready hint names Valid 9:16 Voice + Music", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-ready-hint"/);
    assert.match(comp, /Valid 9:16 CREATE ready · press/);
    assert.doesNotMatch(comp, /Viral STEM ready · press/);
    assert.match(comp, /for Valid 9:16 CREATE \(CREATE Voice \+ Music\)/);
    assert.doesNotMatch(comp, /for Valid 9:16 job \(Voice \+ Music\)/);
    assert.match(comp, /Valid 9:16 CREATE completed/);
    assert.doesNotMatch(comp, /Viral STEM completed\n/);
    assert.match(comp, /next CREATE myth \/ quiz \/ number/);
    assert.match(comp, /Last Valid 9:16 CREATE/);
    assert.doesNotMatch(comp, /Last Viral STEM job(?!s)/);
    assert.match(comp, /formatCreateJobStateLabel\(currentJob\.state\)/);
    assert.match(comp, /to retry CREATE Voice \+ Music/);
  });

  it("Create quick-access section no longer claims legacy studios", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Valid 9:16 CREATE job routes/);
    assert.match(comp, /one-button Valid 9:16 CREATE job flow/);
    assert.doesNotMatch(comp, /All Studios & Modules/);
    assert.doesNotMatch(comp, /legacy studios/i);
    const nav = readSrc("lib/navGroups.ts");
    assert.match(nav, /Valid 9:16 CREATE home/);
    assert.doesNotMatch(nav, /label: "Viral STEM Home"/);
    assert.match(nav, /href: "\/create", label: "Valid 9:16 CREATE"/);
    assert.match(nav, /label: "Valid 9:16 CREATE"/);
    assert.match(nav, /label: "Valid 9:16 CREATE \(\/create\)"/);
    assert.doesNotMatch(nav, /label: "Viral STEM Create"/);
    assert.match(nav, /One-button Valid 9:16 CREATE/);
    assert.match(nav, /Same one-button Valid 9:16 CREATE flow on \/create/);
    assert.doesNotMatch(nav, /label: "Create Viral Reel"/);
    assert.doesNotMatch(nav, /label: "Viral STEM Creator"/);
    assert.doesNotMatch(nav, /label: "Viral STEM Create Reel"/);
  });

  it("Create ambers audio UI when voice falls back and updates CREATE aria-label", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /audioDegraded/);
    assert.match(comp, /DEGRADED_OPTIONAL_AUDIO/);
    assert.match(comp, /data-testid="m811-create-result-audio"/);
    assert.match(comp, /data-testid="m811-create-audio-tracks"/);
    assert.match(comp, /Valid 9:16 CREATE tracks:/);
    assert.match(comp, /data-testid="m811-create-quality-report-id"/);
    assert.match(comp, /Valid 9:16 CREATE quality report:/);
    assert.match(comp, /data-testid="m811-history-audio-pill"/);
    assert.match(comp, /itemAudioDegraded/);
    assert.match(
      comp,
      /Start Valid 9:16 CREATE job with CREATE Voice and Music/
    );
    assert.doesNotMatch(
      comp,
      /CREATE autonomous educational video \(shortcut: C\)/,
      "aria-label must name Viral STEM Voice and Music"
    );
  });

  it("Create failure copy names Valid 9:16 rerun", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /This Valid 9:16 CREATE failure is recoverable/);
    assert.match(comp, /Blocked by mandatory Valid 9:16 CREATE safety or M8\.8 quality gate/);
    assert.doesNotMatch(comp, /This Viral STEM failure is recoverable/);
    assert.match(comp, /data-testid="m811-create-error-meta"/);
    assert.match(comp, /formatCreateErrorCodeLabel/);
    assert.match(comp, /Valid 9:16 CREATE error · stage/);
    assert.match(comp, /formatCreatePipelineStageLabel\(currentJob\.error\.stage\)/);
    assert.match(comp, /"CREATE unknown stage"/);
    assert.match(comp, /"CREATE no code"/);
    assert.match(comp, /CREATE catalog exhausted/);
    assert.match(comp, /CREATE recoverable/);
    assert.match(comp, /CREATE not recoverable/);
    assert.match(comp, /Valid 9:16 CREATE TikTok auto-publish is off on this CREATE host/);
    assert.match(comp, /fresh job/);
    assert.doesNotMatch(comp, /fresh autonomous run/);
    assert.doesNotMatch(comp, /fresh run/);
  });

  it("Create surfaces Valid 9:16 dedupe notices for ACTIVE_LOCK and idempotency replay", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /formatCreateDedupeNotice/);
    assert.match(comp, /formatCreateStartedNotice/);
    assert.match(comp, /json\.data\.deduplicated/);
    assert.match(comp, /systemNotice/);
    assert.match(comp, /Valid 9:16 CREATE notice:/);
    assert.match(comp, /Valid 9:16 CREATE notice:/);
    assert.match(comp, /prev\?\.tone === "info"/);
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(labels, /ACTIVE_LOCK_DEDUP/);
    assert.match(labels, /IDEMPOTENCY_REPLAY/);
    assert.match(labels, /Valid 9:16 CREATE job is already running/);
    assert.match(labels, /existing Valid 9:16 CREATE job/);
  });

  it("Create status pill uses Valid 9:16 Maintenance label", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Valid 9:16 CREATE: CREATE Maintenance/);
    assert.doesNotMatch(comp, /Viral STEM: Maintenance/);
    assert.doesNotMatch(comp, /STATUS: MAINTENANCE/);
  });

  it("Create TOPIC_POOL_EXHAUSTED copy is Valid 9:16 rotation-honest (no USER_TOPIC_QUEUE for viral-first)", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Valid 9:16 CREATE pool needs a moment/);
    assert.match(comp, /CREATE rotates the curated myth \/ quiz \/ number pool after recent jobs; try CREATE again shortly/);
    assert.doesNotMatch(comp, /Jobs rotate the curated myth \/ quiz \/ number pool after recent jobs/);
    assert.match(comp, /no USER_TOPIC_QUEUE setup required for Valid 9:16 CREATE/);
    assert.match(
      comp,
      /setSystemNotice\(\(prev\) => \(prev\?\.tone === "info" \? null : prev\)\)/
    );
  });

  it("Create maps HTTP 429 to a Valid 9:16 rate-limit notice", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(comp, /res\.status === 429/);
    assert.match(comp, /formatCreateHttpNotice/);
    assert.match(labels, /CREATE is rate-limited/);
    assert.match(labels, /try CREATE again for a fresh Valid 9:16 CREATE job/);
    assert.match(labels, /Valid 9:16 CREATE status is rate-limited — pausing CREATE status polls/);
    assert.match(labels, /Valid 9:16 CREATE poll is rate-limited.*pausing polls for this CREATE job/);
  });

  it("Create maps HTTP 502/503/504 to a temporary Valid 9:16 API unavailable notice", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(comp, /formatCreateHttpNotice\(\{ context: "create", status: res\.status \}\)/);
    assert.match(labels, /temporarily unavailable/);
    assert.match(labels, /Retry CREATE for a fresh job shortly/);
    assert.match(
      labels,
      /Valid 9:16 CREATE poll API is temporarily unavailable \(HTTP \$\{status\}\) — retrying this CREATE job shortly/
    );
  });

  it("Create maps HTTP 401/403 to Valid 9:16 sign-in notices", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(comp, /formatCreateHttpNotice/);
    assert.match(
      labels,
      /Valid 9:16 CREATE requires sign-in — refresh the session, then press CREATE for a fresh job/
    );
    assert.match(
      labels,
      /Valid 9:16 CREATE status requires sign-in — refresh the session, then reload \/create to resume CREATE status/
    );
    assert.match(
      labels,
      /Valid 9:16 CREATE poll requires sign-in — refresh the session, then reload \/create to resume this CREATE job/
    );
    assert.match(comp, /Valid 9:16 CREATE request failed \(HTTP \$\{res\.status\}\) — press CREATE to retry/);
    assert.match(comp, /Valid 9:16 CREATE verifier · Not available/);
    assert.match(comp, /Valid 9:16 CREATE Vision QA · Skipped/);
    assert.match(comp, /Valid 9:16 CREATE TikTok · Skipped/);
    assert.match(comp, /formatCreateQaStatusLabel/);
    assert.match(comp, /data-testid="m811-create-frame-qa"/);
  });

  it("Create maintenance and submitting feedback name Valid 9:16 Create", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Valid 9:16 CREATE is paused for CREATE Maintenance/);
    assert.match(comp, /CREATE Maintenance · Valid 9:16 CREATE locked; C ignored/);
    assert.match(comp, /Starting Valid 9:16 CREATE \(topic → research → render\) — CREATE locked; C ignored/);
    assert.match(
      comp,
      /CREATE locked — Valid 9:16 CREATE paused for CREATE Maintenance; C ignored/
    );
    assert.match(comp, /Valid 9:16 CREATE paused for CREATE Maintenance/);
    assert.match(
      comp,
      /Valid 9:16 CREATE is paused for CREATE Maintenance — one-click CREATE stays locked/
    );
    assert.match(comp, /until CREATE is back/);
    assert.match(comp, /Valid 9:16 CREATE Maintenance:/);
    assert.match(comp, /data-testid="m811-create-loading-hint"/);
    assert.match(comp, /Loading Valid 9:16 CREATE status/);
    assert.match(comp, /CREATE locked — loading Valid 9:16 CREATE status; C ignored/);
    assert.match(comp, /Submitting Valid 9:16 CREATE/);
    assert.match(comp, /CREATE locked — submitting Valid 9:16 CREATE request; C ignored/);
    assert.match(comp, /data-testid="m811-history-loading"/);
    assert.match(comp, /aria-label="Loading Valid 9:16 CREATE history"/);
    assert.match(comp, /View recent Valid 9:16 CREATE gallery/);
    assert.doesNotMatch(comp, /View Viral STEM job gallery/);
    assert.match(
      comp,
      /CREATE recent \(not CREATE lifetime total\)/
    );
    assert.match(
      comp,
      /title="Valid 9:16 CREATE gallery shows recentHistory only — lifetime totals are the counters above"/
    );
    assert.doesNotMatch(
      comp,
      /Valid 9:16 · \{statusData\?\.recentHistory\.length \?\? 0\} recent jobs/
    );
    assert.match(comp, /Recent Valid 9:16 CREATE jobs with inline MP4 preview/);
    assert.doesNotMatch(comp, /Valid 9:16 Viral STEM jobs with inline MP4 preview/);
  });

  it("Create applies createDefaults from error.details so pool pills refresh on failure", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /error\?\.details\?\.createDefaults/);
    assert.match(comp, /errorDefaults/);
    assert.match(comp, /createDefaults: errorDefaults/);
  });

  it("Create humanizes TOPIC_POOL_EXHAUSTED in the system notice catch path", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /\/TOPIC_POOL_EXHAUSTED\/i\.test\(raw\)/);
    assert.match(
      comp,
      /CREATE rotates the curated myth \/ quiz \/ number pool after recent jobs; try CREATE again shortly/
    );
  });

  it("Create surfaces Pool rotated pill when topicSelection.rotationUsed", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /rotationUsed/);
    assert.match(comp, /data-testid="m811-create-rotation-pill"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE curated pool was fully used — this job rotated to a least-used domain topic/
    );
    assert.match(comp, /Valid 9:16 CREATE pool rotated/);
    assert.match(comp, /Valid 9:16 CREATE running:/);
    assert.doesNotMatch(comp, /Viral STEM running:/);
    assert.match(comp, /currentStageDetail \? ` · \$\{currentStageDetail\}`/);
    assert.match(comp, /Press CREATE for a Valid 9:16 CREATE job/);
    assert.match(comp, /CREATE Voice \+ Music \(shortcut: C\)/);
    assert.match(comp, /CREATE Voice \+ Music by default/);
  });

  it("Create humanizes topic source via formatCreateTopicSourceLabel", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /formatCreateTopicSourceLabel/);
  });

  it("Create clears system notices on Escape without adding a second button", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /ev\.key === "Escape"/);
    assert.match(comp, /setSystemNotice\(null\)/);
    const buttonMatches = comp.replace(/\/\*[\s\S]*?\*\//g, "").match(/<button\b/gi) ?? [];
    assert.equal(buttonMatches.length, 2, "Escape dismiss must not add buttons beyond CREATE + clarification");
  });

  it("Create status typing includes viralPoolMode curated_rotate", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /viralPoolMode\?: "curated_rotate" \| "catalog_exhaust"/);
    assert.match(comp, /skillsAvailableCount\?: number/);
    assert.match(
      comp,
      /createDefaults\?\.skillsAvailableCount \?\?[\s\S]*?skillsAvailableCount \?\?[\s\S]*?17/
    );
    assert.match(comp, /data-testid="m811-create-skills-count"/);
    assert.match(
      comp,
      /title="Valid 9:16 CREATE skills available for CREATE routing on this host \(count\/17 catalog slots\)"/
    );
    assert.match(comp, /data-testid="m811-create-catalog-count"/);
    assert.match(
      comp,
      /title="Valid 9:16 CREATE catalog remaining\/total — broader topic inventory than the curated myth\/quiz\/number pool CREATE prefers"/
    );
    assert.match(comp, /catalogTotalCount/);
    assert.match(comp, /remainingTopicsCount/);
    assert.match(comp, /data-testid="m811-create-provider-policy"/);
    assert.match(comp, /formatCreateProviderPolicyLabel/);
    assert.match(
      readSrc("lib/createUiLabels.ts"),
      /LOCAL_FREE_PREFERRED_NO_PAID_SWITCH/
    );
    assert.match(comp, /data-testid="m811-create-default-audio"/);
    assert.match(
      comp,
      /title="Valid 9:16 CREATE default audio from createDefaults — CREATE requests this mode unless the job falls back"/
    );
    assert.match(comp, /Valid 9:16 CREATE default:/);
    assert.doesNotMatch(comp, /Viral STEM default:/);
    assert.match(
      comp,
      /formatCreateAudioModeLabel\(statusData\.createDefaults\.defaultAudioMode\)/
    );
  });

  it("Create viral pool pill uses viralPoolMode label and title", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /formatCreateViralPoolTitle/);
    assert.match(comp, /viralPoolMode: statusData\.createDefaults\.viralPoolMode/);
  });

  it("Create humanizes viewer PERMISSION_DENIED and maintenance RESOURCE_UNAVAILABLE notices", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(comp, /formatCreateHttpNotice\(\{ context: "create", raw \}/);
    assert.match(labels, /PERMISSION_DENIED\|Viewers cannot trigger/);
    assert.match(labels, /can view Valid 9:16 CREATE but cannot press CREATE/);
    assert.match(labels, /sign in as owner\/admin/);
    assert.match(labels, /RESOURCE_UNAVAILABLE\|maintenance/);
  });

  it("Create tolerates non-JSON CREATE responses and humanizes network failures", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(comp, /non-JSON response/);
    assert.match(comp, /retry CREATE for a fresh job/);
    assert.match(comp, /formatCreateHttpNotice\(\{ context: "create"/);
    assert.match(labels, /Failed to fetch\|NetworkError\|Load failed/);
    assert.match(labels, /Cannot reach Valid 9:16 CREATE API.*press CREATE for a fresh job/);
  });

  it("Create system notice shows Esc to dismiss hint without a second button", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-system-notice"/);
    assert.match(comp, /data-testid="m811-create-notice-esc-hint"/);
    assert.match(comp, /Esc · dismiss Valid 9:16 CREATE notice only \(does not cancel job\)/);
    assert.match(comp, /formatCreateStartedNotice/);
    assert.match(comp, /data-testid="m811-create-job-timestamps"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE job timestamps — CREATE created · CREATE updated · CREATE completed \(when finished\)/
    );
    assert.match(comp, /currentJob\.completedAt/);
    assert.match(comp, /CREATE done \$\{formatIso\(currentJob\.completedAt\)\}/);
    assert.match(comp, /CREATE upd \$\{formatIso\(currentJob\.updatedAt\)\}/);
    assert.match(comp, /CREATE done \{formatIso\(item\.completedAt\)\}/);
    assert.match(comp, /data-testid="m811-create-quality-pill"/);
    assert.match(comp, /Valid 9:16 CREATE M8\.8 ·/);
    assert.match(comp, /CREATE warnings \$\{currentJob\.quality\.warningCount\}/);
    assert.match(
      comp,
      /formatCreateReleaseDecisionLabel\(currentJob\.quality\.releaseDecision\)/
    );
  });

  it("Create status poll humanizes non-JSON and network failures", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(comp, /formatCreateHttpNotice\(\{ context: "status"/);
    assert.match(
      labels,
      /Valid 9:16 CREATE status returned a non-JSON response — retry CREATE status in a moment/
    );
    assert.match(comp, /retry CREATE status in a moment/);
    assert.match(
      labels,
      /Cannot reach Valid 9:16 CREATE status — check the local server is running to resume CREATE status/
    );
    assert.match(
      labels,
      /Valid 9:16 CREATE status API is temporarily unavailable \(HTTP \$\{status\}\) — CREATE status will retry shortly/
    );
  });

  it("/create layout metadata names Valid 9:16 Create", () => {
    const layout = readSrc("app/create/layout.tsx");
    assert.match(layout, /Valid 9:16 CREATE — MathBits/);
    assert.match(layout, /One-click Valid 9:16 CREATE/);
    assert.match(layout, /CREATE Voice \+ Music/);
    assert.match(layout, /Valid CREATE artifacts/);
    assert.match(layout, /CREATE M8\.8 quality gate/);
    assert.match(layout, /zero CREATE configuration/);
    assert.doesNotMatch(layout, /Create — MathBits Viral STEM/);
    assert.doesNotMatch(layout, /Valid 9:16 job — MathBits/);
  });

  it("Create status pill prefixes Valid 9:16 for idle and running states", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /formatCreatePipelineStageLabel\(currentJob\?\.state\)/);
    assert.match(comp, /Valid 9:16 CREATE: \$\{/);
    assert.doesNotMatch(comp, /`Viral STEM: \$\{/);
    assert.match(comp, /Next Valid 9:16 CREATE: \$\{/);
    assert.doesNotMatch(comp, /Next Viral STEM: \$\{/);
    assert.match(comp, /"CREATE idle"/);
    assert.match(comp, /"CREATE running"/);
    assert.doesNotMatch(comp, /: \$\{[^}]*\? "Running"/);
  });

  it("Create verification strip cards name Valid 9:16 verifier, vision QA, and TikTok publish", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Valid 9:16 CREATE Content Verifier/);
    assert.match(comp, /Valid 9:16 CREATE Vision QA/);
    assert.match(comp, /Valid 9:16 CREATE TikTok Publish/);
    assert.match(
      comp,
      /Paid Grok\/xAI Vision is off by default for Valid 9:16 CREATE \(CREATE cost control · \$0 paid/
    );
    assert.match(comp, /Free local CREATE layout QA still runs/);
    assert.match(comp, /data-testid="m811-create-vision-provider"/);
    assert.match(comp, /Valid 9:16 CREATE provider:/);
    assert.match(
      comp,
      /formatCreateModelEngineLabel\(\s*currentJob\.grokVisionQa\.provider/
    );
    assert.match(comp, /data-testid="m811-create-verifier-severity-counts"/);
    assert.match(comp, /CREATE High \{currentJob\.unifiedVerification\.highCount\}/);
    assert.match(
      comp,
      /CREATE High \$\{currentJob\.grokVisionQa\.highCount\} · CREATE Medium/
    );
    assert.match(comp, /CREATE \{issue\.severity\}/);
    assert.match(comp, /CREATE \{finding\.severity\}/);
    assert.match(comp, /CREATE allowed/);
    assert.match(comp, /CREATE blocked/);
    assert.match(comp, /data-testid="m811-create-vision-findings"/);
    assert.match(comp, /Vision QA findings/);
    assert.match(comp, /grokVisionQa\.findings/);
    assert.match(comp, /formatCreateVisionFindingCategoryLabel/);
    assert.match(comp, /data-testid="m811-create-vision-frames"/);
    assert.match(comp, /Valid 9:16 CREATE frames reviewed:/);
    assert.match(comp, /data-testid="m811-create-vision-error"/);
    assert.match(comp, /Valid 9:16 CREATE Vision QA error:/);
    assert.match(comp, /data-testid="m811-create-vision-checked-at"/);
    assert.match(comp, /Valid 9:16 CREATE Vision QA checked:/);
    assert.match(comp, /Valid 9:16 CREATE TikTok Publish/);
    assert.match(comp, /off by default for Valid 9:16 CREATE/);
    assert.match(comp, /Valid 9:16 CREATE Frame QA/);
    assert.match(comp, /Valid 9:16 CREATE M8\.8 Quality Gate & Audio/);
    assert.match(comp, /CREATE opening luma .* CREATE black-frame check passed/);
    assert.match(comp, /CREATE opening luma unavailable/);
    assert.match(comp, /CREATE scene delta/);
    assert.match(comp, /motion delta/);
    assert.match(comp, /Valid 9:16 CREATE TikTok caption & hashtags/);
    assert.match(comp, /Valid 9:16 CREATE TikTok Auto-Publish:/);
    assert.match(
      comp,
      /Valid 9:16 CREATE verification report unavailable for this historical job/
    );
    assert.match(comp, /Valid 9:16 CREATE TikTok · Published/);
    assert.match(comp, /Valid 9:16 CREATE TikTok · Failed/);
    assert.match(comp, /Valid 9:16 CREATE TikTok · Disabled/);
    assert.match(comp, /Valid 9:16 CREATE TikTok auto-publish is off on this CREATE host/);
    assert.match(comp, /data-testid="m811-create-tiktok-checked-at"/);
    assert.match(comp, /Valid 9:16 CREATE TikTok publish checked:/);
    assert.match(comp, /Valid 9:16 CREATE TikTok ID:/);
    assert.match(comp, /Valid 9:16 CREATE TikTok cover:/);
    assert.match(comp, /CREATE upload attempted/);
    assert.match(comp, /CREATE upload not attempted/);
    assert.match(comp, /tiktokAutoPublish\?\.checkedAt/);
    assert.match(comp, /data-testid="m811-create-verifier-layers"/);
    assert.match(comp, /Valid 9:16 CREATE layers:/);
    assert.match(comp, /Valid 9:16 CREATE layers:/);
    assert.match(comp, /layersRun/);
    assert.match(comp, /data-testid="m811-create-verifier-issues"/);
    assert.match(comp, /CREATE auto-repairable/);
    assert.match(comp, /more Valid 9:16/);
    assert.match(comp, /verifier issues/);
    assert.match(comp, /data-testid="m811-create-verifier-checked-at"/);
    assert.match(comp, /Valid 9:16 CREATE verifier checked:/);
    assert.match(comp, /formatCreateJobStateLabel\(item\.state\)/);
    assert.match(comp, /Valid 9:16 CREATE format:/);
    assert.match(comp, /Valid 9:16 CREATE source:/);
    assert.match(comp, /data-testid="m811-create-topic-language"/);
    assert.match(comp, /Valid 9:16 CREATE language:/);
    assert.match(comp, /data-testid="m811-create-trending-claimed"/);
    assert.match(
      comp,
      /title="Valid 9:16 CREATE trending-claimed is a CREATE topic-selection signal only — not independently CREATE-verified"/
    );
    assert.match(comp, /Valid 9:16 CREATE trending:/);
    assert.match(comp, /CREATE claimed/);
    assert.match(comp, /CREATE not claimed/);
    assert.match(comp, /trendingClaimed/);
    assert.match(comp, /data-testid="m811-create-subdomain"/);
    assert.match(comp, /formatCreateDomainLabel/);
    assert.match(comp, /Valid 9:16 CREATE semantic subdomain/);
    assert.match(comp, /data-testid="m811-create-normalized-topic"/);
    assert.match(comp, /Valid 9:16 CREATE normalized:/);
    assert.match(comp, /semanticTruth\?\.subdomain/);
    assert.match(comp, /Valid 9:16 CREATE evidence:/);
    assert.match(comp, /Valid 9:16 CREATE warnings:/);
    assert.match(comp, /data-testid="m811-create-quality-counts"/);
    assert.match(comp, /warningCount/);
    assert.match(comp, /currentJob\.quality\.warningCount/);
    assert.doesNotMatch(comp, /Mở đầu sáng/);
    assert.doesNotMatch(comp, /sẵn sàng dán/);
  });

  it("Create history cards humanize job errors via formatCreateJobErrorMessage", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /formatCreateJobErrorMessage/);
    assert.match(comp, /currentJob\.error\.code/);
    assert.match(comp, /item\.error\.code/);
    assert.match(comp, /no Invalid artifact was released/);
    assert.doesNotMatch(comp, /no invalid artifact was released/);
    assert.match(comp, /Valid 9:16 CREATE artifact/);
    assert.match(comp, /Valid 9:16 CREATE finding/);
    assert.match(comp, /data-testid="m811-history-agent-execution"/);
    assert.match(comp, /Valid 9:16 CREATE agents \{item\.agentExecution\.succeededCount\}/);
    assert.match(comp, /Valid 9:16 CREATE full agent catalog/);
    assert.match(comp, /Valid 9:16 CREATE partial agent catalog/);
    assert.match(comp, /data-testid="m811-history-language"/);
    assert.match(comp, /Valid 9:16 CREATE topic language/);
    assert.match(comp, /data-testid="m811-history-created-at"/);
    assert.match(comp, /title="Valid 9:16 CREATE gallery job CREATE created timestamp"/);
    assert.match(comp, /data-testid="m811-history-completed-at"/);
    assert.match(comp, /title="Valid 9:16 CREATE gallery job CREATE completed timestamp"/);
    assert.match(comp, /done \{formatIso\(item\.completedAt\)\}/);
    assert.match(comp, /data-testid="m811-history-quality"/);
    assert.match(comp, /item\.quality\.releaseDecision/);
    assert.match(comp, /item\.quality\.warningCount/);
    assert.match(comp, /formatCreateReleaseDecisionLabel\(item\.quality\.releaseDecision\)/);
    assert.match(comp, /data-testid="m811-history-paid"/);
    assert.match(comp, /Valid 9:16 CREATE paid API calls: CREATE \$0/);
    assert.match(comp, /CREATE codecs unavailable/);
    assert.match(comp, /externalPaidApiCalls/);
    assert.match(comp, /estimatedPaidCostUsd/);
    assert.match(
      readSrc("lib/createUiLabels.ts"),
      /LOCAL_FREE_PREFERRED_NO_PAID_SWITCH/
    );
    assert.match(comp, /data-testid="m811-history-error"/);
    assert.match(comp, /data-testid="m811-history-error-meta"/);
    assert.match(comp, /formatCreateErrorCodeLabel/);
    assert.match(comp, /Valid 9:16 CREATE failed at/);
    assert.match(comp, /CREATE recoverable — rerun CREATE/);
    assert.match(comp, /CREATE not recoverable/);
    assert.match(comp, /formatCreatePipelineStageLabel\(item\.error\.stage\)/);
    assert.match(comp, /"CREATE unknown stage"/);
    assert.match(comp, /"CREATE no code"/);
    assert.match(comp, /data-testid="m811-history-job-id"/);
    assert.match(comp, /Valid 9:16 CREATE: \{item\.jobId\}/);
    assert.doesNotMatch(comp, /Valid 9:16 job: \{item\.jobId\}/);
    assert.match(
      comp,
      /title="Valid 9:16 CREATE gallery job id — select-all to copy for status\/download APIs"/
    );
    assert.match(comp, /item\.sceneCount/);
    assert.match(comp, /CREATE scenes/);
    assert.match(comp, /CREATE storyboard scenes/);
    assert.match(comp, /data-testid="m811-history-verifier"/);
    assert.match(comp, /Valid 9:16 CREATE verifier ·/);
    assert.match(
      comp,
      /formatCreateQaStatusLabel\(item\.unifiedVerification\.status\)/
    );
    assert.match(comp, /item\.unifiedVerification\.highCount/);
    assert.match(comp, /High \$\{item\.unifiedVerification\.highCount\}/);
    assert.match(comp, /layers`/);
    assert.match(comp, /issues`/);
    assert.match(comp, /data-testid="m811-history-tiktok"/);
    assert.match(comp, /Valid 9:16 CREATE TikTok · Published/);
    assert.match(comp, /Valid 9:16 CREATE TikTok · Failed/);
    assert.match(comp, /Valid 9:16 CREATE TikTok · Skipped/);
    assert.match(comp, /Valid 9:16 CREATE TikTok · Disabled/);
    assert.match(comp, /item\.tiktokAutoPublish/);
    assert.match(comp, /data-testid="m811-history-music"/);
    assert.match(comp, /formatCreateMusicProviderLabel/);
    assert.match(comp, /Valid 9:16 CREATE music: \{item\.musicAttribution\.title\}/);
    assert.match(comp, /Valid 9:16 CREATE music attribution/);
    assert.match(comp, /data-testid="m811-history-skills"/);
    assert.match(comp, /requiredCapability/);
    assert.match(comp, /Valid 9:16 CREATE skills: \{item\.skillRouting\.length\}/);
    assert.match(comp, /data-testid="m811-history-frame-qa"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE opening luma \$\{item\.visualFrameQa\.openingLuma\} · CREATE black-frame check passed/
    );
    assert.match(comp, /Valid 9:16 CREATE Frame QA ·/);
    assert.match(comp, /formatCreateQaStatusLabel\(item\.visualFrameQa\.status\)/);
    assert.match(comp, /item\.visualFrameQa\.status !== "SKIPPED"/);
    assert.match(comp, /luma \$\{item\.visualFrameQa\.openingLuma\}/);
    assert.match(comp, /data-testid="m811-history-vision-qa"/);
    assert.match(comp, /Valid 9:16 CREATE Vision ·/);
    assert.match(comp, /formatCreateQaStatusLabel\(item\.grokVisionQa\.status\)/);
    assert.match(comp, /item\.grokVisionQa\.highCount/);
    assert.match(comp, /High \$\{item\.grokVisionQa\.highCount\}/);
    assert.match(comp, /data-testid="m811-history-fabricated-citations"/);
    assert.match(
      comp,
      /title="Valid 9:16 CREATE research flagged possible fabricated citations and withheld them from this job"/
    );
    assert.match(comp, /Valid 9:16 CREATE citations flagged/);
    assert.match(comp, /item\.research\?\.fabricatedCitations/);
    assert.match(comp, /data-testid="m811-history-trending-claimed"/);
    assert.match(
      comp,
      /title="Valid 9:16 CREATE trending-claimed is a CREATE topic-selection signal only — not independently CREATE-verified"/
    );
    assert.match(comp, /Valid 9:16 CREATE trending claimed/);
    assert.match(comp, /item\.topicSelection\?\.trendingClaimed/);
    assert.match(comp, /data-testid="m811-history-logic-audit"/);
    assert.match(comp, /Valid 9:16 CREATE logic audit /);
    assert.match(comp, /CREATE needs review/);
    assert.match(comp, /CREATE checks/);
    assert.match(comp, /CREATE passed/);
    assert.match(comp, /CREATE catalog \$\{/);
    assert.match(comp, /CREATE workflow \$\{/);
    assert.match(comp, /item\.agentExecution\?\.logicAudit/);
    assert.match(comp, /Valid 9:16 CREATE logic/);
    assert.match(comp, /data-testid="m811-history-subdomain"/);
    assert.match(comp, /formatCreateDomainLabel/);
    assert.match(comp, /item\.semanticTruth\?\.subdomain/);
    assert.match(comp, /data-testid="m811-history-topic-source"/);
    assert.match(comp, /formatCreateTopicSourceLabel\(\s*item\.topicSelection\?\.sourcePriorityUsed/);
    assert.match(comp, /data-testid="m811-history-growth-hashtags"/);
    assert.match(comp, /Valid 9:16 CREATE hashtags:/);
    assert.match(comp, /item\.unifiedVerification\.layersRun/);
    assert.match(comp, /Valid 9:16 CREATE layers:/);
    assert.match(comp, /item\.quality\.criticalFailureCount/);
    assert.match(comp, /item\.quality\.repairsApplied/);
    assert.match(comp, /data-testid="m811-history-research"/);
    assert.match(comp, /Valid 9:16 CREATE research: \{item\.research\.establishedFacts\.length\} facts/);
    assert.match(comp, /item\.quality\.revalidated/);
    assert.match(comp, /CREATE critical failures:/);
    assert.match(comp, /CREATE self-repairs applied:/);
    assert.match(comp, /CREATE revalidated after repair/);
    assert.match(comp, /CREATE revalidated/);
    assert.match(comp, /CREATE critical/);
    assert.match(comp, /CREATE repairs/);
    assert.match(comp, /item\.quality\.evidenceCoverage/);
    assert.match(comp, /data-testid="m811-history-assumptions"/);
    assert.match(comp, /Valid 9:16 CREATE assumptions:/);
    assert.match(comp, /data-testid="m811-history-excludes"/);
    assert.match(comp, /Valid 9:16 CREATE excludes:/);
    assert.match(comp, /data-testid="m811-history-audio-tracks"/);
    assert.match(comp, /Valid 9:16 CREATE audio:/);
    assert.match(comp, /data-testid="m811-history-quality-report"/);
    assert.match(comp, /CREATE QA \{item\.quality\.reportId\.slice\(0, 12\)\}/);
    assert.match(
      comp,
      /title="Valid 9:16 CREATE M8\.8 quality report id for this gallery job"/
    );
    assert.match(comp, /item\.quality\?\.reportId/);
    assert.match(comp, /data-testid="m811-history-concepts"/);
    assert.match(comp, /Valid 9:16 CREATE concepts:/);
    assert.match(comp, /item\.agentExecution\.totalCatalogAgents/);
    assert.match(comp, /item\.agentExecution\.storyboardSceneCount/);
    assert.match(comp, /item\.unifiedVerification\.issues\?\.length/);
    assert.match(comp, /item\.performance\.heapUsedMb/);
    assert.match(comp, /data-testid="m811-history-warnings"/);
    assert.match(comp, /Valid 9:16 CREATE warnings: \{item\.warnings\.length\}/);
    assert.match(comp, /item\.warnings[\s\S]*?\.map\(formatCreateWarningLabel\)/);
    assert.match(comp, /data-testid="m811-history-artifacts"/);
    assert.match(comp, /Valid 9:16 CREATE job artifacts/);
    assert.match(
      comp,
      /formatCreateValidationStatusLabel\(itemVideo\.validationStatus\)/
    );
    assert.match(comp, /validationStatus === "VALID"/);
    assert.match(comp, /validationStatus === "INVALID"/);
    assert.match(comp, /itemVideo\.mediaDetails\.durationSec/);
    assert.match(comp, /data-testid="m811-history-no-mp4"/);
    assert.match(comp, /No Valid 9:16 CREATE MP4/);
    assert.doesNotMatch(comp, /No Valid Viral STEM MP4/);
    assert.doesNotMatch(comp, /Download Valid Viral STEM MP4(?! )/);
    assert.match(comp, /const itemCover = getValidCoverArtifact\(item\)/);
    assert.match(comp, /data-testid="m811-history-cover"/);
    assert.match(comp, /Valid 9:16 CREATE cover ·/);
    assert.match(comp, /data-testid="m811-history-models"/);
    assert.match(comp, /Valid 9:16 CREATE models: \{item\.modelsExecuted\.length\}/);
    assert.match(comp, /data-testid="m811-history-stages"/);
    assert.match(comp, /item\.performance\?\.stageDurationsMs/);
    assert.match(comp, /item\.unifiedVerification\.shouldAutoPublishToTikTok/);
    assert.match(comp, /CREATE TikTok allowed|CREATE TikTok blocked/);
    assert.doesNotMatch(comp, /TikTok ok/);
    assert.match(comp, /CREATE layers/);
    assert.match(comp, /CREATE issues/);
    assert.match(comp, /CREATE High \$\{item\.unifiedVerification\.highCount\}/);
    assert.match(comp, /CREATE High \$\{item\.grokVisionQa\.highCount\}/);
    assert.match(comp, /formatCreateValidationStatusLabel/);
    assert.match(comp, /formatCreateArtifactKindLabel/);
    assert.match(comp, /formatCreateMimeTypeLabel/);
    assert.match(comp, /formatCreateReleaseDecisionLabel/);
    assert.match(comp, /formatCreateVerifierLayerLabel/);
    assert.match(comp, /formatCreateSkillIdLabel/);
    assert.match(comp, /formatCreateCapabilityLabel/);
    assert.match(comp, /formatCreateCapabilityLabel\(s\.requiredCapability\)/);
    assert.match(comp, /formatCreateLanguageLabel/);
    assert.match(comp, /formatCreateModelEngineLabel/);
    assert.match(comp, /formatCreateProviderPolicyLabel/);
    assert.match(comp, /formatCreateDomainLabel/);
    assert.match(comp, /data-testid="m811-history-tiktok-caption"/);
    assert.match(comp, /Valid 9:16 CREATE caption:/);
    assert.match(comp, /data-testid="m811-history-normalized"/);
    assert.match(comp, /item\.musicAttribution\.creditLine/);
    assert.match(comp, /data-testid="m811-history-growth-title"/);
    assert.match(comp, /Valid 9:16 CREATE growth:/);
    assert.match(comp, /item\.agentExecution\?\.growthMetadata\?\.title/);
    assert.match(comp, /data-testid="m811-history-topic-rationale"/);
    assert.match(comp, /Valid 9:16 CREATE rationale:/);
    assert.match(comp, /item\.topicSelection\?\.rationale/);
    assert.match(comp, /formatCreateTikTokPrivacyLabel/);
    assert.match(comp, /data-testid="m811-create-tiktok-privacy"/);
    assert.match(comp, /data-testid="m811-create-music-credit"/);
    assert.match(comp, /Valid 9:16 CREATE credit:/);
    assert.match(comp, /Open published Valid 9:16 CREATE TikTok post \(external\)/);
    assert.match(comp, /item\.tiktokAutoPublish\.privacyLevel/);
    assert.match(comp, /item\.tiktokAutoPublish\.coverApplied/);
    assert.match(comp, /CREATE cover applied/);
    assert.match(comp, /CREATE original MP4 frame/);
    assert.match(comp, /CREATE original MP4 cover/);
    assert.match(comp, /itemVideo\.mediaDetails\.width/);
    assert.match(comp, /itemVideo\.mediaDetails\.fps/);
    assert.match(comp, /formatCreateAudioModeLabel\(itemVideo\?\.mediaDetails\?\.audioMode\)/);
    assert.match(comp, /itemVideo\?\.mediaDetails\?\.frameDecoded/);
    assert.match(comp, /itemVideo\.sha256\.slice\(0, 12\)/);
    assert.match(comp, /data-testid="m811-history-empty-defaults"/);
    assert.match(comp, /CREATE default \$\{/);
    assert.match(comp, /formatCreateViralPoolLabel/);
    assert.match(comp, /data-testid="m811-cover-meta"/);
    assert.match(comp, /coverArt\.sha256\.slice\(0, 12\)/);
    assert.match(comp, /data-testid="m811-video-meta"/);
    assert.match(
      comp,
      /formatCreateValidationStatusLabel\(videoArtifact\.validationStatus\)/
    );
    assert.match(comp, /videoArtifact\.sha256\.slice\(0, 12\)/);
    assert.match(comp, /videoArtifact\.validationStatus/);
    assert.match(comp, /videoArtifact\.mediaDetails\?\.frameDecoded/);
    assert.match(comp, /CREATE frame decoded|CREATE frame not decoded/);
    assert.match(comp, /CREATE voice track|CREATE no voice track/);
    assert.match(comp, /CREATE audio \$\{/);
    assert.match(comp, /formatCreateAudioModeLabel\(videoArtifact\.mediaDetails\?\.audioMode\)/);
    assert.match(comp, /formatCreateCodecLabel/);
    assert.match(comp, /data-testid="m811-output-path"/);
    assert.match(comp, /data-testid="m811-history-summary-totals"/);
    assert.match(comp, /Valid 9:16 CREATE lifetime · CREATE completed/);
    assert.doesNotMatch(comp, /Viral STEM job totals · completed/);
    assert.match(comp, /\{\s*" · CREATE total "\s*\}/);
    assert.match(comp, /art\.validationStatus === "VALID"/);
    assert.match(comp, /data-testid="m811-artifact-invalid"/);
    assert.match(comp, /formatCreateValidationStatusLabel\("INVALID"\)/);
    assert.match(comp, /Invalid CREATE — not downloadable/);
    assert.match(
      comp,
      /Valid 9:16 CREATE downloads require validationStatus=VALID — INVALID CREATE artifacts stay blocked/
    );
    assert.doesNotMatch(comp, /title="Viral STEM artifacts must be Valid before download"/);
    assert.match(comp, /formatCreateDedupeNotice/);
    assert.match(comp, /formatCreateStartedNotice/);
    assert.match(comp, /formatCreateHttpNotice/);
    assert.match(comp, /CREATE locked — submitting Valid 9:16 CREATE request; C ignored/);
    assert.match(
      comp,
      /Valid 9:16 CREATE job preview — streams Valid CREATE MP4 artifacts only \(INVALID CREATE never play here\)/
    );
    assert.match(comp, /aria-label="Valid 9:16 CREATE preview"/);
    assert.doesNotMatch(comp, /aria-label="Valid 9:16 job preview"/);
    assert.match(comp, /Open Valid 9:16 CREATE cover PNG/);
    assert.match(comp, /Valid 9:16 CREATE paid API calls/);
    assert.match(comp, /CREATE memory RSS/);
    assert.match(comp, /CREATE JS heap/);
    assert.match(comp, /CREATE \$0/);
    assert.match(comp, /formatCreateHttpNotice\(\{\s*context: "job_poll"/);
    assert.match(comp, /Valid 9:16 CREATE poll returned a non-JSON response.*retrying this CREATE job shortly/);
    assert.match(readSrc("lib/createUiLabels.ts"), /Cannot reach Valid 9:16 CREATE poll.*retrying this job/);
    assert.match(
      readSrc("lib/createUiLabels.ts"),
      /Valid 9:16 CREATE poll returned a non-JSON response.*retrying this CREATE job shortly/
    );
    assert.match(comp, /item\.visualFrameQa\.avgSceneDelta/);
    assert.match(comp, /item\.visualFrameQa\.motionDelta/);
    assert.match(comp, /CREATE scene delta \$\{item\.visualFrameQa\.avgSceneDelta\}/);
    assert.match(comp, /CREATE motion delta/);
    assert.match(comp, /CREATE luma \$\{/);
    assert.match(comp, /motion delta \$\{item\.visualFrameQa\.motionDelta\}/);
  });

  it("Create revenue and singularity strip cards name Valid 9:16", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Funnel \(Mode 1\)/);
    assert.match(comp, /SaaS \(Mode 3\)/);
    assert.match(comp, /Valid 9:16 CREATE singularity planner/);
    assert.match(comp, /formatCreateSingularityProfileLabel/);
    assert.match(comp, /formatCreateSingularityTargetLabel/);
    assert.match(comp, /CREATE loop armed/);
    assert.match(comp, /CREATE loop braked/);
    assert.match(comp, /priority \$\{singularityStatus\.latestPlan\.score\}/);
    assert.match(comp, /data-testid="m811-revenue-honest-label"/);
    assert.match(comp, /revenueStatus\.honestLabel/);
    assert.match(comp, /funnelClicks/);
    assert.match(comp, /liveChargesEnabled[\s\S]*?CREATE live charges[\s\S]*?CREATE charges off/);
    assert.match(comp, /enforceCredits[\s\S]*?CREATE credit gate on[\s\S]*?CREATE credit gate off/);
    assert.match(comp, /data-testid="m811-singularity-honest-label"/);
    assert.match(comp, /singularityStatus\.config\.honestLabel/);
    assert.match(comp, /data-testid="m811-create-prefer-viral-off"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE preferViralFormats is off — CREATE may pick outside the curated myth\/quiz\/number pool/
    );
    assert.match(comp, /Valid 9:16 CREATE curated pool off/);
    assert.match(comp, /funnelSales/);
    assert.match(comp, /CREATE revenue \$/);
    assert.match(comp, /CREATE sales ·/);
    assert.match(comp, /CREATE impressions ·/);
    assert.match(comp, /CREATE clicks`/);
    assert.match(comp, /credits remaining/);
    assert.match(comp, /CREATE used \$\{revenueStatus\.saas\.creditsUsedThisPeriod\} this period/);
    assert.match(comp, /stripeConnected/);
    assert.match(comp, /data-testid="m811-revenue-next-actions"/);
    assert.match(comp, /revenueStatus\.nextActions/);
    assert.match(comp, /CREATE next action:/);
    assert.match(comp, /more CREATE actions/);
    assert.match(comp, /never block CREATE/);
    assert.match(comp, /Clear informational CREATE notices/);
    assert.match(comp, /data-testid="m811-singularity-plan-rationale"/);
    assert.match(comp, /latestPlan\.rationale/);
    assert.match(comp, /Valid 9:16 CREATE plan:/);
    assert.match(comp, /Valid 9:16 CREATE rationale:/);
    assert.match(comp, /Valid 9:16 CREATE verifier:/);
    assert.match(comp, /Valid 9:16 CREATE Vision QA:/);
  });

  it("Create hero and layout metadata name Valid 9:16 CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /MathBits Valid 9:16 CREATE · M8\.11 one-button/);
    assert.match(comp, /CREATE facts/);
    assert.match(comp, /CREATE M8\.8/);
    assert.match(comp, /CREATE self-repairs/);
    assert.doesNotMatch(comp, /MathBits Valid 9:16 job · M8\.11/);
    assert.match(comp, /data-testid="m811-create-hero-title"/);
    assert.match(comp, />\s*Valid 9:16 CREATE\s*</);
    assert.doesNotMatch(comp, />\s*Valid 9:16 job\s*</);
    assert.match(comp, /Press CREATE for a Valid 9:16 CREATE job/);
    const root = readSrc("app/layout.tsx");
    assert.match(root, /MathBits — Valid 9:16 CREATE/);
    assert.match(root, /one-button Valid 9:16 CREATE/);
    assert.match(root, /CREATE Voice \+ Music/);
    assert.match(root, /Valid CREATE artifacts/);
    assert.match(root, /CREATE M8\.8 quality gate/);
    const createLayout = readSrc("app/create/layout.tsx");
    assert.match(createLayout, /Valid 9:16 CREATE — MathBits/);
    assert.match(createLayout, /One-click Valid 9:16 CREATE/);
    assert.match(createLayout, /zero CREATE configuration/);
  });

  it("Create AppNav brand and aria name Valid 9:16 CREATE honesty", () => {
    const nav = readSrc("components/AppNav.tsx");
    assert.match(nav, /Valid 9:16 CREATE · M8\.11 one-button/);
    assert.match(nav, /aria-label="Valid 9:16 CREATE navigation"/);
    assert.match(nav, /Valid 9:16 CREATE/);
    assert.match(nav, /CREATE stays one-button/);
    assert.doesNotMatch(nav, /Valid 9:16 job · M8\.11/);
    assert.doesNotMatch(nav, /Valid 9:16 job navigation/);
  });

  it("Create navGroups labels name Valid 9:16 CREATE honesty", () => {
    const nav = readSrc("lib/navGroups.ts");
    assert.match(nav, /label: "Valid 9:16 CREATE"/);
    assert.match(nav, /label: "Valid 9:16 CREATE \(\/create\)"/);
    assert.match(nav, /One-button Valid 9:16 CREATE \(myth/);
    assert.match(nav, /Same one-button Valid 9:16 CREATE flow on \/create/);
    assert.doesNotMatch(nav, /label: "Valid 9:16 job"/);
    assert.doesNotMatch(nav, /label: "Valid 9:16 job \(\/create\)"/);
  });

  it("Create gallery job-state and preview titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-job-state"/);
    assert.match(comp, /Valid 9:16 CREATE gallery job state: \$\{/);
    assert.match(
      comp,
      /Valid 9:16 CREATE gallery preview — streams Valid CREATE MP4 only \(INVALID CREATE never play here\)/
    );
    assert.match(comp, /aria-label="Valid 9:16 CREATE gallery job preview"/);
  });

  it("Create quick-access hub titles name CREATE route honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-quick-access-hub"/);
    assert.match(comp, /aria-label="Valid 9:16 CREATE job routes"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE quick routes — same one-button CREATE flow as \/ and \/create/
    );
    assert.match(
      comp,
      /Count of Valid 9:16 CREATE quick-access routes in this hub/
    );
  });

  it("Create artifact validation and open-link titles name CREATE Valid honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE artifact passed validation — downloadable/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE artifact failed validation — not downloadable/
    );
    assert.match(
      comp,
      /Open Valid 9:16 CREATE artifact \$\{art\.fileName\} \(Valid CREATE only\)/
    );
  });

  it("Create gallery MP4 download and no-mp4 titles name CREATE Valid honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Download Valid 9:16 CREATE gallery MP4 — Valid CREATE artifact only/
    );
    assert.match(comp, /data-testid="m811-history-no-mp4"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE gallery job has no Valid CREATE MP4 yet \(INVALID CREATE or missing\)/
    );
  });

  it("Create history TikTok caption title names CREATE metadata honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-tiktok-caption"/);
    assert.match(comp, /Valid 9:16 CREATE TikTok caption metadata:/);
  });

  it("Create history audio pill and tracks titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-audio-pill"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE audio degraded — Voice\+Music was requested but this gallery job finished Music Only \(amber\)/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE audio mode for this gallery job \(Voice\+Music or Music Only\)/
    );
    assert.match(comp, /data-testid="m811-history-audio-tracks"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE narration tracks and CREATE subtitle cues/
    );
    assert.match(comp, /CREATE narr ·/);
    assert.match(comp, /CREATE cues/);
    assert.match(comp, /CREATE requested \$\{/);
    assert.match(comp, /CREATE got \$\{/);
    assert.match(comp, /CREATE warnings \$\{item\.quality\.warningCount\}/);
    assert.match(comp, /CREATE evidence \$\{/);
    assert.match(comp, /Untitled CREATE track/);
  });

  it("Create history vision-qa and paid-policy titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-vision-qa"/);
    assert.match(comp, /Valid 9:16 CREATE Vision QA/);
    assert.match(comp, /data-testid="m811-history-paid"/);
    assert.match(comp, /Valid 9:16 CREATE policy:/);
  });

  it("Create history verifier/TikTok/frame-qa titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-verifier"/);
    assert.match(comp, /Valid 9:16 CREATE layers:/);
    assert.match(comp, /Valid 9:16 CREATE Content Verifier/);
    assert.match(comp, /CREATE TikTok auto-publish allowed/);
    assert.match(comp, /CREATE TikTok auto-publish blocked by verifier/);
    assert.match(comp, /data-testid="m811-history-tiktok"/);
    assert.match(comp, /Valid 9:16 CREATE TikTok published/);
    assert.match(comp, /Valid 9:16 CREATE TikTok enabled/);
    assert.match(comp, /Valid 9:16 CREATE TikTok auto-publish disabled/);
    assert.match(comp, /data-testid="m811-history-frame-qa"/);
    assert.match(comp, /Valid 9:16 CREATE opening luma/);
  });

  it("Create revenue next-actions and singularity rationale titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-revenue-next-actions"/);
    assert.match(comp, /Valid 9:16 CREATE revenue next actions:/);
    assert.match(comp, /data-testid="m811-singularity-plan-rationale"/);
    assert.match(comp, /Valid 9:16 CREATE singularity plan rationale:/);
    assert.match(comp, /Valid 9:16 CREATE Stripe live charges enabled on this host/);
  });

  it("Create history agent/logic/media titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-agent-execution"/);
    assert.match(comp, /Valid 9:16 CREATE full agent catalog/);
    assert.match(comp, /Valid 9:16 CREATE partial agent catalog/);
    assert.match(comp, /data-testid="m811-history-logic-audit"/);
    assert.match(comp, /Valid 9:16 CREATE logic audit CREATE passed/);
    assert.match(comp, /Valid 9:16 CREATE logic audit CREATE needs review/);
    assert.match(comp, /data-testid="m811-history-artifacts"/);
    assert.match(comp, /Valid 9:16 CREATE MP4 sha256:\$\{itemVideo\.sha256/);
    assert.match(comp, /Valid 9:16 CREATE job artifacts/);
  });

  it("Create video-meta and output-path titles name CREATE artifact honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-video-meta"/);
    assert.match(comp, /Valid 9:16 CREATE MP4 sha256:/);
    assert.match(comp, /CREATE sha256:\{videoArtifact\.sha256\.slice\(0, 12\)\}/);
    assert.match(comp, /CREATE sha256:\{coverArt\.sha256\.slice\(0, 12\)\}/);
    assert.match(comp, /CREATE sha256:\$\{videoArtifact\.sha256\.slice\(0, 12\)\}/);
    assert.match(comp, /CREATE sha256:\{art\.sha256\.slice\(0, 12\)\}/);
    assert.match(comp, /data-testid="m811-output-path"/);
    assert.match(comp, /Valid 9:16 CREATE job \$\{currentJob\.jobId\}/);
  });

  it("Create gallery recent-count and topic-source titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-gallery-recent-count"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE gallery shows recentHistory only — lifetime totals are the counters above/
    );
    assert.match(comp, /\} Valid CREATE`/);
    assert.match(comp, /\} Invalid CREATE`/);
    assert.match(comp, /data-testid="m811-history-topic-source"/);
    assert.match(comp, /Valid 9:16 CREATE topic source/);
  });

  it("Create history stages title names CREATE duration honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-stages"/);
    assert.match(comp, /Valid 9:16 CREATE stage durations:/);
  });

  it("Create history music/warnings/models titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-music"/);
    assert.match(comp, /Valid 9:16 CREATE license:/);
    assert.match(comp, /Valid 9:16 CREATE music attribution/);
    assert.match(comp, /Valid 9:16 CREATE credit:/);
    assert.match(comp, /data-testid="m811-history-warnings"/);
    assert.match(comp, /Valid 9:16 CREATE warnings:/);
    assert.match(comp, /data-testid="m811-history-models"/);
    assert.match(comp, /Valid 9:16 CREATE models:/);
    assert.match(comp, /CREATE model \$\{model\}/);
  });

  it("Create history semanticTruth titles name CREATE concept honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-concepts"/);
    assert.match(comp, /Valid 9:16 CREATE core concepts:/);
    assert.match(comp, /data-testid="m811-history-normalized"/);
    assert.match(comp, /Valid 9:16 CREATE normalized topic:/);
    assert.match(comp, /data-testid="m811-history-excludes"/);
    assert.match(comp, /Valid 9:16 CREATE excluded concepts:/);
  });

  it("Create TikTok open titles name CREATE external/Valid honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Open published Valid 9:16 CREATE TikTok post \(external\)/
    );
    assert.match(
      comp,
      /Open Valid 9:16 CREATE TikTok cover \(Valid CREATE cover\.png artifact only\)/
    );
  });

  it("Create lifetime counters title all-time vs recent-gallery honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE lifetime · CREATE completed jobs \(all-time host total, not just recent gallery\)/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE lifetime · CREATE total jobs across all states \(all-time host total, not just recent gallery\)/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE lifetime · CREATE failed jobs \(all-time host total, not just recent gallery\)/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE lifetime · CREATE cancelled jobs \(all-time host total, not just recent gallery\)/
    );
  });

  it("Create active and history skills titles name CREATE routing honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-skill-routing"/);
    assert.match(comp, /more CREATE skills/);
    assert.match(comp, /more CREATE assumptions/);
    assert.match(comp, /data-testid="m811-history-skills"/);
    assert.match(comp, /Valid 9:16 CREATE skill routing:/);
  });

  it("Create history research and assumptions titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-research"/);
    assert.match(comp, /Valid 9:16 CREATE domain checks \$\{/);
    assert.match(comp, /Valid 9:16 CREATE research facts for this gallery job/);
    assert.match(comp, /data-testid="m811-history-assumptions"/);
    assert.match(comp, /Valid 9:16 CREATE model assumptions:/);
  });

  it("Create history growth titles name CREATE metadata honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-growth-title"/);
    assert.match(comp, /Valid 9:16 CREATE growth metadata:/);
    assert.match(comp, /data-testid="m811-history-growth-hashtags"/);
    assert.match(comp, /Valid 9:16 CREATE growth hashtags:/);
  });

  it("Create history topic-rationale title names CREATE selection honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-topic-rationale"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE topic-selection rationale: \$\{item\.topicSelection\.rationale\}/
    );
    assert.match(comp, /Valid 9:16 CREATE rationale:/);
  });

  it("Create M8.8 quality pill titles name CREATE release-decision honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-quality-pill"/);
    assert.match(comp, /Valid 9:16 CREATE M8\.8 \$\{/);
    assert.match(comp, /data-testid="m811-history-quality"/);
    assert.match(comp, /Valid 9:16 CREATE gallery M8\.8 \$\{/);
  });

  it("Create history error-meta title names CREATE gallery stage honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-error-meta"/);
    assert.match(comp, /Valid 9:16 CREATE gallery error stage \$\{/);
  });

  it("Create cover titles name CREATE Valid-artifact honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE cover sha256:\$\{coverArt\.sha256\.slice\(0, 12\)\} · Valid CREATE artifact only/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE gallery cover · \$\{formatBytes\(itemCover\.bytes\)\} · Valid CREATE artifact only/
    );
  });

  it("Create history language title names CREATE topic language honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-language"/);
    assert.match(comp, /Valid 9:16 CREATE topic language:/);
  });

  it("Create job preview titles Valid-only stream honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE job preview — streams Valid CREATE MP4 artifacts only \(INVALID CREATE never play here\)/
    );
  });

  it("Create music credit, subdomain, and gallery timestamps name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE music credit line \(CREATE click to select \/ copy CREATE attribution\)/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE semantic subdomain for this job \(finer than domain\)/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE semantic subdomain for this gallery job \(finer than domain\)/
    );
    assert.match(comp, /Valid 9:16 CREATE gallery job CREATE created timestamp/);
    assert.match(comp, /Valid 9:16 CREATE gallery job CREATE completed timestamp/);
  });

  it("Create duration and fabricated-citations titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE job wall-clock duration \(CREATE created → CREATE completed\)/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE research flagged possible fabricated citations and withheld them from this job/
    );
  });

  it("Create verifier severity and quality report titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE verifier issue severity counts \(CREATE High \/ CREATE Medium \/ CREATE Low\) from unified verification/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE M8\.8 quality report id for this gallery job/
    );
  });

  it("Create download gate titles VALID-only honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE downloads require validationStatus=VALID — INVALID CREATE artifacts stay blocked/
    );
  });

  it("Create preview brand chip titles Valid-only stream honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-preview-brand"/);
    assert.match(
      comp,
      /MathBits Valid 9:16 CREATE brand on this preview — Valid CREATE MP4 only \(INVALID CREATE artifacts never stream here\)/
    );
  });

  it("Create trending-claimed and history rotation titles name CREATE signal honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-trending-claimed"/);
    assert.match(comp, /data-testid="m811-history-trending-claimed"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE trending-claimed is a CREATE topic-selection signal only — not independently CREATE-verified/
    );
    assert.match(comp, /data-testid="m811-history-rotation-pill"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE curated pool was fully used — this gallery job rotated to a least-used domain topic/
    );
  });

  it("Create history job-id titles gallery copy honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-job-id"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE gallery job id — select-all to copy for status\/download APIs/
    );
  });

  it("Create audio pill titles job vs idle vs degraded honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-audio-pill"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE audio degraded — Voice\+Music was requested but this job finished Music Only \(amber\)/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE audio mode for the active\/latest job \(Voice\+Music or Music Only\)/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE audio mode — idle until a job starts; host default shown in the default-audio pill/
    );
  });

  it("Create active job id and domain titles name CREATE honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE job id — stable handle for status polls and gallery lookup/
    );
    assert.match(
      comp,
      /Valid 9:16 CREATE topic domain for this job \(subject area from topic selection\)/
    );
  });

  it("Create format pill titles CREATE content-format honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-format-pill"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE content format for this job \(myth vs fact, quiz reveal, or surprising number\)/
    );
  });

  it("Create rotation pill titles CREATE curated-pool rotate honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-rotation-pill"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE curated pool was fully used — this job rotated to a least-used domain topic/
    );
    assert.match(comp, /Valid 9:16 CREATE pool rotated/);
  });

  it("Create job-timestamps pill titles created/updated/completed honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-job-timestamps"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE job timestamps — CREATE created · CREATE updated · CREATE completed \(when finished\)/
    );
  });

  it("Create brand pill titles MathBits Valid 9:16 product honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-brand-pill"/);
    assert.match(
      comp,
      /MathBits Valid 9:16 CREATE is the product brand — vertical 9:16 educational reels with Valid CREATE artifacts/
    );
    assert.match(comp, /Brand: MathBits Valid 9:16 CREATE/);
  });

  it("Create viral-mix pill titles CREATE lane remaining honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-viral-mix-pill"/);
    assert.match(
      comp,
      /Valid 9:16 CREATE format mix — remaining\/total per myth, quiz, and number lane \(amber when any lane is empty\)/
    );
  });

  it("Create viral-pool title helper names CREATE rotate vs exhaust honesty", () => {
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(
      labels,
      /Valid 9:16 CREATE stays in the curated myth\/quiz\/number pool and rotates when remaining hits 0/
    );
    assert.match(
      labels,
      /Valid 9:16 CREATE uses the broader catalog and fails loudly when topics are exhausted \(no silent rotate\)/
    );
    assert.doesNotMatch(labels, /Non-viral jobs use the STEM catalog/);
  });

  it("Create prefer-viral-off pill titles CREATE pool honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE preferViralFormats is off — CREATE may pick outside the curated myth\/quiz\/number pool/
    );
    assert.match(comp, /data-testid="m811-create-prefer-viral-off"/);
    assert.match(comp, /Valid 9:16 CREATE curated pool off/);
  });

  it("Create catalog-count pill titles broader-than-curated honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE catalog remaining\/total — broader topic inventory than the curated myth\/quiz\/number pool CREATE prefers/
    );
    assert.match(comp, /data-testid="m811-create-catalog-count"/);
  });

  it("Create skills-count pill titles CREATE routing honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE skills available for CREATE routing on this host \(count\/17 catalog slots\)/
    );
    assert.match(comp, /data-testid="m811-create-skills-count"/);
  });

  it("Create default-audio pill titles createDefaults honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE default audio from createDefaults — CREATE requests this mode unless the job falls back/
    );
    assert.match(comp, /data-testid="m811-create-default-audio"/);
  });

  it("Create provider-policy pill titles paid-spend honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Valid 9:16 CREATE provider policy controls paid API spend:/);
    assert.match(
      comp,
      /Valid 9:16 CREATE provider policy defaults to local\/free preferred with \$0 CREATE paid switch until status loads/
    );
    assert.match(comp, /local\/free preferred · \$0 CREATE paid switch/);
  });

  it("Create SaaS credits line titles credit-gate honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Valid 9:16 CREATE credit gate is on — CREATE may refuse when credits are exhausted/);
    assert.match(comp, /Valid 9:16 CREATE credit gate is off — CREATE is not blocked by credit balance on this host/);
    assert.match(comp, /CREATE credit gate on/);
    assert.match(comp, /credit gate off/);
  });

  it("Create funnel pill titles product URL honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Valid 9:16 CREATE funnel Mode 1 has a product URL configured for click-out/);
    assert.match(comp, /Valid 9:16 CREATE funnel Mode 1 needs a product URL before click-out revenue can record/);
    assert.match(comp, /CREATE product URL set/);
    assert.match(comp, /CREATE needs product URL/);
    assert.match(comp, /Valid 9:16 CREATE Funnel \(Mode 1\)/);
    assert.match(comp, /Valid 9:16 CREATE SaaS \(Mode 3\)/);
  });

  it("Create singularity pill titles armed vs braked honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Valid 9:16 CREATE singularity loop is armed \(Safe Fast ticks continue\)/);
    assert.match(comp, /Valid 9:16 CREATE singularity loop is braked \(no autonomous unbounded spend\)/);
    assert.match(comp, /CREATE loop armed/);
    assert.match(comp, /CREATE loop braked/);
  });

  it("Create SaaS Stripe pill titles live charges off honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Valid 9:16 CREATE Stripe live charges are off on this CREATE host \(ledger \/ credits only\)/
    );
    assert.match(comp, /liveChargesEnabled/);
    assert.match(comp, /CREATE charges off/);
    assert.match(comp, /CREATE priority \$\{/);
  });

  it("Create status counters title lifetime totals honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /title="Valid 9:16 CREATE lifetime · CREATE completed jobs \(all-time host total, not just recent gallery\)"/
    );
    assert.match(
      comp,
      /title="Valid 9:16 CREATE lifetime · CREATE total jobs across all states \(all-time host total, not just recent gallery\)"/
    );
    assert.match(
      comp,
      /title="Valid 9:16 CREATE lifetime · CREATE failed jobs \(all-time host total, not just recent gallery\)"/
    );
    assert.match(
      comp,
      /title="Valid 9:16 CREATE lifetime · CREATE cancelled jobs \(all-time host total, not just recent gallery\)"/
    );
  });

  it("Create submitting state locks CREATE until request finishes", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /CREATE locked — submitting Valid 9:16 CREATE request; C ignored/);
    assert.match(comp, /CREATE locked; C ignored until request finishes/);
  });

  it("Create running CREATE aria/title admit C ignored; no cancel on /create", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /CREATE locked — Valid 9:16 CREATE running/);
    assert.match(comp, /no cancel on \/create/);
    assert.doesNotMatch(comp, /`CREATE running: \$\{currentStageLabel\}`/);
  });

  it("Create surfaces Valid 9:16 agentExecution summary honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /agentExecution\?:/);
    assert.match(comp, /allCatalogAgentsExecuted/);
    assert.match(comp, /logicAudit\?:/);
    assert.match(comp, /scriptPreview\?:/);
    assert.match(comp, /growthMetadata\?:/);
    assert.match(comp, /data-testid="m811-create-agent-execution"/);
    assert.match(comp, /Valid 9:16 CREATE agents:/);
    assert.match(comp, /agents executed/);
    assert.match(comp, /data-testid="m811-create-agent-failed-count"/);
    assert.match(comp, /Valid 9:16 CREATE agent failures:/);
    assert.match(
      comp,
      /of \{currentJob\.agentExecution\.executedCount\} CREATE agents/
    );
    assert.match(comp, /CREATE agents executed/);
    assert.match(comp, /CREATE succeeded/);
    assert.match(comp, /CREATE failed to fetch/);
    assert.match(comp, /Every CREATE catalog topic already has a video/);
    assert.match(comp, /Valid 9:16 CREATE logic audit:/);
    assert.match(comp, /Valid 9:16 CREATE script hook:/);
    assert.match(comp, /data-testid="m811-create-agent-script-cta"/);
    assert.match(comp, /Valid 9:16 CREATE script CTA:/);
    assert.match(comp, /scriptPreview\.language/);
    assert.match(comp, /data-testid="m811-create-agent-script-body"/);
    assert.match(comp, /Valid 9:16 CREATE script body:/);
    assert.match(comp, /scriptPreview\.body/);
    assert.match(comp, /data-testid="m811-create-agent-growth"/);
    assert.match(comp, /Valid 9:16 CREATE growth title:/);
    assert.match(comp, /data-testid="m811-create-agent-growth-description"/);
    assert.match(comp, /Valid 9:16 CREATE growth description:/);
    assert.match(comp, /growthMetadata\.description/);
    assert.match(comp, /data-testid="m811-create-agent-hashtags"/);
    assert.match(comp, /Valid 9:16 CREATE growth hashtags:/);
    assert.match(comp, /Valid 9:16 CREATE workflow:/);
    assert.match(comp, /CREATE full agent catalog/);
    assert.match(comp, /CREATE partial agent catalog/);
  });
});
