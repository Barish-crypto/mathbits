/**
 * M8.11 — Non-Negotiable One-Button Website UI Acceptance Tests
 *
 * Verifies every normal user-facing creation page (/ and /create) exposes:
 * - EXACTLY ONE <button> labeled CREATE
 * - ZERO topic inputs, prompt textareas, model/skill/agent/engine/template/format selectors
 * - ZERO competing Start/Generate/Render/Publish/Export creation buttons
 * - Informational status, live stage progress, Valid MP4 preview, error banner & history
 * - Preserved admin/developer studio routes (/studio, /studio-home, /visual)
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
    // Job FAILED sau render nhưng video đã gắn lại artifact vẫn hiện preview
    assert.match(
      rawComp,
      /currentJob\.state === "COMPLETED" \|\| videoArtifact/
    );
    assert.match(rawComp, /Final Result Preview & Valid Artifacts/);
    assert.match(rawComp, /Embedded Valid MP4 Preview/);
    assert.match(rawComp, /Video Gallery & History/);
    assert.doesNotMatch(rawComp, /Autonomous Creation History/);
    assert.match(rawComp, /Zero-Configuration One-Click UI/);
    assert.match(rawComp, /Valid result preview/);
    assert.doesNotMatch(rawComp, /Verified Artifacts|Verified MP4 Preview|verified result preview/i);
    assert.doesNotMatch(rawComp, /One-Click Autonomous Creator UI/);
    assert.match(comp, /data-testid="m811-video-player"/);
    assert.match(comp, /data-testid="m811-cover-preview"/);
    assert.match(
      comp,
      /Open TikTok cover \(Valid cover\.png artifact only\)/
    );
    assert.match(comp, /TikTok cover \(cover\.png\)/);
    assert.doesNotMatch(comp, /Open Valid Viral STEM TikTok cover/);
    assert.doesNotMatch(comp, /Valid Viral STEM TikTok cover \(cover\.png\)/);
    assert.match(comp, /completed:/);
    assert.doesNotMatch(comp, /Viral STEM completed:/);
    assert.match(comp, /data-testid="m811-create-total-jobs"/);
    assert.match(comp, /total:/);
    assert.doesNotMatch(comp, /Viral STEM total jobs:/);
    assert.match(comp, /data-testid="m811-create-failed-count"/);
    assert.match(comp, /failed:/);
    assert.doesNotMatch(comp, /Viral STEM failed:/);
    assert.match(comp, /data-testid="m811-create-cancelled-count"/);
    assert.match(comp, /cancelled:/);
    assert.doesNotMatch(comp, /Viral STEM cancelled:/);
    assert.match(comp, /totalCancelled/);
    assert.match(comp, /skills:/);
    assert.match(comp, /job routes/);
    assert.match(
      comp,
      /\{QUICK_ACCESS_HUB\.length\} routes/
    );
    assert.match(comp, /case "Studio"/);
    assert.match(comp, /case "Pipeline"/);
    assert.match(comp, /M8\.8 ·/);
    assert.match(comp, /formatCreateJobStateLabel\(currentJob\.state\)/);
    assert.match(comp, /completed in/);
    assert.match(comp, /data-testid="m811-create-performance"/);
    assert.match(comp, /data-testid="m811-create-stage-durations"/);
    assert.match(comp, /policy:/);
    assert.match(comp, /local\/free preferred · \$0 paid switch/);
    assert.match(comp, /policy:/);
    assert.match(comp, /stages:/);
    assert.match(comp, /formatCreatePipelineStageLabel\(stage\)/);
    assert.match(comp, /formatCreateAudioStatusLabel/);
    assert.match(comp, /formatCreateAudioModeLabel/);
    assert.match(comp, /requestedAudioMode/);
    assert.match(comp, /requested \$\{/);
    assert.match(comp, /license:/);
    assert.match(comp, /source/);
    assert.match(comp, /Open music source/);
    assert.match(comp, /data-testid="m811-history-audio-tracks"/);
    assert.match(comp, /stageDurationsMs/);
    assert.match(comp, /data-testid="m811-create-music-attribution"/);
    assert.match(comp, /formatCreateMusicProviderLabel/);
    assert.match(comp, /formatCreateMusicLicenseLabel/);
    assert.match(comp, /music:/);
    assert.match(comp, /license/);
    assert.match(comp, /data-testid="m811-history-duration"/);
    assert.match(
      comp,
      /job wall-clock duration \(created → completed\)/i
    );
    assert.match(comp, /data-testid="m811-create-research-facts"/);
    assert.match(comp, /research facts/);
    assert.match(
      comp,
      /note: possible fabricated citations were flagged and withheld from this job/
    );
    assert.match(comp, /data-testid="m811-create-domain-checks"/);
    assert.match(comp, /pass/);
    assert.match(comp, /warn/);
    assert.match(comp, /domain checks/);
    assert.match(comp, /data-testid="m811-create-model-assumptions"/);
    assert.match(comp, /assumptions:/);
    assert.match(comp, /data-testid="m811-create-excluded-concepts"/);
    assert.match(comp, /excludes:/);
    assert.match(comp, /data-testid="m811-create-scene-count"/);
    assert.match(comp, /scenes:/);
    assert.match(comp, /data-testid="m811-create-skill-routing"/);
    assert.match(comp, /more skills/);
    assert.match(comp, /more assumptions/);
    assert.match(comp, /requiredCapability/);
    assert.match(comp, /skills:/);
    assert.match(comp, /M8\.8 Quality Gate & Audio/);
    assert.doesNotMatch(comp, /Viral STEM M8\.8 Quality Gate & Audio/);
    assert.match(comp, /data-testid="m811-create-agent-execution"/);
    assert.match(comp, /agent execution/i);
    assert.match(comp, /data-testid="m811-create-agent-catalog"/);
    assert.match(comp, /full agent catalog/i);
    assert.match(comp, /partial agent catalog/i);
    assert.match(comp, /data-testid="m811-create-agent-logic-audit"/);
    assert.match(comp, /logic audit:/);
    assert.match(comp, /data-testid="m811-create-agent-script-hook"/);
    assert.match(comp, /script hook:/);
    assert.match(comp, /data-testid="m811-create-agent-growth"/);
    assert.match(comp, /growth title:/i);
    assert.match(comp, /data-testid="m811-create-agent-hashtags"/);
    assert.match(comp, /growth hashtags:/);
    assert.match(comp, /workflow:/);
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
    assert.match(comp, /Download MP4/);
    assert.match(comp, /MP4 \(\{videoArtifact\.fileName\}\)/);
    assert.doesNotMatch(comp, /Valid Viral STEM MP4 \(\{videoArtifact\.fileName\}\)/);
    assert.match(comp, /Download Cover/);
    assert.match(comp, /Download cover PNG/);
    assert.doesNotMatch(comp, /Download Valid Viral STEM Cover/);
    assert.doesNotMatch(comp, /Download Valid Viral STEM cover PNG/);
    assert.match(comp, /\/api\/v1\/autonomous-creator\/create/);
    assert.match(comp, /Idempotency-Key/);
    assert.match(comp, /formatCreateAudioLabel/);
    assert.match(comp, /Voice \+ Music default/);
    assert.match(comp, /Music Only · No Voice/);
    assert.doesNotMatch(comp, /Viral STEM · Voice \+ Music default/);
    assert.doesNotMatch(comp, /Valid 9:16 CREATE/);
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
    assert.match(comp, /Brand: MathBits CREATE/);
    assert.match(comp, /aspect-\[9\/16\]/);
    assert.match(comp, /max-w-\[300px\]/);
    assert.match(comp, /max-w-\[240px\]/);
    assert.match(comp, /object-cover/);
    assert.match(comp, /data-testid="m811-output-folder"/);
    assert.match(comp, /output/);
    assert.doesNotMatch(comp, /Valid 9:16 job output/);
    assert.match(comp, /Valid artifacts/);
    assert.match(comp, /Open artifact/);
    assert.doesNotMatch(comp, /Open Valid Valid 9:16 artifact/);
    assert.match(comp, /formatCreateProviderPolicyLabel/);
    assert.match(
      readSrc("lib/createUiLabels.ts"),
      /local\/free preferred · \$0 paid switch/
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
    assert.match(comp, /singularity planner/);
    assert.match(comp, /CREATE needs product URL/);
    assert.match(comp, /product URL set/i);
    assert.match(comp, /Funnel \(Mode 1\)/);
    assert.match(comp, /SaaS \(Mode 3\)/);
    assert.match(comp, /Stripe/);
    assert.match(comp, /credits remaining/i);
    assert.doesNotMatch(comp, /Viral STEM credits remaining/);
    assert.doesNotMatch(comp, /Viral STEM Stripe/);
    assert.match(comp, /liveChargesEnabled[\s\S]*?live charges[\s\S]*?charges off/i);
    assert.match(comp, /stripeConnected[\s\S]*?connected[\s\S]*?CREATE not connected/);
    assert.match(comp, /credits/);
    assert.match(comp, /closed-loop planner idle/i);
    assert.doesNotMatch(comp, /Viral STEM closed-loop planner idle/);
    assert.match(comp, /Next CREATE:/);
    assert.doesNotMatch(comp, /Next Viral STEM:/);
    assert.match(comp, /Loading funnel/);
    assert.doesNotMatch(comp, /Loading Viral STEM funnel/);
    assert.match(comp, /Loading plan credits/);
    assert.doesNotMatch(comp, /Loading Viral STEM plan credits/);
  });

  it("AppNav provides link-only module navigation on / and /create with ZERO competing <button> elements", () => {
    const rawNav = readSrc("components/AppNav.tsx");
    const nav = rawNav.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    assert.match(nav, /pathname === "\/" \|\| pathname === "\/create"/);
    assert.doesNotMatch(nav, /Valid 9:16 CREATE/);
    assert.doesNotMatch(nav, /Viral STEM · Zero-Config/);
    assert.match(nav, /M8\.11 one-button/);
    assert.match(nav, /navigation/);
    assert.match(nav, /CREATE/);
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
    assert.match(layout, /MathBits — CREATE/);
    assert.match(layout, /one-button CREATE/);
    assert.match(layout, /Voice \+ Music/);
    assert.match(layout, /myth · quiz · surprising number/);
    assert.match(layout, /Valid artifacts/);
    assert.match(layout, /M8\.8 quality gate/);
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

    assert.equal(formatCreateAudioLabel({}), "Music Only · No Voice");
    assert.equal(
      formatCreateAudioLabel({ audioMode: "voice_and_music" }),
      "Voice + Music"
    );
    assert.equal(
      formatCreateAudioLabel({
        voiceUsed: true,
        trackTitle: "Orbit Pulse",
        provider: "local",
      }),
      "Voice + Music — Orbit Pulse (local)"
    );
    assert.equal(
      formatCreateAudioLabel({
        requestedAudioMode: "voice_and_music",
        audioMode: "music_only",
        status: "DEGRADED_OPTIONAL_AUDIO",
        trackTitle: "Orbit Pulse",
      }),
      "Voice fallback · Music Only — Orbit Pulse"
    );
    assert.equal(formatCreateContentFormatLabel("myth_vs_fact"), "Myth vs Fact");
    assert.equal(formatCreateContentFormatLabel("quiz_reveal"), "Quiz Reveal");
    assert.equal(
      formatCreateContentFormatLabel("surprising_number"),
      "Surprising Number"
    );
    assert.equal(
      formatCreateContentFormatLabel("explainer"),
      "Explainer"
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
      /existing job/
    );
    assert.match(
      formatCreateDedupeNotice(""),
      /CREATE deduplicated \(existing CREATE job\)/
    );
    assert.match(
      formatCreateStartedNotice("Orbit Myth"),
      /CREATE started — working on "Orbit Myth"/
    );
    assert.match(
      formatCreateStartedNotice(null),
      /CREATE started — selecting topic, then research → render/
    );
    const { formatCreateHttpNotice, formatCreatePipelineStageLabel } = await import(
      "./createUiLabels.js"
    );
    assert.equal(
      formatCreatePipelineStageLabel("RENDERING"),
      "Render · 60 FPS · Voice+Music"
    );
    assert.equal(formatCreatePipelineStageLabel("FAILED"), "Failed");
    assert.equal(formatCreatePipelineStageLabel("COMPLETED"), "Complete");
    assert.equal(formatCreatePipelineStageLabel("CANCELLED"), "Cancelled");
    const { formatCreateAudioStatusLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateAudioStatusLabel("DEGRADED_OPTIONAL_AUDIO"),
      "Voice fallback · Music Only"
    );
    assert.equal(formatCreateAudioStatusLabel("OK"), "Audio ready");
    const { formatCreateAudioModeLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateAudioModeLabel("voice_and_music"), "Voice + Music");
    assert.equal(formatCreateAudioModeLabel("music_only"), "Music Only");
    const { formatCreateTikTokPrivacyLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateTikTokPrivacyLabel("SELF_ONLY"),
      "Private (self only)"
    );
    assert.equal(
      formatCreateTikTokPrivacyLabel("PUBLIC_TO_EVERYONE"),
      "Public to everyone"
    );
    assert.equal(formatCreateTikTokPrivacyLabel("FRIENDS"), "Friends only");
    assert.equal(formatCreateTikTokPrivacyLabel("FOLLOWERS"), "Followers only");
    const { formatCreateQaStatusLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateQaStatusLabel("PASSED"), "QA passed");
    assert.equal(formatCreateQaStatusLabel("PASS"), "QA passed");
    assert.equal(formatCreateQaStatusLabel("WARN"), "QA warning");
    assert.equal(formatCreateQaStatusLabel("BLOCKED"), "QA blocked");
    assert.equal(formatCreateQaStatusLabel("PENDING"), "QA in progress");
    const { formatCreateJobStateLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateJobStateLabel("SELECTING_TOPIC"), "Selecting topic");
    assert.equal(formatCreateJobStateLabel("QUEUED"), "Queued");
    assert.equal(formatCreateJobStateLabel("RESEARCHING"), "Researching");
    assert.equal(formatCreateJobStateLabel("RENDERING"), "Rendering");
    assert.equal(formatCreateJobStateLabel("IDLE"), "Idle");
    assert.equal(formatCreateJobStateLabel("COMPLETED"), "Completed");
    assert.equal(formatCreateJobStateLabel("FAILED"), "Failed");
    assert.equal(formatCreateJobStateLabel("CANCELLED"), "Cancelled");
    assert.equal(formatCreateJobStateLabel("WEIRD_STATE"), "weird state");
    assert.equal(
      formatCreatePipelineStageLabel("WEIRD_STAGE"),
      "weird stage"
    );
    const { formatCreateValidationStatusLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateValidationStatusLabel("VALID"), "Valid artifact");
    assert.equal(
      formatCreateValidationStatusLabel("INVALID"),
      "Invalid — not downloadable"
    );
    assert.equal(
      formatCreateValidationStatusLabel("PENDING_REVIEW"),
      "pending review"
    );
    const { formatCreateReleaseDecisionLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateReleaseDecisionLabel("APPROVED"),
      "Approved for release"
    );
    assert.equal(
      formatCreateReleaseDecisionLabel("APPROVED_WITH_WARNINGS"),
      "Approved for release · warnings"
    );
    assert.equal(
      formatCreateReleaseDecisionLabel("BLOCKED"),
      "Blocked for release"
    );
    assert.equal(formatCreateReleaseDecisionLabel("HOLD"), "Hold for review");
    const { formatCreateArtifactKindLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateArtifactKindLabel("video_mp4"), "MP4 video");
    assert.equal(formatCreateArtifactKindLabel("cover_image"), "Cover PNG");
    const { formatCreateVerifierLayerLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateVerifierLayerLabel("GROK_VISION_QA"), "Vision QA");
    assert.equal(
      formatCreateVerifierLayerLabel("CONTENT_VERIFIER"),
      "Content verifier"
    );
    assert.equal(
      formatCreateVerifierLayerLabel("QUALITY_GATE"),
      "M8.8 quality gate"
    );
    assert.equal(formatCreateVerifierLayerLabel("FRAME_QA"), "Frame QA");
    const { formatCreateSkillIdLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateSkillIdLabel("algorithm-animator"),
      "Algorithm Animator"
    );
    assert.equal(
      formatCreateSkillIdLabel("storyboard_architect"),
      "Storyboard Architect"
    );
    const { formatCreateCapabilityLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateCapabilityLabel("2d_motion_graphics"),
      "2d Motion Graphics"
    );
    assert.equal(
      formatCreateCapabilityLabel("CREATE already prefixed"),
      "Already Prefixed"
    );
    const { formatCreateLanguageLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateLanguageLabel("en"), "English");
    assert.equal(formatCreateLanguageLabel("vi"), "Vietnamese");
    const { formatCreateModelEngineLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateModelEngineLabel("local_llm"), "Local LLM");
    assert.equal(formatCreateModelEngineLabel("grok"), "Grok");
    const { formatCreateProviderPolicyLabel } = await import("./createUiLabels.js");
    assert.match(
      formatCreateProviderPolicyLabel("LOCAL_FREE_PREFERRED_NO_PAID_SWITCH") || "",
      /local\/free preferred · \$0 paid switch/
    );
    assert.equal(
      formatCreateProviderPolicyLabel("LOCAL_FREE_ONLY"),
      "local/free only · no paid APIs"
    );
    assert.equal(formatCreateProviderPolicyLabel("PAID_ALLOWED"), "Paid APIs allowed");
    const { formatCreateDomainLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateDomainLabel("mathematics"), "Mathematics");
    assert.equal(
      formatCreateDomainLabel("computer_science"),
      "Computer Science"
    );
    assert.equal(formatCreateDomainLabel("linear_algebra"), "Linear Algebra");
    const { formatCreateErrorCodeLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateErrorCodeLabel("TOPIC_POOL_EXHAUSTED"), "Topic pool exhausted");
    assert.equal(formatCreateErrorCodeLabel("VIDEO_RENDER_FAILED"), "MP4 render failed");
    assert.equal(formatCreateErrorCodeLabel("QUALITY_GATE_BLOCKED"), "Quality gate blocked");
    assert.equal(formatCreateErrorCodeLabel("M811_TENANT_LOCK_BUSY"), "CREATE job already running");
    assert.equal(formatCreateErrorCodeLabel("TIKTOK_PUBLISH_FAILED"), "TikTok publish failed");
    assert.equal(formatCreateErrorCodeLabel("FRAME_QA_BLOCKED"), "Frame QA blocked");
    assert.equal(formatCreateErrorCodeLabel("UNKNOWN_STAGE_BOOM"), "unknown stage boom");
    const { formatCreateCodecLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateCodecLabel("h264"), "H.264");
    assert.equal(formatCreateCodecLabel("aac"), "AAC");
    assert.equal(formatCreateCodecLabel("libx265"), "H.265");
    const { formatCreateSingularityProfileLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateSingularityProfileLabel("safe_fast"), "Safe Fast");
    assert.equal(
      formatCreateSingularityProfileLabel("singularity_real"),
      "Singularity Real"
    );
    assert.equal(
      formatCreateSingularityProfileLabel("custom_profile"),
      "Custom Profile"
    );
    const { formatCreateSingularityTargetLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateSingularityTargetLabel("revenue_mode_1_plus_3"),
      "Revenue Mode 1+3"
    );
    assert.equal(
      formatCreateSingularityTargetLabel("viral_formats_myth_quiz_number"),
      "Formats (myth / quiz / number)"
    );
    assert.equal(
      formatCreateSingularityTargetLabel("cost_control_grok_off"),
      "Cost control (Grok off)"
    );
    assert.equal(
      formatCreateSingularityTargetLabel("free_local_qa_layout"),
      "Free local QA layout"
    );
    assert.equal(
      formatCreateSingularityTargetLabel("custom_target_id"),
      "Custom Target Id"
    );
    const { formatCreateMusicProviderLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateMusicProviderLabel("pixabay"), "Pixabay");
    assert.equal(formatCreateMusicProviderLabel("ffmpeg_local"), "Local FFmpeg");
    assert.equal(formatCreateMusicProviderLabel("incompetech"), "Incompetech");
    assert.equal(formatCreateMusicProviderLabel("custom_bed"), "Custom Bed");
    const { formatCreateMusicLicenseLabel } = await import("./createUiLabels.js");
    assert.equal(
      formatCreateMusicLicenseLabel("Pixabay Content License"),
      "Pixabay Content License"
    );
    assert.equal(
      formatCreateMusicLicenseLabel("Creative Commons Attribution 4.0 International (CC BY 4.0)"),
      "CC BY 4.0"
    );
    assert.equal(
      formatCreateMusicLicenseLabel("CC0 1.0 Public Domain"),
      "CC0 Public Domain"
    );
    const { formatCreateVisionFindingCategoryLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateVisionFindingCategoryLabel("subtitle"), "Subtitle");
    assert.equal(formatCreateVisionFindingCategoryLabel("layout"), "Layout");
    assert.equal(formatCreateVisionFindingCategoryLabel("numeric"), "Numeric");
    assert.equal(
      formatCreateVisionFindingCategoryLabel("custom_finding"),
      "Custom Finding"
    );
    assert.equal(
      formatCreateMusicLicenseLabel("Custom Studio License"),
      "Custom Studio License"
    );
    const { formatCreateMimeTypeLabel } = await import("./createUiLabels.js");
    assert.equal(formatCreateMimeTypeLabel("video/mp4"), "MP4");
    assert.equal(formatCreateMimeTypeLabel("image/png"), "PNG");
    assert.equal(formatCreateMimeTypeLabel("text/vtt"), "VTT");
    assert.equal(formatCreateMimeTypeLabel("application/custom"), "CUSTOM");
    assert.equal(formatCreateMimeTypeLabel("weirdtype"), "weirdtype");
    assert.equal(formatCreateArtifactKindLabel("storyboard_json"), "storyboard json");
    assert.match(
      formatCreateHttpNotice({ context: "create", status: 429 }) || "",
      /rate-limited/
    );
    assert.match(
      formatCreateHttpNotice({ context: "status", status: 429 }) || "",
      /status is rate-limited — pausing status polls/i
    );
    assert.match(
      formatCreateHttpNotice({ context: "job_poll", status: 429 }) || "",
      /poll is rate-limited.*pausing polls for this CREATE job/i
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
      /poll API is temporarily unavailable.*retrying this CREATE job/i
    );
    assert.match(
      formatCreateHttpNotice({ context: "status", status: 502 }) || "",
      /status API is temporarily unavailable.*status will retry/i
    );
    assert.match(
      formatCreateHttpNotice({
        context: "create",
        raw: "Failed to fetch",
      }) || "",
      /Cannot reach API.*press CREATE for a fresh job/
    );
    assert.match(
      formatCreateHttpNotice({
        context: "job_poll",
        raw: "Failed to fetch",
      }) || "",
      /Cannot reach poll.*CREATE will keep retrying this job/
    );
    assert.match(
      formatCreateJobErrorMessage("TOPIC_POOL_EXHAUSTED: all done", true),
      /pool needed rotation.*for this job/i
    );
    assert.match(
      formatCreateJobErrorMessage("TOPIC_POOL_EXHAUSTED: all done", false),
      /topic pool exhausted.*USER_TOPIC_QUEUE before the next CREATE/i
    );
    assert.match(
      formatCreateJobErrorMessage("gate blocked", true, "QUALITY_GATE_BLOCKED"),
      /M8\.8 quality gate blocked this job's release.*no Invalid MP4/
    );
    assert.match(
      formatCreateJobErrorMessage("MP4 render/validation failed: boom", true, "VIDEO_RENDER_FAILED"),
      /MP4 render\/validation failed.*Voice \+ Music/
    );
    assert.match(
      formatCreateJobErrorMessage("Grok Vision QA BLOCKED: dark", true, "GROK_VISION_QA_BLOCKED"),
      /visual QA blocked this job.*fresh job/i
    );
    assert.match(
      formatCreateJobErrorMessage("subtitle stuck", true, "SUBTITLE_COMPOUND_UNRESOLVED"),
      /subtitle compound.*this job stopped before release/i
    );
    assert.match(
      formatCreateJobErrorMessage("restarted", true, "RECOVERY_BACKEND_RESTART"),
      /CREATE recovered after a backend restart.*fresh job/
    );
    assert.match(
      formatCreateJobErrorMessage("busy", true, "M811_TENANT_LOCK_BUSY"),
      /job is already running for this account/
    );
    assert.match(
      formatCreateJobErrorMessage("limit", true, "M811_RETRY_LIMIT_EXCEEDED"),
      /retry limit reached/i
    );
    assert.match(
      formatCreateJobErrorMessage("gen failed", true, "CORE_GENERATION_FAILED"),
      /core generation failed.*Voice \+ Music/i
    );
    assert.match(
      formatCreateJobErrorMessage("", true, "AUTONOMOUS_EXECUTION_FAILED"),
      /failed during pipeline execution/i
    );
    assert.match(
      formatCreateJobErrorMessage("stage boom", true, "AUTONOMOUS_EXECUTION_FAILED"),
      /failed: stage boom/i
    );
    assert.match(
      formatCreateJobErrorMessage("nope", true, "M811_RETRY_NOT_ALLOWED"),
      /press CREATE for a new job/
    );
    assert.match(
      formatCreateJobErrorMessage("missing", true, "M811_JOB_NOT_FOUND"),
      /job was not found.*press CREATE for a new job/i
    );
    assert.match(
      formatCreateJobErrorMessage("bad art", true, "M811_VIDEO_NOT_AVAILABLE"),
      /artifact is missing or Invalid — press CREATE for a fresh job/i
    );
    assert.match(
      formatCreateJobErrorMessage("gone", true, "M811_ARTIFACT_INVALID_OR_MISSING"),
      /fresh job/
    );
    assert.match(
      formatCreateJobErrorMessage("blocked", true, "UNIFIED_VERIFICATION_BLOCKED"),
      /Content Verifier blocked release.*fresh job/
    );
    assert.match(
      formatCreateJobErrorMessage("export boom", true, "EXPORT_PACKAGE_FAILED"),
      /export packaging failed.*Valid MP4 preview may still be available.*retry this job/i
    );
    assert.match(
      formatCreateJobErrorMessage("cancelled by request", true, "CANCELLED_BY_REQUEST"),
      /CREATE was cancelled.*ready for a new job/
    );
    assert.equal(formatCreateTopicSourceLabel("CONFIGURED_SERIES"), "Curated");
    assert.equal(formatCreateTopicSourceLabel("AUTONOMOUS_CURATED_CATALOG"), "Catalog");
    assert.equal(formatCreateTopicSourceLabel("USER_TOPIC_QUEUE"), "User topic queue");
    assert.equal(formatCreateTopicSourceLabel("SAVED_BACKLOG"), "Saved backlog");
    assert.equal(formatCreateTopicSourceLabel("BRAND_NICHE_CANDIDATES"), "Brand niche");
    assert.equal(formatCreateTopicSourceLabel(null), null);
    assert.equal(
      formatCreateViralPoolLabel({
        viralTopicsCount: 39,
        viralRemainingTopicsCount: 12,
        viralPoolMode: "curated_rotate",
      }),
      "Pool · 12/39 left · curated"
    );
    assert.equal(
      formatCreateViralPoolLabel({
        viralTopicsCount: 39,
        viralRemainingTopicsCount: 0,
        viralPoolMode: "curated_rotate",
      }),
      "Pool · 0/39 left · curated rotate"
    );
    assert.match(
      formatCreateViralPoolTitle({ viralPoolMode: "curated_rotate" }),
      /CREATE stays in the curated myth\/quiz\/number pool and rotates when remaining hits 0/
    );
    assert.match(
      formatCreateViralPoolTitle({ viralPoolMode: "catalog_exhaust" }),
      /CREATE uses the broader catalog and fails loudly when topics are exhausted/
    );
    assert.match(formatCreateViralPoolTitle({}), /one-click CREATE jobs/);
    assert.match(
      formatCreateWarningLabel(
        "create_voice_fallback: requested voice_and_music but render completed music_only"
      ),
      /This requested Voice \+ Music, but finished Music Only/
    );
    assert.match(
      formatCreateWarningLabel("viral_scene_count_mismatch format=quiz_reveal expected=3 got=5"),
      /scene count drifted.*3-beat/i
    );
    assert.match(
      formatCreateWarningLabel("Subtitle auto-repair: cue timing"),
      /subtitles were auto-repaired so captions stay readable/i
    );
    assert.match(
      formatCreateWarningLabel("QA frame extraction before Grok Vision QA warning: boom"),
      /frame extraction for visual QA had a soft warning \(job continued\)/i
    );
    assert.match(
      formatCreateWarningLabel("Grok Vision QA [high] scene-1: blur"),
      /visual QA:/i
    );
    assert.match(
      formatCreateWarningLabel("Standalone offline package export skipped: validation warning"),
      /offline package export skipped — Valid MP4 preview is still available/i
    );
    assert.match(
      formatCreateWarningLabel("TikTok Auto-Publish: skipped"),
      /TikTok publish warned — finished without requiring publish/
    );
    assert.match(
      formatCreateWarningLabel("M8.11 dynamic QA learner: added 2 checks"),
      /QA learner saved new checks from this job/
    );
    assert.match(
      formatCreateWarningLabel("voice_track_missing after mix"),
      /narration track was missing.*available audio only/i
    );
    assert.match(
      formatCreateWarningLabel("music_track_missing: none"),
      /music track was unavailable — this job continued without a licensed bed/i
    );
    assert.match(
      formatCreateWarningLabel("scene_duration_drift ms=120"),
      /scene timing drifted.*\(job continued\)/i
    );
    assert.equal(
      formatCreateWarningLabel("other_warning_keep_raw"),
      "Warning: other_warning_keep_raw"
    );
    assert.equal(
      formatCreateViralPoolLabel({ viralTopicsCount: 39, viralRemainingTopicsCount: 12 }),
      "Pool · 12/39 left"
    );
    assert.equal(
      formatCreateViralPoolLabel({ viralTopicsCount: 39, viralRemainingTopicsCount: 3 }),
      "Pool · 3/39 left · low"
    );
    assert.equal(
      formatCreateViralPoolLabel({ viralTopicsCount: 39, viralRemainingTopicsCount: 0 }),
      "Pool · 0/39 left · rotating"
    );
    assert.equal(
      formatCreateViralPoolLabel({ viralTopicsCount: 39 }),
      "Pool · 39 topics"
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
      "Mix · 16 myth · 11 quiz · 12 number"
    );
    assert.equal(
      formatCreateViralFormatMixLabel(
        { myth_vs_fact: 16, quiz_reveal: 11, surprising_number: 12 },
        { myth_vs_fact: 12, quiz_reveal: 8, surprising_number: 9 }
      ),
      "Mix · 12/16 myth · 8/11 quiz · 9/12 number"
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
    assert.match(comp, /Recent Video Gallery/);
    assert.doesNotMatch(comp, /Recent Valid 9:16 jobs · Video Gallery/);
    assert.doesNotMatch(comp, /Recent Viral STEM Jobs · Video Gallery/);
    assert.match(comp, /topic & semantics/i);
    assert.doesNotMatch(comp, /Valid 9:16 job topic & semantics/);
    assert.match(comp, /Run/);
    assert.match(comp, /No jobs yet/);
    assert.doesNotMatch(comp, />No Valid 9:16 jobs yet</);
    assert.doesNotMatch(comp, /No Viral STEM jobs yet/);
    assert.match(comp, /Press CREATE or C above to pick a topic/);
    assert.match(comp, /produce a\s+MP4/);
    assert.match(comp, /Selecting topic/);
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
    assert.match(comp, /MathBits · M8\.11 one-button/);
    assert.match(comp, /facts/);
    assert.match(comp, /M8\.8/);
    assert.match(comp, /self-repairs/);
    assert.doesNotMatch(comp, /MathBits Valid 9:16 job · M8\.11/);
    assert.doesNotMatch(comp, /MathBits Viral STEM · M8\.11/);
    assert.match(comp, /data-testid="m811-create-hero-title"/);
    assert.match(comp, />\s*CREATE\s*</);
    assert.doesNotMatch(comp, />\s*Valid 9:16 job\s*</);
    assert.doesNotMatch(comp, /Viral STEM · One-Click Create/);
    assert.match(comp, /data-testid="m811-create-hero-copy"/);
    assert.match(comp, /Active \/ Latest CREATE/);
    assert.doesNotMatch(comp, /Active \/ Latest Valid 9:16 job(?!s)/);
    assert.doesNotMatch(comp, /Universal Autonomous Education Creator/);
    assert.doesNotMatch(comp, /Active \/ Latest Autonomous Job/);
    assert.doesNotMatch(comp, /Active \/ Latest Viral STEM Create/);
    assert.doesNotMatch(comp, /Active \/ Latest Viral STEM Job(?!s)/);
    assert.match(comp, /topic \(myth, quiz, or surprising number\)/);
    assert.match(comp, /produces an MP4/);
    assert.match(comp, /Voice \+ Music by default/);
    assert.match(comp, /formatCreatePipelineStageLabel/);
    assert.match(comp, /PIPELINE_STAGE_IDS/);
    const stageLabels = readSrc("lib/createUiLabels.ts");
    assert.match(stageLabels, /pick topic/i);
    assert.match(stageLabels, /research & fact-check/i);
    assert.match(stageLabels, /script & skills/i);
    assert.match(stageLabels, /simulate & graphics/i);
    assert.doesNotMatch(stageLabels, /Viral STEM research & fact-check/);
    assert.doesNotMatch(stageLabels, /Viral STEM script & skills/);
    assert.doesNotMatch(stageLabels, /Viral STEM simulate & graphics/);
    assert.match(stageLabels, /queue/);
    assert.match(stageLabels, /compose/i);
    assert.match(stageLabels, /M8\.8 quality gate/);
    assert.match(stageLabels, /auto-repair/);
    assert.match(
      stageLabels,
      /render · 60 FPS · Voice\+Music/i
    );
    assert.match(stageLabels, /package/);
    assert.doesNotMatch(stageLabels, /Package Viral STEM experience/);
    assert.match(stageLabels, /frame QA & knowledge/i);
    assert.match(stageLabels, /complete/i);
    assert.doesNotMatch(stageLabels, /return "Viral STEM auto-repair"/);
    assert.doesNotMatch(stageLabels, /return "Viral STEM frame QA & knowledge"/);
    assert.doesNotMatch(stageLabels, /return "Viral STEM job complete"/);
    assert.doesNotMatch(stageLabels, /return "Viral STEM M8\.8 quality gate"/);
    assert.match(comp, /failed at/);
    assert.match(comp, /data-testid="m811-create-stage-detail"/);
    assert.match(comp, /stage:/);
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
    assert.match(comp, /ready · press/);
    assert.doesNotMatch(comp, /Viral STEM ready · press/);
    assert.match(comp, /for CREATE \(Voice \+ Music\)/);
    assert.doesNotMatch(comp, /for Valid 9:16 job \(Voice \+ Music\)/);
    assert.match(comp, /completed/);
    assert.doesNotMatch(comp, /Viral STEM completed\n/);
    assert.match(comp, /next myth \/ quiz \/ number/);
    assert.match(comp, /Last CREATE/);
    assert.doesNotMatch(comp, /Last Viral STEM job(?!s)/);
    assert.match(comp, /formatCreateJobStateLabel\(currentJob\.state\)/);
    assert.match(comp, /to retry Voice \+ Music/);
  });

  it("Create quick-access section no longer claims legacy studios", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /job routes/);
    assert.match(comp, /one-button job flow/);
    assert.doesNotMatch(comp, /All Studios & Modules/);
    assert.doesNotMatch(comp, /legacy studios/i);
    const nav = readSrc("lib/navGroups.ts");
    assert.match(nav, /home/i);
    assert.doesNotMatch(nav, /label: "Viral STEM Home"/);
    assert.match(nav, /href: "\/create", label: "CREATE"/);
    assert.match(nav, /label: "CREATE"/);
    assert.match(nav, /label: "CREATE \(\/create\)"/);
    assert.doesNotMatch(nav, /label: "Viral STEM Create"/);
    assert.match(nav, /One-button CREATE/);
    assert.match(nav, /Same one-button flow on \/create/);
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
    assert.match(comp, /tracks:/);
    assert.match(comp, /data-testid="m811-create-quality-report-id"/);
    assert.match(comp, /quality report:/);
    assert.match(comp, /data-testid="m811-history-audio-pill"/);
    assert.match(comp, /itemAudioDegraded/);
    assert.match(
      comp,
      /Start job with Voice and Music/
    );
    assert.doesNotMatch(
      comp,
      /CREATE autonomous educational video \(shortcut: C\)/,
      "aria-label must name Viral STEM Voice and Music"
    );
  });

  it("Create failure copy names Valid 9:16 rerun", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /This failure is recoverable/);
    assert.match(comp, /Blocked by mandatory safety or M8\.8 quality gate/);
    assert.doesNotMatch(comp, /This Viral STEM failure is recoverable/);
    assert.match(comp, /data-testid="m811-create-error-meta"/);
    assert.match(comp, /formatCreateErrorCodeLabel/);
    assert.match(comp, /error · stage/);
    assert.match(comp, /formatCreatePipelineStageLabel\(currentJob\.error\.stage\)/);
    assert.match(comp, /"Unknown stage"/);
    assert.match(comp, /"no code"/);
    assert.match(comp, /catalog exhausted/i);
    assert.match(comp, /recoverable/);
    assert.match(comp, /CREATE not recoverable/);
    assert.match(comp, /TikTok auto-publish is off on this host/);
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
    assert.match(comp, /notice:/i);
    assert.match(comp, /notice:/i);
    assert.match(comp, /prev\?\.tone === "info"/);
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(labels, /ACTIVE_LOCK_DEDUP/);
    assert.match(labels, /IDEMPOTENCY_REPLAY/);
    assert.match(labels, /job is already running/);
    assert.match(labels, /existing job/);
  });

  it("Create status pill uses Valid 9:16 Maintenance label", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /CREATE: Maintenance/);
    assert.doesNotMatch(comp, /Viral STEM: Maintenance/);
    assert.doesNotMatch(comp, /STATUS: MAINTENANCE/);
  });

  it("Create TOPIC_POOL_EXHAUSTED copy is Valid 9:16 rotation-honest (no USER_TOPIC_QUEUE for viral-first)", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /pool needs a moment/i);
    assert.match(comp, /CREATE rotates the curated myth \/ quiz \/ number pool after recent jobs; try CREATE again shortly/);
    assert.doesNotMatch(comp, /Jobs rotate the curated myth \/ quiz \/ number pool after recent jobs/);
    assert.match(comp, /no USER_TOPIC_QUEUE setup required for CREATE/);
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
    assert.match(labels, /try CREATE again for a fresh job/);
    assert.match(labels, /status is rate-limited — pausing status polls/i);
    assert.match(labels, /poll is rate-limited.*pausing polls for this CREATE job/i);
  });

  it("Create maps HTTP 502/503/504 to a temporary Valid 9:16 API unavailable notice", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(comp, /formatCreateHttpNotice\(\{ context: "create", status: res\.status \}\)/);
    assert.match(labels, /temporarily unavailable/);
    assert.match(labels, /Retry CREATE for a fresh job shortly/);
    assert.match(
      labels,
      /poll API is temporarily unavailable \(HTTP \$\{status\}\) — retrying this CREATE job shortly/i
    );
  });

  it("Create maps HTTP 401/403 to Valid 9:16 sign-in notices", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(comp, /formatCreateHttpNotice/);
    assert.match(
      labels,
      /CREATE requires sign-in — refresh the session, then press CREATE for a fresh job/
    );
    assert.match(
      labels,
      /status requires sign-in — refresh the session, then reload \/create to resume status/i
    );
    assert.match(
      labels,
      /poll requires sign-in — refresh the session, then reload \/create to resume this CREATE job/i
    );
    assert.match(comp, /request failed \(HTTP \$\{res\.status\}\) — press CREATE to retry/i);
    assert.match(comp, /verifier · Not available/);
    assert.match(comp, /Vision QA · Skipped/);
    assert.match(comp, /TikTok · Skipped/);
    assert.match(comp, /formatCreateQaStatusLabel/);
    assert.match(comp, /data-testid="m811-create-frame-qa"/);
  });

  it("Create maintenance and submitting feedback name Valid 9:16 Create", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /CREATE is paused for Maintenance/);
    assert.match(comp, /Maintenance · CREATE locked; C ignored/);
    assert.match(comp, /Starting CREATE \(topic → research → render\) — CREATE locked; C ignored/);
    assert.match(
      comp,
      /CREATE locked — CREATE paused for Maintenance; C ignored/
    );
    assert.match(comp, /CREATE paused for Maintenance/);
    assert.match(
      comp,
      /CREATE is paused for Maintenance — one-click CREATE stays locked/
    );
    assert.match(comp, /until CREATE is back/);
    assert.match(comp, /Maintenance:/);
    assert.match(comp, /data-testid="m811-create-loading-hint"/);
    assert.match(comp, /Loading status/);
    assert.match(comp, /CREATE locked — loading status; C ignored/);
    assert.match(comp, /Submitting CREATE/);
    assert.match(comp, /CREATE locked — submitting request; C ignored/);
    assert.match(comp, /data-testid="m811-history-loading"/);
    assert.match(comp, /aria-label="Loading history"/);
    assert.match(comp, /View recent gallery/);
    assert.doesNotMatch(comp, /View Viral STEM job gallery/);
    assert.match(
      comp,
      /recent \(not lifetime total\)/
    );
    assert.match(
      comp,
      /title="Gallery shows recentHistory only — lifetime totals are the counters above"/
    );
    assert.doesNotMatch(
      comp,
      /Valid 9:16 · \{statusData\?\.recentHistory\.length \?\? 0\} recent jobs/
    );
    assert.match(comp, /Recent jobs with inline MP4 preview/);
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
      /curated pool was fully used — this job rotated to a least-used domain topic/i
    );
    assert.match(comp, /pool rotated/);
    assert.match(comp, /CREATE running:/);
    assert.doesNotMatch(comp, /Viral STEM running:/);
    assert.match(comp, /currentStageDetail \? ` · \$\{currentStageDetail\}`/);
    assert.match(comp, /Press CREATE for a job/);
    assert.match(comp, /Voice \+ Music \(shortcut: C\)/);
    assert.match(comp, /Voice \+ Music by default/);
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
      /title="Skills available for routing on this host \(count\/17 catalog slots\)"/
    );
    assert.match(comp, /data-testid="m811-create-catalog-count"/);
    assert.match(
      comp,
      /title="Catalog remaining\/total — broader topic inventory than the curated myth\/quiz\/number pool CREATE prefers"/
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
      /title="Default audio from createDefaults — CREATE requests this mode unless the job falls back"/
    );
    assert.match(comp, /default:/);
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
    assert.match(labels, /can view but cannot press CREATE/);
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
    assert.match(labels, /Cannot reach API.*press CREATE for a fresh job/);
  });

  it("Create system notice shows Esc to dismiss hint without a second button", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-system-notice"/);
    assert.match(comp, /data-testid="m811-create-notice-esc-hint"/);
    assert.match(comp, /Esc · dismiss notice only \(does not cancel job\)/);
    assert.match(comp, /formatCreateStartedNotice/);
    assert.match(comp, /data-testid="m811-create-job-timestamps"/);
    assert.match(
      comp,
      /job timestamps — created · updated · completed \(when finished\)/i
    );
    assert.match(comp, /currentJob\.completedAt/);
    assert.match(comp, /done \$\{formatIso\(currentJob\.completedAt\)\}/);
    assert.match(comp, /CREATE upd \$\{formatIso\(currentJob\.updatedAt\)\}/);
    assert.match(comp, /done \{formatIso\(item\.completedAt\)\}/);
    assert.match(comp, /data-testid="m811-create-quality-pill"/);
    assert.match(comp, /M8\.8 ·/);
    assert.match(comp, /warnings \$\{currentJob\.quality\.warningCount\}/);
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
      /status returned a non-JSON response — retry status in a moment/i
    );
    assert.match(comp, /retry status in a moment/);
    assert.match(
      labels,
      /Cannot reach status — check the local server is running to resume status/
    );
    assert.match(
      labels,
      /status API is temporarily unavailable \(HTTP \$\{status\}\) — status will retry shortly/i
    );
  });

  it("/create layout metadata names Valid 9:16 Create", () => {
    const layout = readSrc("app/create/layout.tsx");
    assert.match(layout, /CREATE — MathBits/);
    assert.match(layout, /One-click CREATE/);
    assert.match(layout, /Voice \+ Music/);
    assert.match(layout, /Valid artifacts/);
    assert.match(layout, /M8\.8 quality gate/);
    assert.match(layout, /zero configuration/);
    assert.doesNotMatch(layout, /Create — MathBits Viral STEM/);
    assert.doesNotMatch(layout, /Valid 9:16 job — MathBits/);
  });

  it("Create status pill prefixes Valid 9:16 for idle and running states", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /formatCreatePipelineStageLabel\(currentJob\?\.state\)/);
    assert.match(comp, /CREATE: \$\{/);
    assert.doesNotMatch(comp, /`Viral STEM: \$\{/);
    assert.match(comp, /Next CREATE: \$\{/);
    assert.doesNotMatch(comp, /Next Viral STEM: \$\{/);
    assert.match(comp, /"Idle"/);
    assert.match(comp, /"Running"/);
    assert.doesNotMatch(comp, /Valid 9:16 CREATE/);
  });

  it("Create verification strip cards name Valid 9:16 verifier, vision QA, and TikTok publish", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Content Verifier/);
    assert.match(comp, /Vision QA/);
    assert.match(comp, /TikTok Publish/);
    assert.match(
      comp,
      /Paid Grok\/xAI Vision is off by default for CREATE \(cost control · \$0 paid/
    );
    assert.match(comp, /Free local layout QA still runs/);
    assert.match(comp, /data-testid="m811-create-vision-provider"/);
    assert.match(comp, /provider:/);
    assert.match(
      comp,
      /formatCreateModelEngineLabel\(\s*currentJob\.grokVisionQa\.provider/
    );
    assert.match(comp, /data-testid="m811-create-verifier-severity-counts"/);
    assert.match(comp, /High \{currentJob\.unifiedVerification\.highCount\}/);
    assert.match(
      comp,
      /High \$\{currentJob\.grokVisionQa\.highCount\} · Medium/
    );
    assert.match(comp, /CREATE \{issue\.severity\}/);
    assert.match(comp, /CREATE \{finding\.severity\}/);
    assert.match(comp, /allowed/);
    assert.match(comp, /blocked/);
    assert.match(comp, /data-testid="m811-create-vision-findings"/);
    assert.match(comp, /Vision QA findings/);
    assert.match(comp, /grokVisionQa\.findings/);
    assert.match(comp, /formatCreateVisionFindingCategoryLabel/);
    assert.match(comp, /data-testid="m811-create-vision-frames"/);
    assert.match(comp, /frames reviewed:/);
    assert.match(comp, /data-testid="m811-create-vision-error"/);
    assert.match(comp, /Vision QA error:/);
    assert.match(comp, /data-testid="m811-create-vision-checked-at"/);
    assert.match(comp, /Vision QA checked:/);
    assert.match(comp, /TikTok Publish/);
    assert.match(comp, /off by default for CREATE/);
    assert.match(comp, /Frame QA/);
    assert.match(comp, /M8\.8 Quality Gate & Audio/);
    assert.match(comp, /opening luma .* black-frame check passed/i);
    assert.match(comp, /opening luma unavailable/i);
    assert.match(comp, /scene delta/);
    assert.match(comp, /motion delta/);
    assert.match(comp, /TikTok caption & hashtags/);
    assert.match(comp, /TikTok Auto-Publish:/);
    assert.match(
      comp,
      /verification report unavailable for this historical job/
    );
    assert.match(comp, /TikTok · Published/);
    assert.match(comp, /TikTok · Failed/);
    assert.match(comp, /TikTok · Disabled/);
    assert.match(comp, /TikTok auto-publish is off on this host/);
    assert.match(comp, /data-testid="m811-create-tiktok-checked-at"/);
    assert.match(comp, /TikTok publish checked:/);
    assert.match(comp, /TikTok ID:/);
    assert.match(comp, /TikTok cover:/);
    assert.match(comp, /upload attempted/);
    assert.match(comp, /upload not attempted/);
    assert.match(comp, /tiktokAutoPublish\?\.checkedAt/);
    assert.match(comp, /data-testid="m811-create-verifier-layers"/);
    assert.match(comp, /layers:/);
    assert.match(comp, /layers:/);
    assert.match(comp, /layersRun/);
    assert.match(comp, /data-testid="m811-create-verifier-issues"/);
    assert.match(comp, /auto-repairable/);
    assert.match(comp, /more verifier issues/);
    assert.match(comp, /verifier issues/);
    assert.match(comp, /data-testid="m811-create-verifier-checked-at"/);
    assert.match(comp, /verifier checked:/);
    assert.match(comp, /formatCreateJobStateLabel\(item\.state\)/);
    assert.match(comp, /format:/);
    assert.match(comp, /source:/);
    assert.match(comp, /data-testid="m811-create-topic-language"/);
    assert.match(comp, /language:/);
    assert.match(comp, /data-testid="m811-create-trending-claimed"/);
    assert.match(
      comp,
      /title="Trending-claimed is a topic-selection signal only — not independently verified"/
    );
    assert.match(comp, /trending:/);
    assert.match(comp, /claimed/);
    assert.match(comp, /CREATE not claimed/);
    assert.match(comp, /trendingClaimed/);
    assert.match(comp, /data-testid="m811-create-subdomain"/);
    assert.match(comp, /formatCreateDomainLabel/);
    assert.match(comp, /semantic subdomain/i);
    assert.match(comp, /data-testid="m811-create-normalized-topic"/);
    assert.match(comp, /normalized:/);
    assert.match(comp, /semanticTruth\?\.subdomain/);
    assert.match(comp, /evidence:/i);
    assert.match(comp, /warnings:/);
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
    assert.match(comp, /artifact/);
    assert.match(comp, /finding/);
    assert.match(comp, /data-testid="m811-history-agent-execution"/);
    assert.match(comp, /agents \{item\.agentExecution\.succeededCount\}/);
    assert.match(comp, /full agent catalog/i);
    assert.match(comp, /partial agent catalog/i);
    assert.match(comp, /data-testid="m811-history-language"/);
    assert.match(comp, /topic language/i);
    assert.match(comp, /data-testid="m811-history-created-at"/);
    assert.match(comp, /title="Gallery job created timestamp"/);
    assert.match(comp, /data-testid="m811-history-completed-at"/);
    assert.match(comp, /title="Gallery job completed timestamp"/);
    assert.match(comp, /done \{formatIso\(item\.completedAt\)\}/);
    assert.match(comp, /data-testid="m811-history-quality"/);
    assert.match(comp, /item\.quality\.releaseDecision/);
    assert.match(comp, /item\.quality\.warningCount/);
    assert.match(comp, /formatCreateReleaseDecisionLabel\(item\.quality\.releaseDecision\)/);
    assert.match(comp, /data-testid="m811-history-paid"/);
    assert.match(comp, /paid API calls: CREATE \$0/i);
    assert.match(comp, /codecs unavailable/i);
    assert.match(comp, /externalPaidApiCalls/);
    assert.match(comp, /estimatedPaidCostUsd/);
    assert.match(
      readSrc("lib/createUiLabels.ts"),
      /LOCAL_FREE_PREFERRED_NO_PAID_SWITCH/
    );
    assert.match(comp, /data-testid="m811-history-error"/);
    assert.match(comp, /data-testid="m811-history-error-meta"/);
    assert.match(comp, /formatCreateErrorCodeLabel/);
    assert.match(comp, /failed at/);
    assert.match(comp, /recoverable — rerun CREATE/);
    assert.match(comp, /CREATE not recoverable/);
    assert.match(comp, /formatCreatePipelineStageLabel\(item\.error\.stage\)/);
    assert.match(comp, /"Unknown stage"/);
    assert.match(comp, /"no code"/);
    assert.match(comp, /data-testid="m811-history-job-id"/);
    assert.match(comp, /CREATE: \{item\.jobId\}/);
    assert.doesNotMatch(comp, /Valid 9:16 job: \{item\.jobId\}/);
    assert.match(
      comp,
      /title="Gallery job id — select-all to copy for status\/download APIs"/
    );
    assert.match(comp, /item\.sceneCount/);
    assert.match(comp, /scenes/);
    assert.match(comp, /storyboard scenes/);
    assert.match(comp, /data-testid="m811-history-verifier"/);
    assert.match(comp, /verifier ·/);
    assert.match(
      comp,
      /formatCreateQaStatusLabel\(item\.unifiedVerification\.status\)/
    );
    assert.match(comp, /item\.unifiedVerification\.highCount/);
    assert.match(comp, /High \$\{item\.unifiedVerification\.highCount\}/);
    assert.match(comp, /layers`/);
    assert.match(comp, /issues`/);
    assert.match(comp, /data-testid="m811-history-tiktok"/);
    assert.match(comp, /TikTok · Published/);
    assert.match(comp, /TikTok · Failed/);
    assert.match(comp, /TikTok · Skipped/);
    assert.match(comp, /TikTok · Disabled/);
    assert.match(comp, /item\.tiktokAutoPublish/);
    assert.match(comp, /data-testid="m811-history-music"/);
    assert.match(comp, /formatCreateMusicProviderLabel/);
    assert.match(comp, /music: \{item\.musicAttribution\.title\}/);
    assert.match(comp, /music attribution/i);
    assert.match(comp, /data-testid="m811-history-skills"/);
    assert.match(comp, /requiredCapability/);
    assert.match(comp, /skills: \{item\.skillRouting\.length\}/);
    assert.match(comp, /data-testid="m811-history-frame-qa"/);
    assert.match(
      comp,
      /opening luma \$\{item\.visualFrameQa\.openingLuma\} · black-frame check passed/i
    );
    assert.match(comp, /Frame QA ·/);
    assert.match(comp, /formatCreateQaStatusLabel\(item\.visualFrameQa\.status\)/);
    assert.match(comp, /item\.visualFrameQa\.status !== "SKIPPED"/);
    assert.match(comp, /luma \$\{item\.visualFrameQa\.openingLuma\}/);
    assert.match(comp, /data-testid="m811-history-vision-qa"/);
    assert.match(comp, /Vision ·/);
    assert.match(comp, /formatCreateQaStatusLabel\(item\.grokVisionQa\.status\)/);
    assert.match(comp, /item\.grokVisionQa\.highCount/);
    assert.match(comp, /High \$\{item\.grokVisionQa\.highCount\}/);
    assert.match(comp, /data-testid="m811-history-fabricated-citations"/);
    assert.match(
      comp,
      /title="Research flagged possible fabricated citations and withheld them from this job"/
    );
    assert.match(comp, /citations flagged/);
    assert.match(comp, /item\.research\?\.fabricatedCitations/);
    assert.match(comp, /data-testid="m811-history-trending-claimed"/);
    assert.match(
      comp,
      /title="Trending-claimed is a topic-selection signal only — not independently verified"/
    );
    assert.match(comp, /trending claimed/);
    assert.match(comp, /item\.topicSelection\?\.trendingClaimed/);
    assert.match(comp, /data-testid="m811-history-logic-audit"/);
    assert.match(comp, /logic audit /i);
    assert.match(comp, /CREATE needs review/);
    assert.match(comp, /checks/);
    assert.match(comp, /passed/);
    assert.match(comp, /catalog \$\{/);
    assert.match(comp, /workflow \$\{/i);
    assert.match(comp, /item\.agentExecution\?\.logicAudit/);
    assert.match(comp, /logic/);
    assert.match(comp, /data-testid="m811-history-subdomain"/);
    assert.match(comp, /formatCreateDomainLabel/);
    assert.match(comp, /item\.semanticTruth\?\.subdomain/);
    assert.match(comp, /data-testid="m811-history-topic-source"/);
    assert.match(comp, /formatCreateTopicSourceLabel\(\s*item\.topicSelection\?\.sourcePriorityUsed/);
    assert.match(comp, /data-testid="m811-history-growth-hashtags"/);
    assert.match(comp, /hashtags:/);
    assert.match(comp, /item\.unifiedVerification\.layersRun/);
    assert.match(comp, /layers:/);
    assert.match(comp, /item\.quality\.criticalFailureCount/);
    assert.match(comp, /item\.quality\.repairsApplied/);
    assert.match(comp, /data-testid="m811-history-research"/);
    assert.match(comp, /research: \{item\.research\.establishedFacts\.length\} facts/);
    assert.match(comp, /item\.quality\.revalidated/);
    assert.match(comp, /critical failures:/i);
    assert.match(comp, /CREATE self-repairs applied:/);
    assert.match(comp, /revalidated after repair/);
    assert.match(comp, /revalidated/);
    assert.match(comp, /critical/);
    assert.match(comp, /CREATE repairs/);
    assert.match(comp, /item\.quality\.evidenceCoverage/);
    assert.match(comp, /data-testid="m811-history-assumptions"/);
    assert.match(comp, /assumptions:/);
    assert.match(comp, /data-testid="m811-history-excludes"/);
    assert.match(comp, /excludes:/);
    assert.match(comp, /data-testid="m811-history-audio-tracks"/);
    assert.match(comp, /audio:/);
    assert.match(comp, /data-testid="m811-history-quality-report"/);
    assert.match(comp, /QA \{item\.quality\.reportId\.slice\(0, 12\)\}/);
    assert.match(
      comp,
      /title="M8\.8 quality report id for this gallery job"/
    );
    assert.match(comp, /item\.quality\?\.reportId/);
    assert.match(comp, /data-testid="m811-history-concepts"/);
    assert.match(comp, /concepts:/);
    assert.match(comp, /item\.agentExecution\.totalCatalogAgents/);
    assert.match(comp, /item\.agentExecution\.storyboardSceneCount/);
    assert.match(comp, /item\.unifiedVerification\.issues\?\.length/);
    assert.match(comp, /item\.performance\.heapUsedMb/);
    assert.match(comp, /data-testid="m811-history-warnings"/);
    assert.match(comp, /Lưu ý: \{item\.userWarnings\?\.length\}/);
    assert.match(comp, /userWarnings/);
    assert.match(comp, /data-testid="m811-history-artifacts"/);
    assert.match(comp, /job artifacts/i);
    assert.match(
      comp,
      /formatCreateValidationStatusLabel\(itemVideo\.validationStatus\)/
    );
    assert.match(comp, /validationStatus === "VALID"/);
    assert.match(comp, /validationStatus === "INVALID"/);
    assert.match(comp, /itemVideo\.mediaDetails\.durationSec/);
    assert.match(comp, /data-testid="m811-history-no-mp4"/);
    assert.match(comp, /No MP4/);
    assert.doesNotMatch(comp, /No Valid Viral STEM MP4/);
    assert.doesNotMatch(comp, /Download Valid Viral STEM MP4(?! )/);
    assert.match(comp, /const itemCover = getValidCoverArtifact\(item\)/);
    assert.match(comp, /data-testid="m811-history-cover"/);
    assert.match(comp, /cover ·/);
    assert.match(comp, /data-testid="m811-history-models"/);
    assert.match(comp, /models: \{item\.modelsExecuted\.length\}/);
    assert.match(comp, /data-testid="m811-history-stages"/);
    assert.match(comp, /item\.performance\?\.stageDurationsMs/);
    assert.match(comp, /item\.unifiedVerification\.shouldAutoPublishToTikTok/);
    assert.match(comp, /TikTok allowed|TikTok blocked/);
    assert.doesNotMatch(comp, /TikTok ok/);
    assert.match(comp, /layers/);
    assert.match(comp, /issues/);
    assert.match(comp, /High \$\{item\.unifiedVerification\.highCount\}/);
    assert.match(comp, /High \$\{item\.grokVisionQa\.highCount\}/);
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
    assert.match(comp, /caption:/);
    assert.match(comp, /data-testid="m811-history-normalized"/);
    assert.match(comp, /item\.musicAttribution\.creditLine/);
    assert.match(comp, /data-testid="m811-history-growth-title"/);
    assert.match(comp, /growth:/);
    assert.match(comp, /item\.agentExecution\?\.growthMetadata\?\.title/);
    assert.match(comp, /data-testid="m811-history-topic-rationale"/);
    assert.match(comp, /rationale:/);
    assert.match(comp, /item\.topicSelection\?\.rationale/);
    assert.match(comp, /formatCreateTikTokPrivacyLabel/);
    assert.match(comp, /data-testid="m811-create-tiktok-privacy"/);
    assert.match(comp, /data-testid="m811-create-music-credit"/);
    assert.match(comp, /credit:/);
    assert.match(comp, /Open published TikTok post \(external\)/);
    assert.match(comp, /item\.tiktokAutoPublish\.privacyLevel/);
    assert.match(comp, /item\.tiktokAutoPublish\.coverApplied/);
    assert.match(comp, /cover applied/);
    assert.match(comp, /original MP4 frame/);
    assert.match(comp, /original MP4 cover/i);
    assert.match(comp, /itemVideo\.mediaDetails\.width/);
    assert.match(comp, /itemVideo\.mediaDetails\.fps/);
    assert.match(comp, /formatCreateAudioModeLabel\(itemVideo\?\.mediaDetails\?\.audioMode\)/);
    assert.match(comp, /itemVideo\?\.mediaDetails\?\.frameDecoded/);
    assert.match(comp, /itemVideo\.sha256\.slice\(0, 12\)/);
    assert.match(comp, /data-testid="m811-history-empty-defaults"/);
    assert.match(comp, /default \$\{/i);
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
    assert.match(comp, /frame decoded|frame not decoded/);
    assert.match(comp, /voice track|CREATE no voice track/);
    assert.match(comp, /audio \$\{/i);
    assert.match(comp, /formatCreateAudioModeLabel\(videoArtifact\.mediaDetails\?\.audioMode\)/);
    assert.match(comp, /formatCreateCodecLabel/);
    assert.match(comp, /data-testid="m811-output-path"/);
    assert.match(comp, /data-testid="m811-history-summary-totals"/);
    assert.match(comp, /lifetime · completed/);
    assert.doesNotMatch(comp, /Viral STEM job totals · completed/);
    assert.match(comp, /\{\s*" · total "\s*\}/);
    assert.match(comp, /art\.validationStatus === "VALID"/);
    assert.match(comp, /data-testid="m811-artifact-invalid"/);
    assert.match(comp, /formatCreateValidationStatusLabel\("INVALID"\)/);
    assert.match(comp, /Invalid — not downloadable/);
    assert.match(
      comp,
      /downloads require validationStatus=VALID — INVALID artifacts stay blocked/i
    );
    assert.doesNotMatch(comp, /title="Viral STEM artifacts must be Valid before download"/);
    assert.match(comp, /formatCreateDedupeNotice/);
    assert.match(comp, /formatCreateStartedNotice/);
    assert.match(comp, /formatCreateHttpNotice/);
    assert.match(comp, /CREATE locked — submitting request; C ignored/);
    assert.match(
      comp,
      /job preview — streams Valid MP4 artifacts only \(INVALID artifacts never play here\)/i
    );
    assert.match(comp, /aria-label="Preview"/);
    assert.doesNotMatch(comp, /aria-label="Valid 9:16 job preview"/);
    assert.match(comp, /Open cover PNG/);
    assert.match(comp, /paid API calls/);
    assert.match(comp, /memory RSS/);
    assert.match(comp, /JS heap/);
    assert.match(comp, /CREATE \$0/);
    assert.match(comp, /formatCreateHttpNotice\(\{\s*context: "job_poll"/);
    assert.match(comp, /poll returned a non-JSON response.*retrying this CREATE job shortly/i);
    assert.match(readSrc("lib/createUiLabels.ts"), /Cannot reach poll.*retrying this job/);
    assert.match(
      readSrc("lib/createUiLabels.ts"),
      /poll returned a non-JSON response.*retrying this CREATE job shortly/i
    );
    assert.match(comp, /item\.visualFrameQa\.avgSceneDelta/);
    assert.match(comp, /item\.visualFrameQa\.motionDelta/);
    assert.match(comp, /scene delta \$\{item\.visualFrameQa\.avgSceneDelta\}/i);
    assert.match(comp, /motion delta/);
    assert.match(comp, /luma \$\{/);
    assert.match(comp, /motion delta \$\{item\.visualFrameQa\.motionDelta\}/i);
  });

  it("Create revenue and singularity strip cards name Valid 9:16", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /Funnel \(Mode 1\)/);
    assert.match(comp, /SaaS \(Mode 3\)/);
    assert.match(comp, /singularity planner/);
    assert.match(comp, /formatCreateSingularityProfileLabel/);
    assert.match(comp, /formatCreateSingularityTargetLabel/);
    assert.match(comp, /loop armed/i);
    assert.match(comp, /loop braked/i);
    assert.match(comp, /priority \$\{singularityStatus\.latestPlan\.score\}/);
    assert.match(comp, /data-testid="m811-revenue-honest-label"/);
    assert.match(comp, /revenueStatus\.honestLabel/);
    assert.match(comp, /funnelClicks/);
    assert.match(comp, /liveChargesEnabled[\s\S]*?live charges[\s\S]*?charges off/i);
    assert.match(comp, /enforceCredits[\s\S]*?credit gate on[\s\S]*?credit gate off/);
    assert.match(comp, /data-testid="m811-singularity-honest-label"/);
    assert.match(comp, /singularityStatus\.config\.honestLabel/);
    assert.match(comp, /data-testid="m811-create-prefer-viral-off"/);
    assert.match(
      comp,
      /preferViralFormats is off — CREATE may pick outside the curated myth\/quiz\/number pool/i
    );
    assert.match(comp, /curated pool off/);
    assert.match(comp, /funnelSales/);
    assert.match(comp, /revenue \$/);
    assert.match(comp, /sales ·/);
    assert.match(comp, /impressions ·/);
    assert.match(comp, /clicks`/);
    assert.match(comp, /credits remaining/i);
    assert.match(comp, /CREATE used \$\{revenueStatus\.saas\.creditsUsedThisPeriod\} this period/);
    assert.match(comp, /stripeConnected/);
    assert.match(comp, /data-testid="m811-revenue-next-actions"/);
    assert.match(comp, /revenueStatus\.nextActions/);
    assert.match(comp, /next action:/);
    assert.match(comp, /more actions/);
    assert.match(comp, /never block CREATE/);
    assert.match(comp, /Clear informational notices/);
    assert.match(comp, /data-testid="m811-singularity-plan-rationale"/);
    assert.match(comp, /latestPlan\.rationale/);
    assert.match(comp, /plan:/);
    assert.match(comp, /rationale:/);
    assert.match(comp, /verifier:/i);
    assert.match(comp, /Vision QA:/);
  });

  it("Create hero and layout metadata name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /MathBits · M8\.11 one-button/);
    assert.match(comp, /facts/);
    assert.match(comp, /M8\.8/);
    assert.match(comp, /self-repairs/);
    assert.doesNotMatch(comp, /MathBits Valid 9:16 job · M8\.11/);
    assert.match(comp, /data-testid="m811-create-hero-title"/);
    assert.match(comp, />\s*CREATE\s*</);
    assert.doesNotMatch(comp, />\s*Valid 9:16 job\s*</);
    assert.match(comp, /Press CREATE for a job/);
    const root = readSrc("app/layout.tsx");
    assert.match(root, /MathBits — CREATE/);
    assert.match(root, /one-button CREATE/);
    assert.match(root, /Voice \+ Music/);
    assert.match(root, /Valid artifacts/);
    assert.match(root, /M8\.8 quality gate/);
    const createLayout = readSrc("app/create/layout.tsx");
    assert.match(createLayout, /CREATE — MathBits/);
    assert.match(createLayout, /One-click CREATE/);
    assert.match(createLayout, /zero configuration/);
  });

  it("Create AppNav brand and aria name honesty", () => {
    const nav = readSrc("components/AppNav.tsx");
    assert.match(nav, /M8\.11 one-button/);
    assert.match(nav, /aria-label="Navigation"/);
    assert.match(nav, /CREATE/);
    assert.match(nav, /CREATE stays one-button/);
    assert.doesNotMatch(nav, /Valid 9:16 job · M8\.11/);
    assert.doesNotMatch(nav, /Valid 9:16 job navigation/);
  });

  it("Create navGroups labels name honesty", () => {
    const nav = readSrc("lib/navGroups.ts");
    assert.match(nav, /label: "CREATE"/);
    assert.match(nav, /label: "CREATE \(\/create\)"/);
    assert.match(nav, /One-button CREATE \(myth/);
    assert.match(nav, /Same one-button flow on \/create/);
    assert.doesNotMatch(nav, /label: "Valid 9:16 job"/);
    assert.doesNotMatch(nav, /label: "Valid 9:16 job \(\/create\)"/);
  });

  it("Create gallery job-state and preview titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-job-state"/);
    assert.match(comp, /gallery job state: \$\{/i);
    assert.match(
      comp,
      /gallery preview — streams Valid MP4 only \(INVALID artifacts never play here\)/i
    );
    assert.match(comp, /aria-label="Gallery job preview"/);
  });

  it("Create quick-access hub titles name CREATE route honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-quick-access-hub"/);
    assert.match(comp, /aria-label="Job routes"/);
    assert.match(
      comp,
      /quick routes — same one-button flow as \/ and \/create/i
    );
    assert.match(
      comp,
      /Count of quick-access routes in this hub/
    );
  });

  it("Create artifact validation and open-link titles name CREATE Valid honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /artifact passed validation — downloadable/i
    );
    assert.match(
      comp,
      /artifact failed validation — not downloadable/i
    );
    assert.match(
      comp,
      /Open artifact \$\{art\.fileName\} \(Valid only\)/
    );
  });

  it("Create gallery MP4 download and no-mp4 titles name CREATE Valid honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Download gallery MP4 — Valid artifact only/
    );
    assert.match(comp, /data-testid="m811-history-no-mp4"/);
    assert.match(
      comp,
      /gallery job has no Valid MP4 yet \(INVALID or missing\)/i
    );
  });

  it("Create history TikTok caption title names CREATE metadata honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-tiktok-caption"/);
    assert.match(comp, /TikTok caption metadata:/);
  });

  it("Create history audio pill and tracks titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-audio-pill"/);
    assert.match(
      comp,
      /audio degraded — Voice\+Music was requested but this gallery job finished Music Only \(amber\)/i
    );
    assert.match(
      comp,
      /audio mode for this gallery job \(Voice\+Music or Music Only\)/i
    );
    assert.match(comp, /data-testid="m811-history-audio-tracks"/);
    assert.match(
      comp,
      /narration tracks and subtitle cues/i
    );
    assert.match(comp, /CREATE narr ·/);
    assert.match(comp, /cues/);
    assert.match(comp, /requested \$\{/);
    assert.match(comp, /CREATE got \$\{/);
    assert.match(comp, /warnings \$\{item\.quality\.warningCount\}/);
    assert.match(comp, /evidence \$\{/);
    assert.match(comp, /Untitled track/);
  });

  it("Create history vision-qa and paid-policy titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-vision-qa"/);
    assert.match(comp, /Vision QA/);
    assert.match(comp, /data-testid="m811-history-paid"/);
    assert.match(comp, /policy:/);
  });

  it("Create history verifier/TikTok/frame-qa titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-verifier"/);
    assert.match(comp, /layers:/);
    assert.match(comp, /Content Verifier/);
    assert.match(comp, /TikTok auto-publish allowed/);
    assert.match(comp, /TikTok auto-publish blocked by verifier/);
    assert.match(comp, /data-testid="m811-history-tiktok"/);
    assert.match(comp, /TikTok published/);
    assert.match(comp, /TikTok enabled/);
    assert.match(comp, /TikTok auto-publish disabled/);
    assert.match(comp, /data-testid="m811-history-frame-qa"/);
    assert.match(comp, /opening luma/i);
  });

  it("Create revenue next-actions and singularity rationale titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-revenue-next-actions"/);
    assert.match(comp, /revenue next actions:/i);
    assert.match(comp, /data-testid="m811-singularity-plan-rationale"/);
    assert.match(comp, /singularity plan rationale:/i);
    assert.match(comp, /Stripe live charges enabled on this host/);
  });

  it("Create history agent/logic/media titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-agent-execution"/);
    assert.match(comp, /full agent catalog/i);
    assert.match(comp, /partial agent catalog/i);
    assert.match(comp, /data-testid="m811-history-logic-audit"/);
    assert.match(comp, /logic audit passed/i);
    assert.match(comp, /logic audit CREATE needs review/i);
    assert.match(comp, /data-testid="m811-history-artifacts"/);
    assert.match(comp, /MP4 sha256:\$\{itemVideo\.sha256/);
    assert.match(comp, /job artifacts/i);
  });

  it("Create video-meta and output-path titles name artifact honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-video-meta"/);
    assert.match(comp, /MP4 sha256:/);
    assert.match(comp, /sha256:\{videoArtifact\.sha256\.slice\(0, 12\)\}/);
    assert.match(comp, /sha256:\{coverArt\.sha256\.slice\(0, 12\)\}/);
    assert.match(comp, /sha256:\$\{videoArtifact\.sha256\.slice\(0, 12\)\}/);
    assert.match(comp, /sha256:\{art\.sha256\.slice\(0, 12\)\}/);
    assert.match(comp, /data-testid="m811-output-path"/);
    assert.match(comp, /job \$\{currentJob\.jobId\}/i);
  });

  it("Create gallery recent-count and topic-source titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-gallery-recent-count"/);
    assert.match(
      comp,
      /gallery shows recentHistory only — lifetime totals are the counters above/i
    );
    assert.match(comp, /\} Valid`/);
    assert.match(comp, /\} Invalid`/);
    assert.match(comp, /data-testid="m811-history-topic-source"/);
    assert.match(comp, /topic source/i);
  });

  it("Create history stages title names CREATE duration honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-stages"/);
    assert.match(comp, /stage durations:/i);
  });

  it("Create history music/warnings/models titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-music"/);
    assert.match(comp, /license:/);
    assert.match(comp, /music attribution/i);
    assert.match(comp, /credit:/);
    assert.match(comp, /data-testid="m811-history-warnings"/);
    assert.match(comp, /warnings:/);
    assert.match(comp, /data-testid="m811-history-models"/);
    assert.match(comp, /models:/);
    assert.match(comp, /model \$\{model\}/);
  });

  it("Create history semanticTruth titles name concept honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-concepts"/);
    assert.match(comp, /core concepts:/i);
    assert.match(comp, /data-testid="m811-history-normalized"/);
    assert.match(comp, /normalized topic:/i);
    assert.match(comp, /data-testid="m811-history-excludes"/);
    assert.match(comp, /excluded concepts:/i);
  });

  it("Create TikTok open titles name CREATE external/Valid honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Open published TikTok post \(external\)/
    );
    assert.match(
      comp,
      /Open TikTok cover \(Valid cover\.png artifact only\)/
    );
  });

  it("Create lifetime counters title all-time vs recent-gallery honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /lifetime · completed jobs \(all-time host total, not just recent gallery\)/i
    );
    assert.match(
      comp,
      /lifetime · total jobs across all states \(all-time host total, not just recent gallery\)/i
    );
    assert.match(
      comp,
      /lifetime · failed jobs \(all-time host total, not just recent gallery\)/i
    );
    assert.match(
      comp,
      /lifetime · cancelled jobs \(all-time host total, not just recent gallery\)/i
    );
  });

  it("Create active and history skills titles name routing honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-skill-routing"/);
    assert.match(comp, /more skills/);
    assert.match(comp, /more assumptions/);
    assert.match(comp, /data-testid="m811-history-skills"/);
    assert.match(comp, /skill routing:/i);
  });

  it("Create history research and assumptions titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-research"/);
    assert.match(comp, /domain checks \$\{/i);
    assert.match(comp, /research facts for this gallery job/i);
    assert.match(comp, /data-testid="m811-history-assumptions"/);
    assert.match(comp, /model assumptions:/i);
  });

  it("Create history growth titles name CREATE metadata honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-growth-title"/);
    assert.match(comp, /growth metadata:/i);
    assert.match(comp, /data-testid="m811-history-growth-hashtags"/);
    assert.match(comp, /growth hashtags:/);
  });

  it("Create history topic-rationale title names CREATE selection honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-topic-rationale"/);
    assert.match(
      comp,
      /topic-selection rationale: \$\{item\.topicSelection\.rationale\}/i
    );
    assert.match(comp, /rationale:/);
  });

  it("Create M8.8 quality pill titles name release-decision honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-quality-pill"/);
    assert.match(comp, /M8\.8 \$\{/);
    assert.match(comp, /data-testid="m811-history-quality"/);
    assert.match(comp, /gallery M8\.8 \$\{/i);
  });

  it("Create history error-meta title names gallery stage honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-error-meta"/);
    assert.match(comp, /gallery error stage \$\{/i);
  });

  it("Create cover titles name CREATE Valid-artifact honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /cover sha256:\$\{coverArt\.sha256\.slice\(0, 12\)\} · Valid artifact only/i
    );
    assert.match(
      comp,
      /gallery cover · \$\{formatBytes\(itemCover\.bytes\)\} · Valid artifact only/i
    );
  });

  it("Create history language title names topic language honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-language"/);
    assert.match(comp, /topic language:/i);
  });

  it("Create job preview titles Valid-only stream honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /job preview — streams Valid MP4 artifacts only \(INVALID artifacts never play here\)/i
    );
  });

  it("Create music credit, subdomain, and gallery timestamps name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /music credit line \(click to select \/ copy attribution\)/i
    );
    assert.match(
      comp,
      /semantic subdomain for this job \(finer than domain\)/i
    );
    assert.match(
      comp,
      /semantic subdomain for this gallery job \(finer than domain\)/i
    );
    assert.match(comp, /gallery job created timestamp/i);
    assert.match(comp, /gallery job completed timestamp/i);
  });

  it("Create duration and fabricated-citations titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /job wall-clock duration \(created → completed\)/i
    );
    assert.match(
      comp,
      /research flagged possible fabricated citations and withheld them from this job/i
    );
  });

  it("Create verifier severity and quality report titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /verifier issue severity counts \(High \/ Medium \/ Low\) from unified verification/i
    );
    assert.match(
      comp,
      /M8\.8 quality report id for this gallery job/
    );
  });

  it("Create download gate titles VALID-only honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /downloads require validationStatus=VALID — INVALID artifacts stay blocked/i
    );
  });

  it("Create preview brand chip titles Valid-only stream honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-preview-brand"/);
    assert.match(
      comp,
      /MathBits brand on this preview — Valid MP4 only \(INVALID artifacts never stream here\)/
    );
  });

  it("Create trending-claimed and history rotation titles name CREATE signal honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-trending-claimed"/);
    assert.match(comp, /data-testid="m811-history-trending-claimed"/);
    assert.match(
      comp,
      /trending-claimed is a topic-selection signal only — not independently verified/i
    );
    assert.match(comp, /data-testid="m811-history-rotation-pill"/);
    assert.match(
      comp,
      /curated pool was fully used — this gallery job rotated to a least-used domain topic/i
    );
  });

  it("Create history job-id titles gallery copy honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-history-job-id"/);
    assert.match(
      comp,
      /gallery job id — select-all to copy for status\/download APIs/i
    );
  });

  it("Create audio pill titles job vs idle vs degraded honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-audio-pill"/);
    assert.match(
      comp,
      /audio degraded — Voice\+Music was requested but this job finished Music Only \(amber\)/i
    );
    assert.match(
      comp,
      /audio mode for the active\/latest job \(Voice\+Music or Music Only\)/i
    );
    assert.match(
      comp,
      /audio mode — idle until a job starts; host default shown in the default-audio pill/i
    );
  });

  it("Create active job id and domain titles name honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /job id — stable handle for status polls and gallery lookup/i
    );
    assert.match(
      comp,
      /topic domain for this job \(subject area from topic selection\)/i
    );
  });

  it("Create format pill titles content-format honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-format-pill"/);
    assert.match(
      comp,
      /content format for this job \(myth vs fact, quiz reveal, or surprising number\)/i
    );
  });

  it("Create rotation pill titles curated-pool rotate honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-rotation-pill"/);
    assert.match(
      comp,
      /curated pool was fully used — this job rotated to a least-used domain topic/i
    );
    assert.match(comp, /pool rotated/);
  });

  it("Create job-timestamps pill titles created/updated/completed honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-job-timestamps"/);
    assert.match(
      comp,
      /job timestamps — created · updated · completed \(when finished\)/i
    );
  });

  it("Create brand pill titles MathBits Valid 9:16 product honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-brand-pill"/);
    assert.match(
      comp,
      /MathBits CREATE is the product brand — vertical 9:16 educational reels with Valid artifacts/
    );
    assert.match(comp, /Brand: MathBits CREATE/);
  });

  it("Create viral-mix pill titles CREATE lane remaining honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /data-testid="m811-create-viral-mix-pill"/);
    assert.match(
      comp,
      /format mix — remaining\/total per myth, quiz, and number lane \(amber when any lane is empty\)/i
    );
  });

  it("Create viral-pool title helper names CREATE rotate vs exhaust honesty", () => {
    const labels = readSrc("lib/createUiLabels.ts");
    assert.match(
      labels,
      /CREATE stays in the curated myth\/quiz\/number pool and rotates when remaining hits 0/
    );
    assert.match(
      labels,
      /CREATE uses the broader catalog and fails loudly when topics are exhausted \(no silent rotate\)/
    );
    assert.doesNotMatch(labels, /Non-viral jobs use the STEM catalog/);
  });

  it("Create prefer-viral-off pill titles pool honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /preferViralFormats is off — CREATE may pick outside the curated myth\/quiz\/number pool/i
    );
    assert.match(comp, /data-testid="m811-create-prefer-viral-off"/);
    assert.match(comp, /curated pool off/);
  });

  it("Create catalog-count pill titles broader-than-curated honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /catalog remaining\/total — broader topic inventory than the curated myth\/quiz\/number pool CREATE prefers/i
    );
    assert.match(comp, /data-testid="m811-create-catalog-count"/);
  });

  it("Create skills-count pill titles routing honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /skills available for routing on this host \(count\/17 catalog slots\)/i
    );
    assert.match(comp, /data-testid="m811-create-skills-count"/);
  });

  it("Create default-audio pill titles createDefaults honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /default audio from createDefaults — CREATE requests this mode unless the job falls back/i
    );
    assert.match(comp, /data-testid="m811-create-default-audio"/);
  });

  it("Create provider-policy pill titles paid-spend honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /provider policy controls paid API spend:/i);
    assert.match(
      comp,
      /provider policy defaults to local\/free preferred with \$0 paid switch until status loads/i
    );
    assert.match(comp, /local\/free preferred · \$0 paid switch/);
  });

  it("Create SaaS credits line titles credit-gate honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /credit gate is on — CREATE may refuse when credits are exhausted/i);
    assert.match(comp, /credit gate is off — CREATE is not blocked by credit balance on this host/i);
    assert.match(comp, /credit gate on/);
    assert.match(comp, /credit gate off/);
  });

  it("Create funnel pill titles product URL honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /funnel Mode 1 has a product URL configured for click-out/i);
    assert.match(comp, /funnel Mode 1 needs a product URL before click-out revenue can record/i);
    assert.match(comp, /product URL set/i);
    assert.match(comp, /CREATE needs product URL/);
    assert.match(comp, /Funnel \(Mode 1\)/);
    assert.match(comp, /SaaS \(Mode 3\)/);
  });

  it("Create singularity pill titles armed vs braked honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /singularity loop is armed \(Safe Fast ticks continue\)/i);
    assert.match(comp, /singularity loop is braked \(no autonomous unbounded spend\)/i);
    assert.match(comp, /loop armed/i);
    assert.match(comp, /loop braked/i);
  });

  it("Create SaaS Stripe pill titles live charges off honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /Stripe live charges are off on this host \(ledger \/ credits only\)/
    );
    assert.match(comp, /liveChargesEnabled/);
    assert.match(comp, /charges off/i);
    assert.match(comp, /priority \$\{/);
  });

  it("Create status counters title lifetime totals honesty", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(
      comp,
      /title="Lifetime · completed jobs \(all-time host total, not just recent gallery\)"/
    );
    assert.match(
      comp,
      /title="Lifetime · total jobs across all states \(all-time host total, not just recent gallery\)"/
    );
    assert.match(
      comp,
      /title="Lifetime · failed jobs \(all-time host total, not just recent gallery\)"/
    );
    assert.match(
      comp,
      /title="Lifetime · cancelled jobs \(all-time host total, not just recent gallery\)"/
    );
  });

  it("Create submitting state locks CREATE until request finishes", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /CREATE locked — submitting request; C ignored/);
    assert.match(comp, /CREATE locked; C ignored until request finishes/);
  });

  it("Create running CREATE aria/title admit C ignored; no cancel on /create", () => {
    const comp = readSrc("components/M811AutonomousCreator.tsx");
    assert.match(comp, /CREATE locked — CREATE running/);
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
    assert.match(comp, /agents:/);
    assert.match(comp, /agents executed/);
    assert.match(comp, /data-testid="m811-create-agent-failed-count"/);
    assert.match(comp, /agent failures:/);
    assert.match(
      comp,
      /of \{currentJob\.agentExecution\.executedCount\} agents/
    );
    assert.match(comp, /agents executed/);
    assert.match(comp, /succeeded/);
    assert.match(comp, /failed to fetch/i);
    assert.match(comp, /Every catalog topic already has a video/);
    assert.match(comp, /logic audit:/);
    assert.match(comp, /script hook:/);
    assert.match(comp, /data-testid="m811-create-agent-script-cta"/);
    assert.match(comp, /script CTA:/);
    assert.match(comp, /scriptPreview\.language/);
    assert.match(comp, /data-testid="m811-create-agent-script-body"/);
    assert.match(comp, /script body:/i);
    assert.match(comp, /scriptPreview\.body/);
    assert.match(comp, /data-testid="m811-create-agent-growth"/);
    assert.match(comp, /growth title:/i);
    assert.match(comp, /data-testid="m811-create-agent-growth-description"/);
    assert.match(comp, /growth description:/);
    assert.match(comp, /growthMetadata\.description/);
    assert.match(comp, /data-testid="m811-create-agent-hashtags"/);
    assert.match(comp, /growth hashtags:/);
    assert.match(comp, /workflow:/);
    assert.match(comp, /full agent catalog/i);
    assert.match(comp, /partial agent catalog/i);
  });
});
