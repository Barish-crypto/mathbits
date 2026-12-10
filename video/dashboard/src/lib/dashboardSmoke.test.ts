import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "../app");

function read(rel: string): string {
  return fs.readFileSync(path.join(appRoot, rel), "utf8");
}

function readCreateStudioTree(): string {
  const parts = [read("../components/CreateUnifiedStudio.tsx")];
  const subDir = path.join(appRoot, "../components/create-studio");
  if (fs.existsSync(subDir)) {
    for (const file of fs.readdirSync(subDir).sort()) {
      if (file.endsWith(".ts") || file.endsWith(".tsx")) {
        parts.push(fs.readFileSync(path.join(subDir, file), "utf8"));
      }
    }
  }
  return parts.join("\n");
}

describe("Dashboard Brand/VS smoke (route + page wiring)", () => {
  it("Brand API proxies exist for GET/PUT preference", () => {
    const brandSettings = read("api/settings/brand/route.ts");
    assert.match(brandSettings, /proxyToBackend\("\/api\/settings\/brand"\)/);
    assert.match(brandSettings, /method:\s*"PUT"/);
    const brandsList = read("api/brands/route.ts");
    assert.match(brandsList, /\/api\/brands/);
    const brandsId = read("api/brands/[id]/route.ts");
    assert.match(brandsId, /\/api\/brands\//);
  });

  it("Virtual Studio status/list/plan/produce proxies exist", () => {
    assert.match(read("api/virtual-studio/status/route.ts"), /\/api\/virtual-studio\/status/);
    assert.match(read("api/virtual-studio/list/route.ts"), /\/api\/virtual-studio\/outputs/);
    assert.match(read("api/virtual-studio/plan/route.ts"), /method:\s*"POST"/);
    assert.match(read("api/virtual-studio/produce/route.ts"), /\/api\/virtual-studio\/produce/);
    assert.match(read("api/virtual-studio/video/[id]/route.ts"), /\/api\/virtual-studio\/video\//);
  });

  it("Settings Brand tab + VS honesty wiring present in pages", () => {
    const settings = read("settings/page.tsx");
    assert.match(settings, /Brand mặc định|fetchBrandPreference|activeTab === "brand"/);
    assert.match(settings, /brandNoHook|brandHelp|uiCopy\.settings/);
    assert.doesNotMatch(settings, /settings-hook|Hook style|Script template/);
    assert.doesNotMatch(settings, /ttsCircuitAlertLines|Gemini \(trial/);
    assert.doesNotMatch(settings, /activeTab === "budgets"|activeTab === "providers"/);
    assert.match(settings, /epidemicMusicUiFromProvider|\/api\/audio\/status/);
    assert.match(settings, /epidemicKeyFile|epidemicDocs|epidemicRefresh/);
    const vs = read("virtual-studio/page.tsx");
    assert.match(vs, /parseProduceHonesty/);
    assert.match(vs, /failReasons/);
    assert.match(vs, /honesty\.label/);
    assert.match(vs, /formatSpendUsd|formatFfprobeDuration|formatShotTimeRange|formatFovDeg/);
    assert.match(vs, /<video/);
    assert.match(vs, /Open MP4 deep-link/);
  });

  it("Visual cache bytes and Analysis stamps guard NaN toFixed", () => {
    const visual = read("visual/page.tsx");
    assert.match(visual, /Number\.isFinite\(status\.cache\.bytes\)/);
    assert.match(visual, /Number\.isFinite\(status\.visualScorePass\)/);
    assert.match(visual, /Number\.isFinite\(status\.cache\.entries\)/);
    assert.match(read("analysis/page.tsx"), /Number\.isFinite\(t\)/);
    assert.match(read("analysis/page.tsx"), /formatOptionalMetric\(coverage\.sampleCount\)/);
  });

  it("Create studio form requires topic field (smoke — preserved at /studio)", () => {
    const create = read("studio/page.tsx");
    assert.match(create, /topic/i);
    assert.match(create, /required|trim\(\)|!topic|Topic/i);
    assert.match(create, /FREE_PRODUCE_ACCEPT_TIMEOUT_MS|freeProduceProgressHint|async: true/);
    assert.match(create, /clampCreateDurationSec|CREATE_DURATION_|durationTarget:/);
    assert.match(create, /type=\"number\"|type='number'/);
    assert.doesNotMatch(create, /Thường 30–90 giây/);
    assert.doesNotMatch(create, /hookStyle|Hook style/);
  });

  it("Publish proxy remains (Settings UI dropped dry-run — MathBits never posts TikTok)", () => {
    const publish = read("api/publish/route.ts");
    assert.match(publish, /\/api\/publish/);
    assert.match(publish, /POST/);
    assert.doesNotMatch(read("settings/page.tsx"), /Publisher dry-run|buildPublisherDryRunBody/);
  });

  it("Settings System shows /health stamp probe", () => {
    assert.match(read("api/health/route.ts"), /\/health/);
    const settings = read("settings/page.tsx");
    assert.match(settings, /Backend \/health stamp/);
    assert.match(settings, /commitShort/);
    assert.match(settings, /Refresh health/);
    assert.match(settings, /Number\.isFinite\(t\)/);
  });

  it("Settings System shows real /api/ops/resources readout", () => {
    assert.match(read("api/ops/resources/route.ts"), /\/api\/ops\/resources/);
    const settings = read("settings/page.tsx");
    assert.match(settings, /Host resources \(\/api\/ops\/resources\)/);
    assert.match(settings, /Refresh resources/);
    assert.match(settings, /gpuClaim/);
    assert.doesNotMatch(settings, /fake.?gauge|placeholder.?%|99% GPU/i);
  });

  it("Settings System wires M18 Autonomous Ops proxies (real-data control plane)", () => {
    assert.match(read("api/ops/autonomous/route.ts"), /\/api\/ops\/autonomous/);
    assert.match(read("api/ops/pause/route.ts"), /\/api\/ops\/pause/);
    assert.match(read("api/ops/emergency-stop/route.ts"), /\/api\/ops\/emergency-stop/);
    assert.match(read("api/ops/backup-verify/route.ts"), /\/api\/ops\/backup-verify/);
    assert.match(read("api/scheduler/daily/pause/route.ts"), /\/api\/scheduler\/daily\/pause/);
    const settings = read("settings/page.tsx");
    assert.match(settings, /Autonomous Ops \(\/api\/ops\/autonomous\)/);
    assert.match(settings, /emergencyStopped|Emergency Stop/);
    assert.match(settings, /mocked/i);
    assert.doesNotMatch(settings, /20 videos\/day sustained|dual.?xeon.?120/i);
  });

  it("Analysis FE proxies + evidence honesty wiring", () => {
    assert.match(read("api/analysis/status/route.ts"), /\/api\/analysis\/status/);
    assert.match(read("api/analysis/jobs/route.ts"), /\/api\/analysis\/jobs/);
    assert.match(read("api/analysis/jobs/[id]/route.ts"), /\/api\/analysis\/jobs\//);
    assert.match(read("api/analysis/run/route.ts"), /\/api\/analysis\/run/);
    const page = read("analysis/page.tsx");
    assert.match(page, /lifecycleHonesty/);
    assert.match(page, /extractDurationSubtitleIntegrity/);
    assert.match(page, /PARTIAL/);
    assert.match(page, /qualityStatus/);
    assert.match(page, /COMPLETED ≠ PASS|jobCompletedMeansQualityPass|COMPLETED.*PASS/i);
    assert.match(page, /Number\.isFinite\(val\)/);
    assert.match(page, /Number\.isFinite\(b\.score\)/);
    assert.match(page, /formatOptionalMetric/);
    assert.match(page, /formatOptionalMetric\(integrity\.mediaDurationSec\)/);
  });

  it("Jobs page shows async in-flight banner wiring", () => {
    const jobs = read("jobs/page.tsx");
    assert.match(jobs, /inFlightBannerText|countInFlightJobs/);
    assert.match(jobs, /jobsPollIntervalMs/);
    assert.match(jobs, /async/);
    assert.match(jobs, /parseFetchJson/);
    assert.match(jobs, /setJobs\(\[\]\)/);
  });

  it("QA/Publishing/Audio use parseFetchJson + show errors", () => {
    const qa = read("qa/page.tsx");
    assert.match(qa, /parseFetchJson/);
    assert.match(qa, /\{error &&/);
    const publishing = read("publishing/page.tsx");
    assert.match(publishing, /parseFetchJson/);
    assert.match(publishing, /\{error &&/);
    assert.match(read("audio/page.tsx"), /parseFetchJson/);
    assert.match(read("content/page.tsx"), /parseFetchJson/);
    assert.match(read("visual/page.tsx"), /parseFetchJson/);
    assert.match(read("prompts/page.tsx"), /parseFetchJson/);
  });

  it("Jobs produce banner + Prompts MOCK honesty", () => {
    const detail = read("jobs/[id]/page.tsx");
    assert.match(detail, /produceBannerTone/);
    assert.match(detail, /produceBannerClass/);
    assert.match(detail, /setJob\(null\)/);
    assert.match(detail, /useUiLang|uiCopy\.jobs/);
    assert.match(detail, /qaFailedBanner|qaFailedHint/);
    const jobsList = read("jobs/page.tsx");
    assert.match(jobsList, /statusLegend/);
    const prompts = read("prompts/page.tsx");
    assert.match(prompts, /MOCK MCP/);
    assert.match(prompts, /status\.mock/);
  });

  it("Home/Settings/Analysis use parseFetchJson", () => {
    assert.match(read("studio-home/page.tsx"), /parseFetchJson/);
    assert.match(read("dashboard/page.tsx"), /parseFetchJson/);
    assert.match(read("settings/page.tsx"), /parseFetchJson/);
    assert.match(read("analysis/page.tsx"), /parseFetchJson/);
  });

  it("Home studio is MathBits visualize → TikTok (learning hubs not primary)", () => {
    const home = read("studio-home/page.tsx");
    assert.match(home, /useUiLang|uiCopy\.home/);
    assert.match(home, /\/api\/stats/);
    assert.match(home, /CREATE_SUBJECT_GROUPS|ALGORITHM_TOPIC_SUGGESTIONS|create\?topic=/);
    assert.doesNotMatch(home, /Free Providers|Provider board/i);
    assert.doesNotMatch(home, /\/api\/knowledge\/taxonomy/);
    assert.doesNotMatch(home, /12.agent|12-agent/i);
    const locale = read("../lib/uiLocale.ts");
    assert.match(locale, /Algorithm Engine|MathBits|TikTok|xuất reel/i);
    assert.match(locale, /Simulation|music_only|Algorithm Engine|f\(t\)/i);
    assert.match(locale, /1 board|single-board|một board/i);
    assert.match(locale, /15–120s|20–25s|20-25s|không hook/i);
    assert.match(locale, /UI_LANG_STORAGE_KEY|primaryNav/);
    const create = read("studio/page.tsx");
    assert.match(
      create,
      /CREATE_SUBJECT_GROUPS|ALGORITHM_TOPIC_SUGGESTIONS|music_only|1 board|single-board|free-produce/i
    );
    assert.match(create, /20|22|25/);
    assert.match(create, /LangSwitch|useUiLang|uiCopy\.create/);
    assert.match(locale, /không cần hook|Không hook|No hook|no hook needed/i);
    assert.doesNotMatch(create, /hookStyle|Hook style|Script template|hook → giải thích/i);
    assert.doesNotMatch(create, /CharacterDesigner|VoiceEditorAgent|PublisherAgent/i);
    const nav = read("../components/AppNav.tsx");
    assert.match(nav, /MathBits/);
    assert.match(nav, /LangSwitch|useUiLang/);
    assert.doesNotMatch(nav, /\bMore\b/);
    assert.doesNotMatch(nav, /PRODUCE|INTELLIGENCE/);
    assert.match(read("../lib/navGroups.ts"), /\/knowledge/);
    assert.match(read("explore/ExplorePageInner.tsx"), /\/api\/knowledge\/objects/);
    assert.match(read("knowledge/[id]/page.tsx"), /\/api\/knowledge\/objects\//);
    const knowledge = read("knowledge/page.tsx");
    assert.match(knowledge, /useUiLang|uiCopy\.knowledge/);
    assert.match(knowledge, /algo-binary-search|Binary Search|demoBinary/i);
    assert.match(knowledge, /demoMerge|merge sort/i);
    assert.match(knowledge, /domainCount|9-agent|freeOnlyLive/i);
    assert.doesNotMatch(knowledge, /12 knowledge domains/);
    assert.match(home, /domainsTitle|domainsBlurb/);
    assert.match(locale, /domainsBlurb|metaDomains|M4\.2/);
    const settings = read("settings/page.tsx");
    assert.match(settings, /LangSwitch|uiCopy\.settings/);
  });

  it("Ops dashboard product home is MathBits not legacy Knowledge primary", () => {
    const dash = read("dashboard/page.tsx");
    assert.match(dash, /MathBits/);
    assert.match(dash, /LangSwitch|useUiLang|uiCopy\.dashboard/);
    assert.match(dash, /music_only|15–120s|20–25s|không hook|productMeta/i);
    assert.match(dash, /href=\"\/create\"|linkCreate/);
    assert.match(dash, /href=\"\/jobs\"|linkJobs/);
    assert.doesNotMatch(dash, /Free production board/);
    assert.doesNotMatch(dash, /Product home is[\s\S]*Knowledge Universe/);
  });

  it("Create meta + topic suggestions have no 15s framing", () => {
    const create = read("studio/page.tsx");
    assert.match(create, /uiCopy\.create.*metaLine|metaLine/);
    assert.doesNotMatch(create, /15\s*giây|15s\b/);
    const navGroups = read("../lib/navGroups.ts");
    assert.match(navGroups, /CREATE_SUBJECT_GROUPS|ALGORITHM_TOPIC_SUGGESTIONS/);
    assert.doesNotMatch(navGroups, /15\s*giây|15s\b/);
    const catalog = read("../lib/createSubjectCatalog.ts");
    assert.match(catalog, /Merge Sort chia để trị/);
    assert.match(catalog, /Bubble Sort hoạt động thế nào/);
    assert.match(catalog, /BFS vs DFS/);
    assert.match(catalog, /id: \"mathematics\"/);
    assert.match(catalog, /gradeMin|GRADE_LEVELS|subjectGroupsForGrade/);
    assert.match(catalog, /Cấu trúc tế bào|hệ Mặt Trời|Đạo hàm/i);
    assert.match(create, /subjectFilter|gradeLevel|GRADE_LEVELS|buildGradeStyleHint/);
    const locale = read("../lib/uiLocale.ts");
    assert.match(locale, /metaLine/);
    assert.match(locale, /dashboard:/);
    assert.match(locale, /algo-merge-sort|Merge Sort/i);
    assert.match(locale, /gradeLabel|lớp 6|grades 6/i);
    assert.match(create, /PROGRESS_KEYS|progress1|progressFoot/);
  });

  it("Virtual Studio + Analytics use parseFetchJson", () => {
    assert.match(read("virtual-studio/page.tsx"), /parseFetchJson/);
    assert.doesNotMatch(read("virtual-studio/page.tsx"), /async function parseJson/);
    assert.match(read("analytics/page.tsx"), /parseFetchJson/);
  });

  it("Content plan sends durationSec alias", () => {
    const content = read("content/page.tsx");
    assert.match(content, /durationSec/);
    assert.match(content, /durationTargetSec/);
    assert.match(content, /15.*120|min=\{15\}/);
  });

  it("poll pages clear stale data on fetch error", () => {
    assert.match(read("jobs/page.tsx"), /jobsRef\.current = \[\]/);
    assert.match(read("analysis/page.tsx"), /setJob\(null\)/);
    assert.match(read("virtual-studio/page.tsx"), /setStatus\(null\)/);
    assert.match(read("prompts/page.tsx"), /setHits\(\[\]\)/);
    assert.match(read("rendering/page.tsx"), /setJobs\(\[\]\)/);
    assert.match(read("qa/page.tsx"), /setRuns\(\[\]\)/);
    assert.match(read("publishing/page.tsx"), /setAccounts\(\[\]\)/);
  });

  it("Settings/Content/Audio/Visual clear plan state on error", () => {
    assert.match(read("settings/page.tsx"), /setBoard\(null\)/);
    assert.match(read("settings/page.tsx"), /setAudioStatus\(null\)/);
    assert.match(read("content/page.tsx"), /setReport\(null\)/);
    assert.match(read("audio/page.tsx"), /setPlan\(null\)/);
    assert.match(read("visual/page.tsx"), /setPlans\(null\)/);
  });

  it("intelligence status mounts clear status on fetch error", () => {
    assert.match(read("prompts/page.tsx"), /setStatus\(null\)/);
    assert.match(read("content/page.tsx"), /setStatus\(null\)/);
    assert.match(read("audio/page.tsx"), /setStatus\(null\)/);
    assert.match(read("visual/page.tsx"), /setStatus\(null\)/);
  });

  it("VS plan and Prompts workflows clear prior output on error", () => {
    const vs = read("virtual-studio/page.tsx");
    assert.match(vs, /setPlan\(null\)/);
    assert.match(vs, /setPreviewJobId\(null\)/);
    const prompts = read("prompts/page.tsx");
    assert.match(prompts, /setHints\(null\)/);
  });

  it("Audio/Visual plan clears error + prior plan at start", () => {
    assert.match(read("audio/page.tsx"), /setError\(null\)/);
    assert.match(read("audio/page.tsx"), /setPlan\(null\)/);
    assert.match(read("visual/page.tsx"), /setError\(null\)/);
    assert.match(read("visual/page.tsx"), /setPlans\(null\)/);
  });

  it("Analysis rejects non-ok run even if job blob present", () => {
    const analysis = read("analysis/page.tsx");
    assert.match(analysis, /if \(!ok\) throw/);
    assert.match(analysis, /missing job/);
    assert.doesNotMatch(analysis, /!ok && !data\?\.job/);
  });

  it("Jobs clears lastRefresh on poll error; render retry clears notice on fail", () => {
    assert.match(read("jobs/page.tsx"), /setLastRefresh\(""\)/);
    const rendering = read("rendering/page.tsx");
    assert.match(rendering, /setError\(""\)/);
    assert.match(rendering, /setNotice\(""\)/);
  });

  it("Settings daily plan clears on scheduler error; Prompts clear planNote", () => {
    const settings = read("settings/page.tsx");
    assert.match(settings, /setDailyPlan\(null\)/);
    const prompts = read("prompts/page.tsx");
    assert.match(prompts, /setPlanNote\(null\)/);
  });

  it("Prompts ranked scores guard NaN relevance/fit/safety", () => {
    const prompts = read("prompts/page.tsx");
    assert.match(prompts, /Number\.isFinite\(h\.relevanceScore\)/);
    assert.match(prompts, /Number\.isFinite\(h\.shortFormFit\)/);
    assert.match(prompts, /Number\.isFinite\(h\.safetyScore\)/);
  });

  it("Create/Settings clear brand pack state on load error", () => {
    const create = read("studio/page.tsx");
    assert.match(create, /setBrand\(null\)/);
    assert.match(create, /setPick\(null\)/);
    assert.match(create, /setBrandList\(\[\]\)/);
    const settings = read("settings/page.tsx");
    assert.match(settings, /setBrandList\(\[\]\)/);
    assert.match(settings, /setBrandPick\(null\)/);
  });

  it("Job detail mounts video only when hasVideo/output_url", () => {
    const detail = read("jobs/[id]/page.tsx");
    assert.match(detail, /const showVideo = !!\(job\?\.production\?\.hasVideo \|\| job\?\.render\?\.output_url\)/);
    assert.match(detail, /terminalWithoutVideo/);
    assert.match(read("../lib/uiLocale.ts"), /hasVideo\/output_url/);
    assert.match(detail, /Number\.isFinite\(Date\.parse\(job\.created_at\)\)/);
    assert.match(detail, /Number\.isFinite\(Date\.parse\(job\.updated_at\)\)/);
    assert.match(detail, /Number\.isFinite\(job\.duration_target\)/);
  });

  it("list pages guard Invalid Date timestamps", () => {
    assert.match(read("jobs/page.tsx"), /Number\.isFinite\(Date\.parse\(job\.created_at\)\)/);
    assert.match(read("rendering/page.tsx"), /Number\.isFinite\(Date\.parse\(job\.created_at\)\)/);
    assert.match(read("publishing/page.tsx"), /Number\.isFinite\(Date\.parse\(job\.created_at\)\)/);
    assert.match(read("publishing/page.tsx"), /Number\.isFinite\(Date\.parse\(job\.updated_at\)\)/);
    assert.match(read("analytics/page.tsx"), /Number\.isFinite\(Date\.parse\(snap\.captured_at\)\)/);
  });

  it("QA timestamps guard Invalid Date", () => {
    const qa = read("qa/page.tsx");
    assert.match(qa, /Number\.isFinite\(Date\.parse\(run\.created_at\)\)/);
    assert.match(qa, /Number\.isFinite\(Date\.parse\(run\.completed_at\)\)/);
  });

  it("QA/Publishing badges use getStatusColor helper", () => {
    assert.match(read("qa/page.tsx"), /getStatusColor\(run\.status\)/);
    assert.match(read("publishing/page.tsx"), /getStatusColor\(job\.status\)/);
    assert.match(read("publishing/page.tsx"), /getStatusColor\(acc\.status\)/);
  });

  it("Analytics formats counts via formatAnalyticsCount", () => {
    assert.match(read("analytics/page.tsx"), /formatAnalyticsCount/);
    assert.match(read("analytics/page.tsx"), /Number\.isFinite\(s\.views\)/);
  });

  it("Virtual Studio duration input clamps finite 2–12", () => {
    const vs = read("virtual-studio/page.tsx");
    assert.match(vs, /Number\.isFinite\(n\)/);
    assert.match(vs, /Math\.min\(12,\s*Math\.max\(2,/);
  });

  it("Content plan duration uses finite clamp not NaN||22 only", () => {
    const content = read("content/page.tsx");
    assert.match(content, /Number\.isFinite\(rawDur\)|Number\.isFinite\(n\)/);
    assert.match(content, /Number\.isFinite\(h\.overall\)/);
    assert.match(content, /Number\.isFinite\(report\.scores\.overall\)/);
    assert.match(content, /Number\.isFinite\(data\.durationTargetSec\)/);
  });

  it("Visual asset bytes + VS plan duration/fps guard NaN", () => {
    assert.match(read("visual/page.tsx"), /Number\.isFinite\(a\.bytes\)/);
    const vs = read("virtual-studio/page.tsx");
    assert.match(vs, /Number\.isFinite\(plan\.durationSec\)/);
    assert.match(vs, /Number\.isFinite\(plan\.fps\)/);
  });

  it("Settings lastSuccessAt Date.parse finite (home dropped provider table)", () => {
    assert.doesNotMatch(read("studio-home/page.tsx"), /lastSuccessAt/);
    assert.match(read("settings/page.tsx"), /Number\.isFinite\(Date\.parse\(p\.lastSuccessAt\)\)/);
  });

  it("Settings cooldownUntil Date.parse finite (home dropped provider table)", () => {
    assert.doesNotMatch(read("studio-home/page.tsx"), /cooldownUntil/);
    assert.match(read("settings/page.tsx"), /Number\.isFinite\(Date\.parse\(imageQ\.cooldownUntil\)\)/);
  });

  it("Home no longer mounts free-provider spend board", () => {
    const home = read("studio-home/page.tsx");
    assert.doesNotMatch(home, /spentCents|Free Providers|preferPollinations/);
    assert.match(home, /\/api\/stats/);
    const settings = read("settings/page.tsx");
    assert.match(settings, /Number\.isFinite\(board\.daily\.spentCents\)/);
  });

  it("Settings/QA/Render guard NaN spend score progress", () => {
    const settings = read("settings/page.tsx");
    assert.match(settings, /Number\.isFinite\(board\.daily\.spentCents\)/);
    assert.match(settings, /Number\.isFinite\(board\.daily\.produced\)/);
    assert.match(settings, /Number\.isFinite\(board\.daily\.target\)/);
    assert.match(settings, /Number\.isFinite\(data\.remaining\)|Number\.isFinite\(data\.plan\?\.remaining\)/);
    assert.match(read("qa/page.tsx"), /Number\.isFinite\(run\.overall_score\)/);
    assert.match(read("rendering/page.tsx"), /Number\.isFinite\(job\.progress\)/);
  });

  it("Audio status/plan guard NaN pass threshold and rate", () => {
    const audio = read("audio/page.tsx");
    assert.match(audio, /Number\.isFinite\(status\.audioScorePass\)/);
    assert.match(audio, /Number\.isFinite\(plan\.ratePercent\)/);
  });

  it("M4.3 Orchestrator proxies + ku-* bilingual page + Home/Create links wired", () => {
    assert.match(read("api/m43/jobs/route.ts"), /\/api\/m43\/jobs/);
    assert.match(read("api/m43/domains/route.ts"), /\/api\/m43\/domains/);
    assert.match(read("api/m43/jobs/[id]/route.ts"), /\/api\/m43\/jobs\//);
    assert.match(read("api/m43/jobs/[id]/action/route.ts"), /\/api\/m43\/jobs\//);
    assert.match(read("api/m43/jobs/[id]/reports/route.ts"), /\/reports/);
    assert.match(read("api/m43/jobs/[id]/video/route.ts"), /\/video/);
    const m43 = read("m43/page.tsx");
    assert.match(m43, /parseFetchJson/);
    assert.match(m43, /useUiLang|uiCopy\.m43/);
    assert.match(m43, /\/api\/m43\/domains/);
    assert.match(m43, /Number\.isFinite/);
    assert.match(m43, /params\.get\("jobId"\)/);
    const create = read("studio/page.tsx");
    assert.match(create, /evidenceMode/);
    assert.match(create, /\/api\/m43\/jobs/);
    assert.match(create, /\/m43\?jobId=/);
  });

  it("M4.5 AI Director proxies + 8 required UI sections + NOT_VERIFIED honesty wired", () => {
    assert.match(read("api/m45/plan/route.ts"), /\/api\/m45\/plan/);
    assert.match(read("api/m45/jobs/route.ts"), /\/api\/m45\/jobs/);
    assert.match(read("api/m45/jobs/[id]/route.ts"), /\/api\/m45\/jobs\//);
    assert.match(read("api/m45/jobs/[id]/refine/route.ts"), /\/refine/);
    assert.match(read("api/m45/jobs/[id]/video/route.ts"), /\/video/);
    const m45 = read("m45/page.tsx");
    assert.match(m45, /1\. Director Plan/);
    assert.match(m45, /2\. Narrative Structure/);
    assert.match(m45, /3\. Visual Strategy/);
    assert.match(m45, /4\. Camera/);
    assert.match(m45, /5\. Video Variants/);
    assert.match(m45, /6\. Evaluation Results/);
    assert.match(m45, /7\. Refinement History/);
    assert.match(m45, /8\. Final Video/);
    assert.match(m45, /NOT_VERIFIED/);
    assert.match(m45, /<video/);
  });

  it("M5 Autonomous Intelligence proxies + honest UI sections wired", () => {
    assert.match(read("api/m5/status/route.ts"), /\/api\/m5\/status/);
    assert.match(read("api/m5/jobs/route.ts"), /\/api\/m5\/jobs/);
    assert.match(read("api/m5/jobs/[id]/route.ts"), /\/api\/m5\/jobs\//);
    assert.match(read("api/m5/jobs/[id]/action/route.ts"), /\/action/);
    assert.match(read("api/m5/jobs/[id]/video/route.ts"), /\/video/);
    assert.match(read("api/m5/memory/route.ts"), /\/api\/m5\/memory/);
    assert.match(read("api/m5/intelligence/route.ts"), /\/api\/m5\/intelligence/);
    assert.match(read("api/m5/strategies/route.ts"), /\/api\/m5\/strategies/);
    const m5 = read("m5/page.tsx");
    assert.match(m5, /Autonomous Research/);
    assert.match(m5, /Knowledge Gap Report/);
    assert.match(m5, /Explanation Plan/);
    assert.match(m5, /Production Plan/);
    assert.match(m5, /Agent Execution Status/);
    assert.match(m5, /Independent QA/);
    assert.match(m5, /Experiment Memory/);
    assert.match(m5, /NOT_VERIFIED/);
    assert.match(m5, /<video/);
  });

  it("M6 Universal Video OS proxies + dashboard surfaces wired honestly", () => {
    assert.match(read("api/m6/status/route.ts"), /\/api\/m6\/status/);
    assert.match(read("api/m6/jobs/route.ts"), /\/api\/m6\/jobs/);
    assert.match(read("api/m6/jobs/[id]/route.ts"), /\/api\/m6\/jobs\//);
    assert.match(read("api/m6/jobs/[id]/action/route.ts"), /\/action/);
    assert.match(read("api/m6/jobs/[id]/video/route.ts"), /\/video/);
    assert.match(read("api/m6/artifacts/route.ts"), /\/api\/m6\/artifacts/);
    assert.match(read("api/m6/recovery/sweep/route.ts"), /\/api\/m6\/recovery\/sweep/);
    const m6 = read("m6/page.tsx");
    assert.match(m6, /Global Job Queue/);
    assert.match(m6, /Knowledge Traceability View/);
    assert.match(m6, /Artifact Browser/);
    assert.match(m6, /Workflow DAG/);
    assert.match(m6, /Production Templates/);
    assert.match(m6, /Run Recovery Sweep/);
    assert.match(m6, /NOT_VERIFIED/);
    assert.match(m6, /<video/);
  });

  it("M6.2 Universal Workflow Engine proxies + panel wired honestly", () => {
    assert.match(read("api/m6/workflows/templates/route.ts"), /\/api\/m6\/workflows\/templates/);
    assert.match(read("api/m6/workflows/validate/route.ts"), /\/api\/m6\/workflows\/validate/);
    assert.match(read("api/m6/workflows/executions/route.ts"), /\/api\/m6\/workflows\/executions/);
    assert.match(read("api/m6/workflows/executions/[id]/route.ts"), /\/api\/m6\/workflows\/executions\//);
    assert.match(read("api/m6/workflows/executions/[id]/action/route.ts"), /\/action/);
    const m6 = read("m6/page.tsx");
    assert.match(m6, /M62WorkflowPanel/);
    const panel = read("../components/M62WorkflowPanel.tsx");
    assert.match(panel, /M6\.2 Universal Workflow Engine/);
    assert.match(panel, /Workflow Graph &amp; Node States/);
    assert.match(panel, /Validate DAG/);
    assert.match(panel, /Start Workflow/);
    assert.match(panel, /Retry Eligible Node/);
  });

  it("M6.4 Universal Artifact Registry proxies + panel separate multi-axis states honestly", () => {
    assert.match(read("api/m6/registry/artifacts/route.ts"), /\/api\/m6\/registry\/artifacts/);
    assert.match(read("api/m6/registry/artifacts/[id]/route.ts"), /\/api\/m6\/registry\/artifacts\//);
    assert.match(read("api/m6/registry/artifacts/[id]/verify/route.ts"), /\/verify/);
    assert.match(read("api/m6/registry/artifacts/[id]/action/route.ts"), /\/action/);
    assert.match(read("api/m6/registry/artifacts/[id]/download/route.ts"), /\/download/);
    const m6 = read("m6/page.tsx");
    assert.match(m6, /M64ArtifactRegistryPanel/);
    const panel = read("../components/M64ArtifactRegistryPanel.tsx");
    assert.match(panel, /M6\.4 Universal Artifact Registry/);
    assert.match(panel, /REGISTERED/);
    assert.match(panel, /INTEGRITY VERIFIED/);
    assert.match(panel, /SCIENTIFICALLY VALIDATED/);
    assert.match(panel, /HUMAN APPROVED/);
  });

  it("M6.5 Universal Knowledge Traceability proxies + panel reflect real stored relations honestly", () => {
    assert.match(read("api/m6/traceability/overview/route.ts"), /\/api\/m6\/traceability\/overview/);
    assert.match(read("api/m6/traceability/claims/[id]/route.ts"), /\/api\/m6\/traceability\/claims\//);
    assert.match(read("api/m6/traceability/jobs/[jobId]/route.ts"), /\/api\/m6\/traceability\/jobs\//);
    const m6 = read("m6/page.tsx");
    assert.match(m6, /M65KnowledgeTraceabilityPanel/);
    const panel = read("../components/M65KnowledgeTraceabilityPanel.tsx");
    assert.match(panel, /M6\.5 Universal Knowledge Traceability Engine/);
    assert.match(panel, /Knowledge Graph Explorer/);
    assert.match(panel, /Video Timeline Traceability Mappings/);
    assert.match(panel, /Claim-Change Impact Preview/);
  });

  it("M6.6 Multi-Job Autonomous Execution proxies + panel expose real persisted queue & batch state", () => {
    assert.match(read("api/m6/multijob/overview/route.ts"), /\/api\/m6\/multijob\/overview/);
    assert.match(read("api/m6/multijob/batches/route.ts"), /\/api\/m6\/multijob\/batches/);
    assert.match(read("api/m6/multijob/batches/[batchId]/action/route.ts"), /\/action/);
    assert.match(read("api/m6/multijob/jobs/[jobId]/action/route.ts"), /\/action/);
    const m6 = read("m6/page.tsx");
    assert.match(m6, /M66MultiJobPanel/);
    const panel = read("../components/M66MultiJobPanel.tsx");
    assert.match(panel, /M6\.6 Multi-Job Autonomous Execution Engine/);
    assert.match(panel, /WAITING_FOR_RESOURCE/);
    assert.match(panel, /ACTUALLY_RUNNING/);
    assert.match(panel, /Batch Execution Submission/);
    assert.match(panel, /Global Concurrency & Worker Utilization/);
  });

  it("M6.7 Universal Production Template Engine proxies + panel expose honest capability statuses", () => {
    assert.match(read("api/m6/templates/v2/overview/route.ts"), /\/api\/m6\/templates\/v2\/overview/);
    assert.match(read("api/m6/templates/v2/plan/route.ts"), /\/api\/m6\/templates\/v2\/plan/);
    assert.match(read("api/m6/templates/v2/[id]/route.ts"), /\/api\/m6\/templates\/v2\//);
    const m6 = read("m6/page.tsx");
    assert.match(m6, /M67TemplateIntelligencePanel/);
    const panel = read("../components/M67TemplateIntelligencePanel.tsx");
    assert.match(panel, /M6\.7 Universal Production Template & Workflow Intelligence/);
    assert.match(panel, /IMPLEMENTED/);
    assert.match(panel, /PARTIAL/);
    assert.match(panel, /EXPERIMENTAL/);
    assert.match(panel, /UNSUPPORTED/);
    assert.match(panel, /Adaptive Production Plan Preview/);
    assert.match(read("studio-home/page.tsx"), /href="\/m6"/);
  });

  it("Create page integrates full M4 (M4.1–M4.5) & M6 (M6.1–M6.7) engines", () => {
    assert.match(read("api/m6/multijob/jobs/route.ts"), /\/api\/m6\/multijob\/jobs/);
    const create = read("studio/page.tsx");
    assert.match(create, /CreateM4M6Panel/);
    assert.match(create, /\/api\/m43\/jobs/);
    assert.match(create, /\/api\/m45\/jobs/);
    assert.match(create, /\/api\/m6\/jobs/);
    assert.match(create, /\/api\/m6\/workflows\/executions/);
    assert.match(create, /\/api\/m6\/multijob\/batches/);
    assert.match(create, /href="\/m45"/);
    assert.match(create, /href="\/m6"/);
    const panel = read("../components/CreateM4M6Panel.tsx");
    assert.match(panel, /\/api\/m45\/plan/);
    assert.match(panel, /\/api\/m6\/templates\/v2\/plan/);
    assert.match(panel, /\/api\/m6\/workflows\/templates/);
    assert.match(panel, /\/api\/m6\/status/);
    assert.match(panel, /\/api\/m43\/domains/);
  });

  it("M6.7.1 Unified Create proxies and CreateUnifiedStudio are wired end-to-end", () => {
    assert.match(read("api/create/capabilities/route.ts"), /\/api\/create\/capabilities/);
    assert.match(read("api/create/plan/route.ts"), /\/api\/create\/plan/);
    assert.match(read("api/create/jobs/route.ts"), /\/api\/create\/jobs/);
    assert.match(read("api/create/jobs/[id]/route.ts"), /\/api\/create\/jobs\//);
    assert.match(read("api/create/jobs/[id]/action/route.ts"), /\/action/);
    assert.match(read("api/create/jobs/[id]/video/route.ts"), /\/video/);
    assert.match(read("api/create/jobs/[id]/download/route.ts"), /\/download/);
    const create = read("studio/page.tsx");
    assert.match(create, /CreateUnifiedStudio/);
    const studio = readCreateStudioTree();
    assert.match(studio, /\/api\/create\/capabilities/);
    assert.match(studio, /\/api\/create\/plan/);
    assert.match(studio, /\/api\/create\/jobs/);
    assert.match(studio, /Scientific Verification Report/);
    assert.match(studio, /Technical Quality Control Report/);
    assert.match(studio, /M6\.4 Artifacts/);
    assert.match(studio, /M6\.5 Traceability/);
    assert.match(studio, /Download Verified MP4/);
  });

  it("M6.8 Observability & Autonomous Recovery proxies, Ops Console, and Create integration are wired", () => {
    assert.match(read("api/m6/observability/overview/route.ts"), /\/api\/m6\/observability\/overview/);
    assert.match(read("api/m6/observability/health/route.ts"), /\/api\/m6\/observability\/health/);
    assert.match(read("api/m6/observability/metrics/route.ts"), /\/api\/m6\/observability\/metrics/);
    assert.match(read("api/m6/observability/traces/route.ts"), /\/api\/m6\/observability\/traces/);
    assert.match(read("api/m6/observability/logs/route.ts"), /\/api\/m6\/observability\/logs/);
    assert.match(read("api/m6/observability/incidents/route.ts"), /\/api\/m6\/observability\/incidents/);
    assert.match(read("api/m6/observability/incidents/[id]/transition/route.ts"), /\/transition/);
    assert.match(read("api/m6/observability/recovery/route.ts"), /\/api\/m6\/observability\/recovery/);
    assert.match(read("api/m6/observability/jobs/[id]/route.ts"), /\/api\/m6\/observability\/jobs\//);
    const m6Page = read("m6/page.tsx");
    assert.match(m6Page, /M68ObservabilityPanel/);
    const panel = read("../components/M68ObservabilityPanel.tsx");
    assert.match(panel, /1\. System Overview/);
    assert.match(panel, /12\. Incident Center/);
    assert.match(panel, /13\. Root Cause Diagnostics/);
    assert.match(panel, /14\. Recovery History/);
    assert.match(panel, /15\. Historical Metrics/);
    assert.match(panel, /NOT_AVAILABLE/);
    const studio = readCreateStudioTree();
    assert.match(studio, /M6\.8 Telemetry/);
    assert.match(studio, /VERIFIED_RECOVERED/);
    assert.match(studio, /\/m6#m68-observability/);
  });

  it("M6.9 Unified API v1 proxies, 18-view Operations Dashboard, and Unified Job Detail / Video Result are wired", () => {
    assert.match(read("api/v1/route.ts"), /proxyToBackend\("\/api\/v1"/);
    const catchAll = read("api/v1/[...path]/route.ts");
    assert.match(catchAll, /proxyBinaryToBackend/);
    assert.match(catchAll, /text\/event-stream/);
    assert.match(catchAll, /Last-Event-ID/);
    assert.match(catchAll, /Idempotency-Key/);

    const dashPage = read("dashboard/page.tsx");
    assert.match(dashPage, /M69UnifiedOpsDashboard/);
    const ops = read("../components/M69UnifiedOpsDashboard.tsx");
    assert.match(ops, /System Overview/);
    assert.match(ops, /Create Video/);
    assert.match(ops, /Active Jobs/);
    assert.match(ops, /Job History/);
    assert.match(ops, /Batch Jobs/);
    assert.match(ops, /Workflow Explorer/);
    assert.match(ops, /Resource Scheduler/);
    assert.match(ops, /Worker Monitor/);
    assert.match(ops, /Artifact Registry/);
    assert.match(ops, /Knowledge Traceability/);
    assert.match(ops, /Template Registry/);
    assert.match(ops, /Production Analytics/);
    assert.match(ops, /System Health/);
    assert.match(ops, /Distributed Traces/);
    assert.match(ops, /Metrics Explorer/);
    assert.match(ops, /Incident Center/);
    assert.match(ops, /Recovery History/);
    assert.match(ops, /Settings/);
    assert.match(ops, /\/api\/v1\/events\/stream/);
    assert.match(ops, /\/api\/v1\/events\?afterSequence=/);
    assert.match(ops, /\/api\/v1\/openapi\.json/);

    const jobDetailPage = read("jobs/[id]/page.tsx");
    assert.match(jobDetailPage, /M69UnifiedJobDetail/);
    const unifiedDetail = read("../components/M69UnifiedJobDetail.tsx");
    assert.match(unifiedDetail, /\/api\/v1\/jobs\//);
    assert.match(unifiedDetail, /INTEGRITY_VERIFIED/);
    assert.match(unifiedDetail, /Scientific Validation/);
    assert.match(unifiedDetail, /Human Review/);
    assert.match(unifiedDetail, /videoResult\.available && videoResult\.streamUrl/);
    assert.match(unifiedDetail, /Verify SHA256/);
  });

  it("M7.1 Universal Topic Understanding integrated cleanly into CreateUnifiedStudio (non-blocking)", () => {
    const createStudio = readCreateStudioTree();
    assert.match(createStudio, /\/api\/v1\/understanding\/interpret/);
    assert.match(createStudio, /\/api\/create\/plan/);
    assert.match(createStudio, /m71-understanding-panel/);
    assert.match(createStudio, /M7\.1 Universal Topic Understanding/);
    assert.match(createStudio, /Prerequisite Graph/);
    assert.match(createStudio, /Recommended Visuals/);
    assert.match(createStudio, /Apply to Topic/);
  });

  it("M7.2 Deep Research Intelligence Dashboard integrated cleanly into /research", () => {
    const researchPage = read("research/page.tsx");
    assert.match(researchPage, /m72-research-dashboard/);
    assert.match(researchPage, /\/api\/v1\/research\/providers/);
    assert.match(researchPage, /\/api\/v1\/research\/runs/);
    assert.match(researchPage, /\/annotate/);
    assert.match(researchPage, /M6\.2 Research Task DAG/);
    assert.match(researchPage, /Source Register/);
    assert.match(researchPage, /Evidence Explorer/);
    assert.match(researchPage, /Claim Explorer/);
    assert.match(researchPage, /Contradiction/);
    assert.match(researchPage, /17-Section Research Synthesis Document/);
    assert.match(researchPage, /Immutable source evidence cannot be rewritten/);
  });

  it("M7.3 Universal Scientific Reasoning Dashboard integrated cleanly into /reasoning", () => {
    const reasoningPage = read("reasoning/page.tsx");
    assert.match(reasoningPage, /m73-reasoning-dashboard/);
    assert.match(reasoningPage, /\/api\/v1\/reasoning\/validate/);
    assert.match(reasoningPage, /\/api\/v1\/reasoning\/cases/);
    assert.match(reasoningPage, /Auditable Formal Reasoning Steps/);
    assert.match(reasoningPage, /Assumptions &amp; Missing Assumptions/);
    assert.match(reasoningPage, /Counterexamples &amp; Limitations/);
    assert.match(reasoningPage, /Independent Validation Methods/);
    assert.match(reasoningPage, /Downstream M4 Video Impact/);
    assert.match(reasoningPage, /never raw internal chain-of-thought/);
  });

  it("M7.4 Adaptive Explanation Intelligence controls & preview integrated into CreateUnifiedStudio", () => {
    const createStudio = readCreateStudioTree();
    assert.match(createStudio, /m74-explanation-controls/);
    assert.match(createStudio, /m74-explanation-panel/);
    assert.match(createStudio, /\/api\/v1\/explanations\/generate/);
    assert.match(createStudio, /Audience Level/);
    assert.match(createStudio, /Explanation Depth/);
    assert.match(createStudio, /Analogy Preference/);
    assert.match(createStudio, /Misconception Coverage/);
    assert.match(createStudio, /Important Assumptions &amp; Limitations/);
  });

  it("M7.5 Autonomous Visual Director controls & preview integrated into CreateUnifiedStudio", () => {
    const createStudio = readCreateStudioTree();
    assert.match(createStudio, /m75-visual-controls/);
    assert.match(createStudio, /m75-visual-panel/);
    assert.match(createStudio, /\/api\/v1\/visual-director\/plan/);
    assert.match(createStudio, /2D \/ 3D \/ Auto/);
    assert.match(createStudio, /Camera Movement/);
    assert.match(createStudio, /Diagram Intensity/);
    assert.match(createStudio, /Color Direction/);
    assert.match(createStudio, /Visual &amp; Renderer Limitations/);
  });

  it("M7.7 Universal Narrative & Storytelling controls & preview integrated into CreateUnifiedStudio", () => {
    const createStudio = readCreateStudioTree();
    assert.match(createStudio, /m77-narrative-controls/);
    assert.match(createStudio, /m77-narrative-panel/);
    assert.match(createStudio, /\/api\/v1\/narrative\/plan/);
    assert.match(createStudio, /\/api\/v1\/narrative\/variants/);
    assert.match(createStudio, /Narrative Style/);
    assert.match(createStudio, /Story Structure/);
    assert.match(createStudio, /Duration Adaptation/);
    assert.match(createStudio, /Compare Narrative Variants/);
  });

  it("M7.8 Universal Adaptive Audio Intelligence controls & preview integrated into CreateUnifiedStudio", () => {
    const createStudio = readCreateStudioTree();
    assert.match(createStudio, /m78-audio-controls/);
    assert.match(createStudio, /m78-audio-panel/);
    assert.match(createStudio, /\/api\/v1\/audio-intelligence\/plan/);
    assert.match(createStudio, /TTS Provider \(Live Probed\)/);
    assert.match(createStudio, /Narration Style/);
    assert.match(createStudio, /Speech Pace/);
    assert.match(createStudio, /Background Music Style/);
    assert.match(createStudio, /Audio Quality Profile/);
  });

  it("M7.9 Universal Educational Quality Optimization preview integrated into CreateUnifiedStudio", () => {
    const createStudio = readCreateStudioTree();
    assert.match(createStudio, /m79-quality-panel/);
    assert.match(createStudio, /\/api\/v1\/educational-quality\/evaluate/);
    assert.match(createStudio, /Evaluate Educational Quality \(M7\.9\)/);
    assert.match(createStudio, /Learning Objective Coverage/);
    assert.match(createStudio, /Human Review/);
  });

  it("M7.10 Universal Autonomous Production Intelligence mode & strategy preview integrated into CreateUnifiedStudio", () => {
    const createStudio = readCreateStudioTree();
    assert.match(createStudio, /m710-mode-select/);
    assert.match(createStudio, /m710-intelligence-panel/);
    assert.match(createStudio, /\/api\/v1\/production-intelligence\/plan/);
    assert.match(createStudio, /Preview Production Intelligence \(M7\.10\)/);
    assert.match(createStudio, /FULL_AUTONOMOUS/);
  });

  it("M7.11 One-Click Universal Video Creator hero, real 9-milestone progress & unified result integrated", () => {
    const createStudio = readCreateStudioTree();
    const jobDetail = read("../components/M69UnifiedJobDetail.tsx");
    assert.match(createStudio, /m711-one-click-hero/);
    assert.match(createStudio, /m711-topic-input/);
    assert.match(createStudio, /m711-one-click-submit/);
    assert.match(createStudio, /CREATE VIDEO/);
    assert.match(createStudio, /m711-one-click-progress/);
    assert.match(createStudio, /m711-final-result/);
    assert.match(jobDetail, /m711-job-detail-intelligence/);
  });
});
