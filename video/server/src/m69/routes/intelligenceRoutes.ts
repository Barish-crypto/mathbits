/**
 * M6.9 Sub-Router — M7.1–M7.10 Universal Intelligence Engines API.
 */
import {
  extractHeader,
  paginateSlice,
  parseBoundedPagination,
} from "../contracts.js";
import { sanitizeUntrustedResearchContent } from "../../m610/securityGuards.js";
import {
  mapHttpStatusToErrorCode,
  requireMutatorRole,
  type M69RouteContext,
  type M69SubRouterModule,
} from "./types.js";

export async function handleIntelligenceRoutes(ctx: M69RouteContext): Promise<boolean> {
  const { db, req, res, path, method, user, query, sendOk, sendErr, loadOwnershipScope } = ctx;

  // ── 3b. M7.1 Universal Topic Understanding API (Phase L) ─────────────
  if (path === "/api/v1/understanding/domains" && method === "GET") {
    const { listUniversalDomains } = await import("../../m71/index.js");
    const domains = listUniversalDomains();
    sendOk({ domains, count: domains.length });
    return true;
  }

  if (path === "/api/v1/understanding/normalize" && method === "POST") {
    const { normalizeTopicInput } = await import("../../m71/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "topic string is required");
      return true;
    }
    const out = normalizeTopicInput(body.topic);
    if (out.security_flagged) {
      sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard", { flags: out.security_flags });
      return true;
    }
    sendOk(out);
    return true;
  }

  if (path === "/api/v1/understanding/classify-domains" && method === "POST") {
    const { classifyUniversalDomains, normalizeTopicInput } = await import("../../m71/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "topic string is required");
      return true;
    }
    const norm = normalizeTopicInput(body.topic);
    if (norm.security_flagged) {
      sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
      return true;
    }
    const result = classifyUniversalDomains(
      norm.normalized_topic,
      typeof body.domain_hint === "string" ? body.domain_hint : undefined
    );
    sendOk(result);
    return true;
  }

  if (path === "/api/v1/understanding/decompose-concepts" && method === "POST") {
    const { classifyUniversalDomains, decomposeTopicConcepts, normalizeTopicInput } = await import("../../m71/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "topic string is required");
      return true;
    }
    const norm = normalizeTopicInput(body.topic);
    if (norm.security_flagged) {
      sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
      return true;
    }
    const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
    const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
    sendOk({ domains: dom, decomposition: decomp });
    return true;
  }

  if (path === "/api/v1/understanding/prerequisite-graph" && method === "POST") {
    const { buildPrerequisiteGraph, classifyUniversalDomains, decomposeTopicConcepts, normalizeTopicInput } = await import("../../m71/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "topic string is required");
      return true;
    }
    const norm = normalizeTopicInput(body.topic);
    if (norm.security_flagged) {
      sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
      return true;
    }
    const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
    const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
    const graph = buildPrerequisiteGraph(decomp.concepts);
    sendOk({ prerequisite_graph: graph });
    return true;
  }

  if (path === "/api/v1/understanding/complexity" && method === "POST") {
    const {
      analyzeTopicComplexity,
      buildPrerequisiteGraph,
      classifyUniversalDomains,
      decomposeTopicConcepts,
      normalizeTopicInput,
    } = await import("../../m71/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "topic string is required");
      return true;
    }
    const norm = normalizeTopicInput(body.topic);
    if (norm.security_flagged) {
      sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
      return true;
    }
    const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
    const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
    const graph = buildPrerequisiteGraph(decomp.concepts);
    const complexity = analyzeTopicComplexity({ topic: norm.normalized_topic, domains: dom, decomposition: decomp, prereqGraph: graph });
    sendOk({ complexity });
    return true;
  }

  if (path === "/api/v1/understanding/misconceptions-gaps" && method === "POST") {
    const {
      analyzeMisconceptionsAndGaps,
      buildPrerequisiteGraph,
      classifyUniversalDomains,
      decomposeTopicConcepts,
      normalizeTopicInput,
    } = await import("../../m71/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "topic string is required");
      return true;
    }
    const norm = normalizeTopicInput(body.topic);
    if (norm.security_flagged) {
      sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
      return true;
    }
    const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
    const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
    const graph = buildPrerequisiteGraph(decomp.concepts);
    const out = analyzeMisconceptionsAndGaps({ topic: norm.normalized_topic, domains: dom, decomposition: decomp, prereqGraph: graph });
    sendOk(out);
    return true;
  }

  if (path === "/api/v1/understanding/representations" && method === "POST") {
    const {
      classifyUniversalDomains,
      decomposeTopicConcepts,
      normalizeTopicInput,
      recommendVisualRepresentations,
    } = await import("../../m71/index.js");
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "topic string is required");
      return true;
    }
    const norm = normalizeTopicInput(body.topic);
    if (norm.security_flagged) {
      sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
      return true;
    }
    const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
    const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
    const representations = recommendVisualRepresentations({ domains: dom, decomposition: decomp });
    sendOk({ representations });
    return true;
  }

  if ((path === "/api/v1/understanding/interpret" || path === "/api/v1/understanding/plan") && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const wantsPersist = body.persist !== false;
    if (wantsPersist && !requireMutatorRole(user, "persist_topic_understanding", sendErr)) return true;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "topic string is required");
      return true;
    }
    const { getSharedM71Engine } = await import("../../m71/index.js");
    const m71 = getSharedM71Engine({ db });
    try {
      const plan = await m71.generateUnderstandingPlan({
        topic: body.topic,
        language: typeof body.language === "string" ? body.language : undefined,
        target_audience: typeof body.target_audience === "string" ? body.target_audience : undefined,
        desired_scope: typeof body.desired_scope === "string" ? (body.desired_scope as any) : undefined,
        user_intent_hint: typeof body.user_intent_hint === "string" ? body.user_intent_hint : undefined,
        domain_hint: typeof body.domain_hint === "string" ? body.domain_hint : undefined,
        user_overrides: typeof body.user_overrides === "object" && body.user_overrides ? (body.user_overrides as any) : undefined,
        use_local_model: body.use_local_model === true,
        simulate_model_failure: body.simulate_model_failure === true,
        persist: wantsPersist,
        owner_id: user.id,
        job_id: typeof body.job_id === "string" ? body.job_id : undefined,
      });
      sendOk({ plan }, { status: wantsPersist ? 201 : 200 });
    } catch (e: any) {
      sendErr(e?.code || "VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
    }
    return true;
  }

  if (path === "/api/v1/understanding" && method === "GET") {
    const { getSharedM71Engine } = await import("../../m71/index.js");
    const m71 = getSharedM71Engine({ db });
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = m71.listUnderstandings(user, 100);
    const paged = paginateSlice(all, limit, offset);
    sendOk({ runs: paged.items }, { pagination: paged.pagination });
    return true;
  }

  const v1UnderMatch = path.match(/^\/api\/v1\/understanding\/([^/]+)$/);
  if (v1UnderMatch && method === "GET") {
    const topicId = decodeURIComponent(v1UnderMatch[1]!);
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(topicId)) {
      sendErr("VALIDATION_ERROR", "Invalid topic understanding ID");
      return true;
    }
    const { getSharedM71Engine } = await import("../../m71/index.js");
    const m71 = getSharedM71Engine({ db });
    const lookup = m71.getUnderstandingByTopicId(topicId, user);
    if (!lookup.found) {
      sendErr("RESOURCE_NOT_FOUND", `Topic understanding not found: ${topicId}`);
      return true;
    }
    if (!lookup.allowed) {
      sendErr("PERMISSION_DENIED", `Access denied to topic understanding: ${topicId}`);
      return true;
    }
    sendOk({ plan: lookup.plan });
    return true;
  }

  // ── 3c. M7.2 Deep Research Intelligence Engine API (/api/v1/research/*) ─
  if (path === "/api/v1/research/providers" && method === "GET") {
    const { listBuiltinResearchProviders } = await import("../../m72/index.js");
    sendOk({ providers: listBuiltinResearchProviders() });
    return true;
  }

  if (path === "/api/v1/research/plan" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "topic string is required");
      return true;
    }
    const [{ getSharedM71Engine }, { buildResearchPlanFromUnderstanding, decomposeResearchTasks, buildAndValidateM62ResearchDag }] =
      await Promise.all([import("../../m71/index.js"), import("../../m72/index.js")]);
    const m71 = getSharedM71Engine({ db });
    const understanding = await m71.generateUnderstandingPlan({
      topic: body.topic,
      language: typeof body.language === "string" ? body.language : undefined,
      owner_id: user.id,
      persist: false,
    });
    const plan = buildResearchPlanFromUnderstanding(understanding, {
      depth: typeof body.research_depth === "string" ? (body.research_depth as any) : undefined,
      maxSourcesPerTask: typeof body.max_sources_per_task === "number" ? body.max_sources_per_task : undefined,
      maxConcurrency: typeof body.max_concurrency === "number" ? body.max_concurrency : undefined,
      language: typeof body.language === "string" ? body.language : undefined,
    });
    const tasks = decomposeResearchTasks(plan, {
      providers: Array.isArray(body.providers) ? (body.providers as string[]) : undefined,
    });
    const { summary: task_dag } = buildAndValidateM62ResearchDag(plan, tasks);
    sendOk({ topic_understanding: understanding, plan, tasks, task_dag });
    return true;
  }

  if (path === "/api/v1/research/search" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const qStr = typeof body.query === "string" ? body.query.trim() : "";
    if (!qStr) {
      sendErr("VALIDATION_ERROR", "query string is required");
      return true;
    }
    const { queryResearchProvider } = await import("../../m72/index.js");
    const providers =
      Array.isArray(body.providers) && body.providers.length
        ? (body.providers as string[])
        : ["openalex", "crossref", "arxiv", "wikipedia"];
    const maxResults = Math.max(1, Math.min(Number(body.max_results ?? 3), 10));
    const offline = body.offline === true;
    const results = await Promise.all(
      providers.slice(0, 6).map((pid) => queryResearchProvider(pid, qStr, { maxResults, offline }))
    );
    sendOk({
      query: qStr,
      providers: results.map((r) => r.provider),
      sources: results.flatMap((r) => r.sources),
    });
    return true;
  }

  if (path === "/api/v1/research/retrieve" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const { retrievePublicHtmlUrl, ingestLocalDocument } = await import("../../m72/index.js");
    if (typeof body.url === "string" && body.url.trim()) {
      const source = await retrievePublicHtmlUrl(body.url.trim(), { offline: body.offline === true });
      sendOk({ source });
      return true;
    }
    if (typeof body.local_path === "string" && body.local_path.trim()) {
      if (!requireMutatorRole(user, "ingest_local_document", sendErr)) return true;
      const source = ingestLocalDocument(body.local_path.trim(), process.cwd());
      sendOk({ source });
      return true;
    }
    sendErr("VALIDATION_ERROR", "Either url or local_path is required");
    return true;
  }

  if (path === "/api/v1/research/runs" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const wantsPersist = body.persist !== false;
    if (wantsPersist && !requireMutatorRole(user, "create_research_run", sendErr)) return true;
    if (typeof body.topic !== "string" && !body.topic_understanding_plan) {
      sendErr("VALIDATION_ERROR", "topic string or topic_understanding_plan is required");
      return true;
    }
    const idempKey =
      extractHeader(req.headers, "idempotency-key") ||
      (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined);
    const { getSharedM72Engine } = await import("../../m72/index.js");
    const m72 = getSharedM72Engine({ db });
    try {
      const run = await m72.executeResearchRun({
        topic: typeof body.topic === "string" ? body.topic : undefined,
        topic_understanding_plan: body.topic_understanding_plan as any,
        language: typeof body.language === "string" ? body.language : undefined,
        research_depth: typeof body.research_depth === "string" ? (body.research_depth as any) : undefined,
        providers: Array.isArray(body.providers) ? (body.providers as string[]) : undefined,
        max_sources_per_task: typeof body.max_sources_per_task === "number" ? body.max_sources_per_task : undefined,
        max_concurrency: typeof body.max_concurrency === "number" ? body.max_concurrency : undefined,
        offline: body.offline === true,
        persist: wantsPersist,
        owner_id: user.id,
        job_id: typeof body.job_id === "string" ? body.job_id : undefined,
        idempotency_key: idempKey,
        local_document_paths: Array.isArray(body.local_document_paths)
          ? (body.local_document_paths as string[])
          : undefined,
      });
      sendOk({ run }, { status: wantsPersist ? 201 : 200 });
    } catch (e: any) {
      sendErr(e?.code || "VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
    }
    return true;
  }

  if (path === "/api/v1/research/runs" && method === "GET") {
    const { getSharedM72Engine } = await import("../../m72/index.js");
    const m72 = getSharedM72Engine({ db });
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = m72.listResearchRuns(user, 100);
    const paged = paginateSlice(all, limit, offset);
    sendOk({ runs: paged.items }, { pagination: paged.pagination });
    return true;
  }

  const v1ResearchAnnotate = path.match(/^\/api\/v1\/research\/runs\/([^/]+)\/sources\/([^/]+)\/annotate$/);
  if (v1ResearchAnnotate && method === "POST") {
    if (!requireMutatorRole(user, "annotate_research_source", sendErr)) return true;
    const runId = decodeURIComponent(v1ResearchAnnotate[1]!);
    const sourceId = decodeURIComponent(v1ResearchAnnotate[2]!);
    const body = (req.body || {}) as Record<string, unknown>;
    const { getSharedM72Engine } = await import("../../m72/index.js");
    const m72 = getSharedM72Engine({ db });
    const res = m72.annotateSourceMetadata({
      runId,
      sourceId,
      note: typeof body.note === "string" ? body.note : "",
      user,
    });
    if (!res.ok) {
      sendErr(mapHttpStatusToErrorCode(res.status, res.error), res.error || "Annotation failed", {}, res.status);
      return true;
    }
    sendOk({ run: res.run });
    return true;
  }

  const v1ResearchRunMatch = path.match(
    /^\/api\/v1\/research\/runs\/([^/]+)(?:\/(plan|sources|evidence|claims|contradictions|compare|gaps|synthesis))?$/
  );
  if (v1ResearchRunMatch && method === "GET") {
    const runId = decodeURIComponent(v1ResearchRunMatch[1]!);
    const sub = v1ResearchRunMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(runId)) {
      sendErr("VALIDATION_ERROR", "Invalid research run ID");
      return true;
    }
    const { getSharedM72Engine } = await import("../../m72/index.js");
    const m72 = getSharedM72Engine({ db });
    const lookup = m72.getResearchRunById(runId, user);
    if (!lookup.found) {
      sendErr("RESOURCE_NOT_FOUND", `Research run not found: ${runId}`);
      return true;
    }
    if (!lookup.allowed || !lookup.run) {
      sendErr("PERMISSION_DENIED", `Access denied to research run: ${runId}`);
      return true;
    }
    const r = lookup.run;
    if (!sub) sendOk({ run: r });
    else if (sub === "plan") sendOk({ plan: r.plan, tasks: r.tasks, task_dag: r.task_dag });
    else if (sub === "sources") sendOk({ sources: r.sources, source_quality: r.source_quality });
    else if (sub === "evidence") sendOk({ evidence: r.evidence });
    else if (sub === "claims") sendOk({ claims: r.claims });
    else if (sub === "contradictions") sendOk({ contradictions: r.contradictions });
    else if (sub === "compare") sendOk({ syntheses: r.syntheses });
    else if (sub === "gaps") sendOk({ completeness: r.completeness });
    else if (sub === "synthesis") sendOk({ document: r.document });
    return true;
  }

  // ── 3d. M7.3 Universal Scientific Reasoning Engine API (/api/v1/reasoning/*) ─
  if (path === "/api/v1/reasoning/validate" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const persist = body.persist !== false;
    if (persist && !requireMutatorRole(user, "persist_reasoning_case", sendErr)) return true;
    const claimText = typeof body.claim === "string" ? body.claim.trim() : "";
    if (!claimText) {
      sendErr("VALIDATION_ERROR", "claim (non-empty string) is required");
      return true;
    }
    const san = sanitizeUntrustedResearchContent(claimText);
    if (san.injectionDetected) {
      sendErr("VALIDATION_ERROR", "Rejected claim containing prompt-injection directives", {
        matchedRuleIds: san.matchedRuleIds,
      });
      return true;
    }
    const idempHeader = extractHeader(req.headers, "idempotency-key");
    const { getSharedM73Engine } = await import("../../m73/index.js");
    const m73 = getSharedM73Engine({ db });
    try {
      const reasoningCase = m73.validateClaim({
        ...(body as any),
        claim: claimText,
        owner_id: user.id,
        persist,
        idempotency_key: idempHeader ?? (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined),
      });
      sendOk({ reasoning_case: reasoningCase }, { status: persist ? 201 : 200 });
    } catch (e) {
      sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
    }
    return true;
  }

  if (path === "/api/v1/reasoning/equation" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const persist = body.persist === true;
    if (persist && !requireMutatorRole(user, "persist_reasoning_case", sendErr)) return true;
    const { getSharedM73Engine } = await import("../../m73/index.js");
    const m73 = getSharedM73Engine({ db });
    const mode = typeof body.math_mode === "string" ? body.math_mode : body.derivation_steps ? "DERIVATION" : "EQUIVALENCE";
    const claim =
      typeof body.claim === "string" && body.claim.trim()
        ? body.claim.trim()
        : `${mode}: ${String(body.expression ?? "")} => ${String(body.expected_expression ?? "")}`;
    const reasoningCase = m73.validateClaim({
      claim,
      domain: "mathematics",
      claim_type: "MATHEMATICAL",
      assumptions: Array.isArray(body.assumptions) ? (body.assumptions as string[]) : [],
      structured_input: {
        math_mode: mode as any,
        expression: typeof body.expression === "string" ? body.expression : undefined,
        expected_expression: typeof body.expected_expression === "string" ? body.expected_expression : undefined,
        variable: typeof body.variable === "string" ? body.variable : "x",
        derivation_steps: Array.isArray(body.derivation_steps) ? (body.derivation_steps as any) : undefined,
        fourier_signal: typeof body.fourier_signal === "string" ? (body.fourier_signal as any) : undefined,
        fourier_harmonics: typeof body.fourier_harmonics === "number" ? body.fourier_harmonics : undefined,
        series_type: typeof body.series_type === "string" ? (body.series_type as any) : undefined,
        series_param: typeof body.series_param === "number" ? body.series_param : undefined,
        claimed_converges: typeof body.claimed_converges === "boolean" ? body.claimed_converges : undefined,
        matrix_a: Array.isArray(body.matrix_a) ? (body.matrix_a as any) : undefined,
        matrix_b: Array.isArray(body.matrix_b) ? (body.matrix_b as any) : undefined,
        claimed_matrix: Array.isArray(body.claimed_matrix) ? (body.claimed_matrix as any) : undefined,
      },
      owner_id: user.id,
      persist,
    });
    sendOk({ reasoning_case: reasoningCase });
    return true;
  }

  if (path === "/api/v1/reasoning/units" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const lhs = typeof body.lhs_unit === "string" ? body.lhs_unit.trim() : "";
    const rhs = typeof body.rhs_unit === "string" ? body.rhs_unit.trim() : "";
    if (!lhs || !rhs) {
      sendErr("VALIDATION_ERROR", "lhs_unit and rhs_unit are required");
      return true;
    }
    const { getSharedM73Engine } = await import("../../m73/index.js");
    const m73 = getSharedM73Engine({ db });
    const reasoningCase = m73.validateClaim({
      claim: typeof body.claim === "string" ? body.claim : `Dimensional check: [${lhs}] == [${rhs}]`,
      domain: "physics",
      claim_type: "PHYSICAL",
      structured_input: { physics_mode: "DIMENSIONAL", lhs_unit: lhs, rhs_unit: rhs },
      owner_id: user.id,
      persist: false,
    });
    sendOk({ reasoning_case: reasoningCase });
    return true;
  }

  if (path === "/api/v1/reasoning/model" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const domain = typeof body.domain === "string" ? body.domain.trim() : "";
    const concept = typeof body.concept === "string" ? body.concept.trim() : "";
    if (!domain || !concept) {
      sendErr("VALIDATION_ERROR", "domain and concept are required for simulation model validation");
      return true;
    }
    const { getSharedM73Engine } = await import("../../m73/index.js");
    const m73 = getSharedM73Engine({ db });
    const reasoningCase = m73.validateClaim({
      claim: typeof body.claim === "string" ? body.claim : `Validate simulation model ${domain}/${concept}`,
      domain,
      claim_type: "MODEL_BASED",
      structured_input: {
        simulation_domain: domain,
        simulation_concept: concept,
        simulation_params: typeof body.params === "object" && body.params ? (body.params as Record<string, unknown>) : {},
      },
      owner_id: user.id,
      persist: false,
    });
    sendOk({ reasoning_case: reasoningCase, simulation_validation: reasoningCase.simulation_validation });
    return true;
  }

  if ((path === "/api/v1/reasoning/assumptions" || path === "/api/v1/reasoning/counterexamples" || path === "/api/v1/reasoning/compare") && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const claimText = typeof body.claim === "string" ? body.claim.trim() : "";
    if (!claimText) {
      sendErr("VALIDATION_ERROR", "claim (non-empty string) is required");
      return true;
    }
    const { getSharedM73Engine } = await import("../../m73/index.js");
    const m73 = getSharedM73Engine({ db });
    const rc = m73.validateClaim({ ...(body as any), claim: claimText, owner_id: user.id, persist: false });
    if (path.endsWith("/assumptions")) {
      sendOk({
        reasoning_case_id: rc.reasoning_case_id,
        assumptions: rc.assumptions,
        missing_assumptions: rc.missing_assumptions,
        limitations: rc.limitations,
        downstream_impact: rc.downstream_impact,
      });
    } else if (path.endsWith("/counterexamples")) {
      sendOk({
        reasoning_case_id: rc.reasoning_case_id,
        verdict: rc.verdict,
        counterexamples: rc.counterexamples,
        recommended_correction: rc.recommended_correction,
      });
    } else {
      sendOk({
        reasoning_case_id: rc.reasoning_case_id,
        verdict: rc.verdict,
        independent_validation: rc.independent_validation,
        validation_methods: rc.validation_methods,
      });
    }
    return true;
  }

  if (path === "/api/v1/reasoning/cases" && method === "GET") {
    const { getSharedM73Engine } = await import("../../m73/index.js");
    const m73 = getSharedM73Engine({ db });
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = m73.listReasoningCases(user, 200);
    const paged = paginateSlice(all, limit, offset);
    sendOk({ cases: paged.items }, { pagination: paged.pagination });
    return true;
  }

  const v1ReasoningCaseMatch = path.match(/^\/api\/v1\/reasoning\/cases\/([^/]+)(?:\/(verdict))?$/);
  if (v1ReasoningCaseMatch && method === "GET") {
    const caseId = decodeURIComponent(v1ReasoningCaseMatch[1]!);
    const sub = v1ReasoningCaseMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(caseId)) {
      sendErr("VALIDATION_ERROR", "Invalid reasoning case ID");
      return true;
    }
    const { getSharedM73Engine } = await import("../../m73/index.js");
    const m73 = getSharedM73Engine({ db });
    const lookup = m73.getReasoningCaseById(caseId, user);
    if (!lookup.found) {
      sendErr("RESOURCE_NOT_FOUND", `Reasoning case not found: ${caseId}`);
      return true;
    }
    if (!lookup.allowed || !lookup.reasoningCase) {
      sendErr("PERMISSION_DENIED", `Access denied to reasoning case: ${caseId}`);
      return true;
    }
    const rc = lookup.reasoningCase;
    if (sub === "verdict") {
      sendOk({
        reasoning_case_id: rc.reasoning_case_id,
        claim: rc.original_claim,
        domain: rc.domain,
        claim_type: rc.claim_type,
        verdict: rc.verdict,
        verdict_rationale: rc.verdict_rationale,
        uncertainty: rc.uncertainty,
        missing_assumptions: rc.missing_assumptions,
        counterexamples: rc.counterexamples,
        independent_validation: rc.independent_validation,
        limitations: rc.limitations,
        recommended_correction: rc.recommended_correction,
        downstream_impact: rc.downstream_impact,
        evidence_references: rc.evidence_references,
      });
    } else {
      sendOk({ reasoning_case: rc });
    }
    return true;
  }

  // ── 3e. M7.4 Adaptive Explanation Intelligence Engine API (/api/v1/explanations/*) ─
  if (path === "/api/v1/explanations/generate" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const persist = body.persist !== false;
    if (persist && !requireMutatorRole(user, "persist_explanation_plan", sendErr)) return true;
    const topicText = typeof body.topic === "string" ? body.topic.trim() : "";
    if (!topicText) {
      sendErr("VALIDATION_ERROR", "topic (non-empty string) is required");
      return true;
    }
    const san = sanitizeUntrustedResearchContent(topicText);
    if (san.injectionDetected) {
      sendErr("VALIDATION_ERROR", "Rejected topic containing prompt-injection directives", {
        matchedRuleIds: san.matchedRuleIds,
      });
      return true;
    }
    const idempHeader = extractHeader(req.headers, "idempotency-key");
    const { getSharedM74Engine } = await import("../../m74/index.js");
    const m74 = getSharedM74Engine({ db });
    try {
      const plan = await m74.generateExplanationPlan({
        ...(body as any),
        topic: topicText,
        owner_id: user.id,
        persist,
        idempotency_key: idempHeader ?? (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined),
      });
      sendOk({ explanation_plan: plan }, { status: persist ? 201 : 200 });
    } catch (e) {
      sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
    }
    return true;
  }

  if (path === "/api/v1/explanations/plans" && method === "GET") {
    const { getSharedM74Engine } = await import("../../m74/index.js");
    const m74 = getSharedM74Engine({ db });
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = m74.listExplanationPlans(user, 200);
    const paged = paginateSlice(all, limit, offset);
    sendOk({ plans: paged.items }, { pagination: paged.pagination });
    return true;
  }

  const v1ExplanationMatch = path.match(/^\/api\/v1\/explanations\/plans\/([^/]+)(?:\/(quality|segments))?$/);
  if (v1ExplanationMatch && method === "GET") {
    const expId = decodeURIComponent(v1ExplanationMatch[1]!);
    const sub = v1ExplanationMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(expId)) {
      sendErr("VALIDATION_ERROR", "Invalid explanation plan ID");
      return true;
    }
    const { getSharedM74Engine } = await import("../../m74/index.js");
    const m74 = getSharedM74Engine({ db });
    const lookup = m74.getExplanationPlanById(expId, user);
    if (!lookup.found) {
      sendErr("RESOURCE_NOT_FOUND", `Explanation plan not found: ${expId}`);
      return true;
    }
    if (!lookup.allowed || !lookup.plan) {
      sendErr("PERMISSION_DENIED", `Access denied to explanation plan: ${expId}`);
      return true;
    }
    if (sub === "quality") {
      sendOk({
        explanation_id: lookup.plan.explanation_id,
        status: lookup.plan.status,
        version: lookup.plan.version,
        quality_report: lookup.plan.quality_report,
        refinement_history: lookup.plan.refinement_history,
        pacing_report: lookup.plan.pacing_report,
      });
    } else if (sub === "segments") {
      sendOk({
        explanation_id: lookup.plan.explanation_id,
        audience_profile: lookup.plan.audience_profile,
        explanation_segments: lookup.plan.explanation_segments,
      });
    } else {
      sendOk({ explanation_plan: lookup.plan });
    }
    return true;
  }

  // ── 3f. M7.5 Autonomous Visual Director API (/api/v1/visual-director/*) ──
  if (path === "/api/v1/visual-director/capabilities" && method === "GET") {
    const { probeM75RuntimeCapabilities } = await import("../../m75/index.js");
    const capabilities = await probeM75RuntimeCapabilities();
    sendOk({ capabilities });
    return true;
  }

  if (path === "/api/v1/visual-director/plan" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const persist = body.persist !== false;
    if (persist && !requireMutatorRole(user, "persist_visual_direction_plan", sendErr)) return true;
    const topicText = typeof body.topic === "string" ? body.topic.trim() : "";
    if (!topicText) {
      sendErr("VALIDATION_ERROR", "topic (non-empty string) is required");
      return true;
    }
    const san = sanitizeUntrustedResearchContent(topicText);
    if (san.injectionDetected) {
      sendErr("VALIDATION_ERROR", "Rejected topic containing prompt-injection directives", {
        matchedRuleIds: san.matchedRuleIds,
      });
      return true;
    }
    const idempHeader = extractHeader(req.headers, "idempotency-key");
    const { getSharedM75Engine } = await import("../../m75/index.js");
    const m75 = getSharedM75Engine({ db });
    try {
      const resPlan = await m75.generateVisualDirectionPlan({
        ...(body as any),
        topic: topicText,
        owner_id: user.id,
        persist,
        idempotency_key:
          idempHeader ?? (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined),
      });
      sendOk(
        { visual_direction_plan: resPlan.plan, deduplicated: resPlan.deduplicated },
        { status: persist && !resPlan.deduplicated ? 201 : 200 }
      );
    } catch (e) {
      sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
    }
    return true;
  }

  if (path === "/api/v1/visual-director/plans" && method === "GET") {
    const { getSharedM75Engine } = await import("../../m75/index.js");
    const m75 = getSharedM75Engine({ db });
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = m75.listVisualPlans(user, 100);
    const paged = paginateSlice(all, limit, offset);
    sendOk({ plans: paged.items }, { pagination: paged.pagination });
    return true;
  }

  const v1VisualPlanMatch = path.match(/^\/api\/v1\/visual-director\/plans\/([^/]+)(?:\/(quality))?$/);
  if (v1VisualPlanMatch && method === "GET") {
    const vpId = decodeURIComponent(v1VisualPlanMatch[1]!);
    const sub = v1VisualPlanMatch[2];
    const { isValidSafeId } = await import("../../m6/index.js");
    if (!isValidSafeId(vpId)) {
      sendErr("VALIDATION_ERROR", "Invalid visual plan ID");
      return true;
    }
    const { getSharedM75Engine } = await import("../../m75/index.js");
    const m75 = getSharedM75Engine({ db });
    const lookup = m75.getVisualPlanById(vpId, user);
    if (!lookup.found) {
      sendErr("RESOURCE_NOT_FOUND", `Visual direction plan not found: ${vpId}`);
      return true;
    }
    if (!lookup.allowed || !lookup.plan) {
      sendErr("PERMISSION_DENIED", `Access denied to visual direction plan: ${vpId}`);
      return true;
    }
    if (sub === "quality") {
      sendOk({
        visual_plan_id: lookup.plan.visual_plan_id,
        status: lookup.plan.status,
        version: lookup.plan.version,
        quality_report: lookup.plan.quality_report,
        refinement_history: lookup.plan.refinement_history,
        resource_estimates: lookup.plan.resource_estimates,
      });
    } else {
      sendOk({ visual_direction_plan: lookup.plan });
    }
    return true;
  }

  // ── 3g. M7.7 Universal Narrative & Storytelling API (/api/v1/narrative/*) ──
  if (path === "/api/v1/narrative/structures" && method === "GET") {
    const { M77_STORY_STRUCTURES, M77_STORYTELLING_STYLES, M77_PERSONAS } = await import("../../m77/index.js");
    sendOk({
      structures: Object.values(M77_STORY_STRUCTURES),
      styles: Object.values(M77_STORYTELLING_STYLES),
      personas: Object.values(M77_PERSONAS),
    });
    return true;
  }

  if (path === "/api/v1/narrative/plan" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    const persist = body.persist !== false;
    if (persist && !requireMutatorRole(user, "persist_narrative_plan", sendErr)) return true;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
      return true;
    }
    const { getSharedM77Engine } = await import("../../m77/index.js");
    const m77 = getSharedM77Engine({ db });
    const idempKey = extractHeader(req.headers, "idempotency-key") || (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined);
    const plan = await m77.generateNarrativePlan({
      topic: body.topic.trim(),
      language: typeof body.language === "string" ? body.language : "en",
      audience: typeof body.audience === "string" ? body.audience : undefined,
      durationPreset: typeof body.durationPreset === "string" ? (body.durationPreset as any) : undefined,
      targetDurationSec: typeof body.targetDurationSec === "number" ? body.targetDurationSec : undefined,
      narrativeStyle: typeof body.narrativeStyle === "string" ? (body.narrativeStyle as any) : undefined,
      narrativeStructure: typeof body.narrativeStructure === "string" ? (body.narrativeStructure as any) : undefined,
      hookType: typeof body.hookType === "string" ? (body.hookType as any) : undefined,
      personaId: typeof body.personaId === "string" ? (body.personaId as any) : undefined,
      parentPlanId: typeof body.parentPlanId === "string" ? body.parentPlanId : undefined,
      ownerId: user.id,
      idempotencyKey: idempKey,
      persist,
    });
    sendOk({ narrative_plan: plan }, { status: persist ? 201 : 200 });
    return true;
  }

  if (path === "/api/v1/narrative/variants" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
      return true;
    }
    const persist = body.persist === true;
    if (persist && !requireMutatorRole(user, "persist_narrative_variants", sendErr)) return true;
    const { getSharedM77Engine } = await import("../../m77/index.js");
    const m77 = getSharedM77Engine({ db });
    const cmp = await m77.compareNarrativeVariants({
      topic: body.topic.trim(),
      language: typeof body.language === "string" ? body.language : "en",
      audience: typeof body.audience === "string" ? body.audience : undefined,
      durationPreset: typeof body.durationPreset === "string" ? (body.durationPreset as any) : "60s",
      ownerId: user.id,
      persist,
    });
    sendOk({ comparison: cmp.report, plans: cmp.plans });
    return true;
  }

  if (path === "/api/v1/narrative/plans" && method === "GET") {
    const { getSharedM77Engine } = await import("../../m77/index.js");
    const m77 = getSharedM77Engine({ db });
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const scope = await loadOwnershipScope();
    const all = m77.listNarrativePlans({
      ownerScope: { isAdmin: scope.isAdmin, userId: user.id },
      limit: 100,
    });
    const paged = paginateSlice(all, limit, offset);
    sendOk({ plans: paged.items }, { pagination: paged.pagination });
    return true;
  }

  const v1NarrativeMatch = path.match(/^\/api\/v1\/narrative\/plans\/([^/]+)$/);
  if (v1NarrativeMatch && method === "GET") {
    const { getSharedM77Engine } = await import("../../m77/index.js");
    const m77 = getSharedM77Engine({ db });
    const scope = await loadOwnershipScope();
    const planId = decodeURIComponent(v1NarrativeMatch[1]!);
    const found = m77.getNarrativePlan(planId, { isAdmin: scope.isAdmin, userId: user.id });
    if (!found) {
      sendErr("RESOURCE_NOT_FOUND", `Narrative plan "${planId}" not found or access denied`);
      return true;
    }
    sendOk({ narrative_plan: found });
    return true;
  }

  // ── 3h. M7.8 Universal Adaptive Audio Intelligence Engine API (/api/v1/audio-intelligence/*) ─
  if (path === "/api/v1/audio-intelligence/capabilities" && method === "GET") {
    const { getSharedM78Engine } = await import("../../m78/index.js");
    const m78 = getSharedM78Engine({ db });
    const refresh = query.refresh === "true";
    const capabilities = await m78.getCapabilities(refresh);
    sendOk({ capabilities });
    return true;
  }

  if (path === "/api/v1/audio-intelligence/plan" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
      return true;
    }
    const { getSharedM78Engine } = await import("../../m78/index.js");
    const m78 = getSharedM78Engine({ db });
    const plan = await m78.createPlan(body as any);
    sendOk({ audio_plan: plan }, { status: 201 });
    return true;
  }

  if (path === "/api/v1/audio-intelligence/execute" && method === "POST") {
    if (!requireMutatorRole(user, "execute_audio_plan", sendErr)) return true;
    const body = (req.body || {}) as Record<string, unknown>;
    const { getSharedM78Engine } = await import("../../m78/index.js");
    const m78 = getSharedM78Engine({ db });
    let plan =
      typeof body.planId === "string" && body.planId.trim()
        ? m78.getPlanById(body.planId.trim())?.plan ?? null
        : null;
    if (!plan) {
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "Provide either an existing 'planId' or a non-empty 'topic'");
        return true;
      }
      plan = await m78.createPlan(body as any);
    }
    const result = await m78.executePlan(plan, {
      maxRefinementRetries:
        typeof body.maxRefinementRetries === "number" ? body.maxRefinementRetries : 2,
    });
    sendOk({ audio_result: result }, { status: result.status === "COMPLETED" ? 200 : 202 });
    return true;
  }

  if (path === "/api/v1/audio-intelligence/plans" && method === "GET") {
    const { getSharedM78Engine } = await import("../../m78/index.js");
    const m78 = getSharedM78Engine({ db });
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = m78.listPlans(100);
    const paged = paginateSlice(all, limit, offset);
    sendOk({ plans: paged.items }, { pagination: paged.pagination });
    return true;
  }

  const v1AudioPlanMatch = path.match(/^\/api\/v1\/audio-intelligence\/plans\/([^/]+)$/);
  if (v1AudioPlanMatch && method === "GET") {
    const { getSharedM78Engine } = await import("../../m78/index.js");
    const m78 = getSharedM78Engine({ db });
    const planId = decodeURIComponent(v1AudioPlanMatch[1]!);
    const found = m78.getPlanById(planId);
    if (!found) {
      sendErr("RESOURCE_NOT_FOUND", `Audio plan "${planId}" not found`);
      return true;
    }
    sendOk({ audio_plan: found.plan, audio_result: found.result });
    return true;
  }

  // ── 3i. M7.9 Universal Educational Quality Optimization Engine (/api/v1/educational-quality/*) ─
  if (path === "/api/v1/educational-quality/evaluate" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
      return true;
    }
    const { getSharedM79Engine } = await import("../../m79/index.js");
    const m79 = getSharedM79Engine({ db });
    const idempKey = extractHeader(req.headers, "idempotency-key") || undefined;
    const report = await m79.evaluate(
      {
        ...(body as any),
        topic: body.topic.trim(),
        ownerId: user.id,
        learningObjectives: Array.isArray(body.learningObjectives) ? body.learningObjectives : [],
      },
      { idempotencyKey: idempKey }
    );
    sendOk({ quality_report: report }, { status: 201 });
    return true;
  }

  if (path === "/api/v1/educational-quality/optimize" && method === "POST") {
    if (!requireMutatorRole(user, "optimize_educational_quality", sendErr)) return true;
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
      return true;
    }
    const { getSharedM79Engine } = await import("../../m79/index.js");
    const m79 = getSharedM79Engine({ db });
    const optRes = await m79.optimize(
      {
        ...(body as any),
        topic: body.topic.trim(),
        ownerId: user.id,
        learningObjectives: Array.isArray(body.learningObjectives) ? body.learningObjectives : [],
      },
      { maxIterations: typeof body.maxIterations === "number" ? body.maxIterations : 2 }
    );
    sendOk({ optimization: optRes }, { status: 200 });
    return true;
  }

  if (path === "/api/v1/educational-quality/reports" && method === "GET") {
    const { getSharedM79Engine } = await import("../../m79/index.js");
    const m79 = getSharedM79Engine({ db });
    const scope = await loadOwnershipScope();
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = m79.listReports({ ownerScope: { isAdmin: scope.isAdmin, userId: user.id }, limit: 100 });
    const paged = paginateSlice(all, limit, offset);
    sendOk({ reports: paged.items }, { pagination: paged.pagination });
    return true;
  }

  if (path === "/api/v1/educational-quality/optimizations" && method === "GET") {
    const { getSharedM79Engine } = await import("../../m79/index.js");
    const m79 = getSharedM79Engine({ db });
    const scope = await loadOwnershipScope();
    const items = m79.listOptimizations({ isAdmin: scope.isAdmin, userId: user.id });
    sendOk({ optimizations: items });
    return true;
  }

  const v1EduQualMatch = path.match(/^\/api\/v1\/educational-quality\/reports\/([^/]+)(?:\/(findings|objectives|review))?$/);
  if (v1EduQualMatch) {
    const reportId = decodeURIComponent(v1EduQualMatch[1]!);
    const sub = v1EduQualMatch[2];
    const { getSharedM79Engine } = await import("../../m79/index.js");
    const m79 = getSharedM79Engine({ db });
    const scope = await loadOwnershipScope();
    const lookup = m79.getReportById(reportId, { isAdmin: scope.isAdmin, userId: user.id });
    if (!lookup.found) {
      sendErr("RESOURCE_NOT_FOUND", `Educational quality report "${reportId}" not found`);
      return true;
    }
    if (!lookup.allowed || !lookup.report) {
      sendErr("PERMISSION_DENIED", `Access denied to educational quality report "${reportId}"`);
      return true;
    }
    if (sub === "review" && method === "POST") {
      if (!requireMutatorRole(user, "submit_human_review", sendErr)) return true;
      const body = (req.body || {}) as Record<string, unknown>;
      const decision = body.decision;
      if (decision !== "APPROVED" && decision !== "REJECTED" && decision !== "NEEDS_CHANGES") {
        sendErr("VALIDATION_ERROR", "decision must be APPROVED, REJECTED, or NEEDS_CHANGES");
        return true;
      }
      const updated = m79.submitHumanReview({
        reportId,
        reviewerId: user.id,
        decision,
        notes: typeof body.notes === "string" ? body.notes : undefined,
      });
      sendOk({ quality_report: updated });
      return true;
    }
    if (method === "GET") {
      if (sub === "findings") {
        sendOk({
          reportId,
          criticalFindings: lookup.report.criticalFindings,
          majorDefects: lookup.report.majorDefects,
          warnings: lookup.report.warnings,
          rootCauseDiagnoses: lookup.report.rootCauseDiagnoses,
        });
      } else if (sub === "objectives") {
        sendOk({
          reportId,
          objectiveCoverageMatrix: lookup.report.objectiveCoverageMatrix,
        });
      } else {
        sendOk({ quality_report: lookup.report });
      }
      return true;
    }
  }

  // ── 3j. M7.10 Universal Autonomous Production Intelligence Engine (/api/v1/production-intelligence/*) ─
  if (path === "/api/v1/production-intelligence/capabilities" && method === "GET") {
    const { probeProductionCapabilities } = await import("../../m710/index.js");
    const caps = await probeProductionCapabilities();
    sendOk({ capabilities: caps });
    return true;
  }

  if (path === "/api/v1/production-intelligence/plan" && method === "POST") {
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.topic !== "string" || !body.topic.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
      return true;
    }
    const { getSharedM710Engine } = await import("../../m710/index.js");
    const m710 = getSharedM710Engine({ db });
    const idempKey = extractHeader(req.headers, "idempotency-key") || undefined;
    try {
      const plan = await m710.createProductionPlan(
        {
          ...(body as any),
          topic: body.topic.trim(),
          ownerId: user.id,
        },
        { idempotencyKey: idempKey }
      );
      sendOk({ production_plan: plan }, { status: 201 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith("SECURITY_REJECTED")) {
        sendErr("VALIDATION_ERROR", msg);
      } else {
        sendErr("INTERNAL_ERROR", msg);
      }
    }
    return true;
  }

  if (path === "/api/v1/production-intelligence/execute" && method === "POST") {
    if (!requireMutatorRole(user, "execute_production_intelligence", sendErr)) return true;
    const body = (req.body || {}) as Record<string, unknown>;
    const { getSharedM710Engine } = await import("../../m710/index.js");
    const m710 = getSharedM710Engine({ db });
    let plan = null;
    if (typeof body.planId === "string" && body.planId.trim()) {
      const scope = await loadOwnershipScope();
      const found = m710.getPlanById(body.planId.trim(), { isAdmin: scope.isAdmin, userId: user.id });
      if (!found.found) {
        sendErr("RESOURCE_NOT_FOUND", `Production intelligence plan "${body.planId}" not found`);
        return true;
      }
      if (!found.allowed || !found.plan) {
        sendErr("PERMISSION_DENIED", `Access denied to production intelligence plan "${body.planId}"`);
        return true;
      }
      plan = found.plan;
    } else if (typeof body.topic === "string" && body.topic.trim()) {
      plan = await m710.createProductionPlan({
        ...(body as any),
        topic: body.topic.trim(),
        ownerId: user.id,
      });
    } else {
      sendErr("VALIDATION_ERROR", "Provide either 'planId' or non-empty 'topic'");
      return true;
    }
    const run = await m710.executeProductionRun(plan, {
      renderRealMp4: body.renderRealMp4 === true,
    });
    sendOk({ production_run: run }, { status: 200 });
    return true;
  }

  if (path === "/api/v1/production-intelligence/runs" && method === "GET") {
    const { getSharedM710Engine } = await import("../../m710/index.js");
    const m710 = getSharedM710Engine({ db });
    const scope = await loadOwnershipScope();
    const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
    const all = m710.listRuns({ isAdmin: scope.isAdmin, userId: user.id }, 100);
    const paged = paginateSlice(all, limit, offset);
    sendOk({ runs: paged.items }, { pagination: paged.pagination });
    return true;
  }

  if (path === "/api/v1/production-intelligence/memory" && method === "GET") {
    const { getSharedM710Engine } = await import("../../m710/index.js");
    const m710 = getSharedM710Engine({ db });
    const items = m710.listMemoryObservations(50);
    sendOk({ memory_observations: items });
    return true;
  }

  const v1ProdPlanMatch = path.match(/^\/api\/v1\/production-intelligence\/plans\/([^/]+)$/);
  if (v1ProdPlanMatch && method === "GET") {
    const planId = decodeURIComponent(v1ProdPlanMatch[1]!);
    const { getSharedM710Engine } = await import("../../m710/index.js");
    const m710 = getSharedM710Engine({ db });
    const scope = await loadOwnershipScope();
    const lookup = m710.getPlanById(planId, { isAdmin: scope.isAdmin, userId: user.id });
    if (!lookup.found) {
      sendErr("RESOURCE_NOT_FOUND", `Production intelligence plan "${planId}" not found`);
      return true;
    }
    if (!lookup.allowed || !lookup.plan) {
      sendErr("PERMISSION_DENIED", `Access denied to production intelligence plan "${planId}"`);
      return true;
    }
    sendOk({ production_plan: lookup.plan });
    return true;
  }

  const v1ProdRunMatch = path.match(/^\/api\/v1\/production-intelligence\/runs\/([^/]+)(?:\/(recover))?$/);
  if (v1ProdRunMatch) {
    const runId = decodeURIComponent(v1ProdRunMatch[1]!);
    const sub = v1ProdRunMatch[2];
    const { getSharedM710Engine } = await import("../../m710/index.js");
    const m710 = getSharedM710Engine({ db });
    const scope = await loadOwnershipScope();
    const lookup = m710.getRunById(runId, { isAdmin: scope.isAdmin, userId: user.id });
    if (!lookup.found) {
      sendErr("RESOURCE_NOT_FOUND", `Production intelligence run "${runId}" not found`);
      return true;
    }
    if (!lookup.allowed || !lookup.run) {
      sendErr("PERMISSION_DENIED", `Access denied to production intelligence run "${runId}"`);
      return true;
    }
    if (sub === "recover" && method === "POST") {
      if (!requireMutatorRole(user, "recover_production_run", sendErr)) return true;
      const recovered = await m710.recoverRun(runId);
      sendOk({ production_run: recovered });
      return true;
    }
    if (!sub && method === "GET") {
      sendOk({ production_run: lookup.run });
      return true;
    }
  }


  return false;
}

export const intelligenceSubRouter: M69SubRouterModule = {
  id: "m69.routes.intelligence",
  domain: "intelligence_m7",
  handler: handleIntelligenceRoutes,
};
