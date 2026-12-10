/**
 * M6.9 Sub-Router — M8.1–M8.6 Interactive Visualization, Simulation, 2D/3D, Algorithm/Math & Science Labs.
 */
import type { M69RouteContext, M69SubRouterModule } from "./types.js";

export async function handleInteractiveLabsRoutes(ctx: M69RouteContext): Promise<boolean> {
  const { req, path, method, query, sendOk, sendErr } = ctx;

  // ── M8.1 Interactive Visualization Engine ──────────────────────────────
  if (path === "/api/v1/visualizations/types" && method === "GET") {
    const { listM81VisualizationTypes } = await import("../../m81/index.js");
    sendOk({ types: listM81VisualizationTypes(), total: 15 });
    return true;
  }

  if (path === "/api/v1/visualizations/create" && method === "POST") {
    const { getSharedM81Engine } = await import("../../m81/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const topic = typeof b.topic === "string" ? b.topic : "";
    const exp = getSharedM81Engine().createExperience({
      topic,
      params: (b.params && typeof b.params === "object" ? b.params : undefined) as Record<string, unknown> | undefined,
      semanticContext: (b.semanticContext && typeof b.semanticContext === "object" ? b.semanticContext : undefined) as any,
      bypassCache: Boolean(b.bypassCache),
    });
    if (!exp.validation.passed) {
      sendErr("SCIENTIFIC_VALIDATION_BLOCKED", exp.validation.summary, { experience: exp }, 422);
      return true;
    }
    sendOk(exp);
    return true;
  }

  if (path === "/api/v1/visualizations/interact" && method === "POST") {
    const { getSharedM81Engine } = await import("../../m81/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (!b.experience || !b.command) {
      sendErr("VALIDATION_ERROR", "Missing required fields: experience and command", {});
      return true;
    }
    const updated = getSharedM81Engine().applyInteraction(b.experience as any, b.command as any);
    sendOk(updated);
    return true;
  }

  if (path === "/api/v1/visualizations/validate" && method === "POST") {
    const { validateM81Visualization } = await import("../../m81/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (!b.semanticContext || !b.scene) {
      sendErr("VALIDATION_ERROR", "Missing required fields: semanticContext and scene", {});
      return true;
    }
    sendOk(validateM81Visualization(b.semanticContext as any, b.scene as any));
    return true;
  }

  // ── M8.2 Interactive Simulation Engine ─────────────────────────────────
  if (path === "/api/v1/simulations/registry" && method === "GET") {
    const { listM82SimulationDefinitions } = await import("../../m82/index.js");
    const definitions = listM82SimulationDefinitions();
    sendOk({ simulations: definitions, total: definitions.length });
    return true;
  }

  if (path === "/api/v1/simulations/sessions" && method === "POST") {
    const { getSharedM82Runtime } = await import("../../m82/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const topic = typeof b.topic === "string" ? b.topic : "";
    const session = getSharedM82Runtime().createSession({
      topic,
      parameters: (b.parameters && typeof b.parameters === "object" ? b.parameters : undefined) as Record<string, number | string | boolean> | undefined,
      seed: typeof b.seed === "number" ? b.seed : undefined,
      maxSteps: typeof b.maxSteps === "number" ? b.maxSteps : undefined,
      speedMs: typeof b.speedMs === "number" ? b.speedMs : undefined,
      semanticContext: (b.semanticContext && typeof b.semanticContext === "object" ? b.semanticContext : undefined) as any,
    });
    if (!session.validation.passed) {
      sendErr("SCIENTIFIC_VALIDATION_BLOCKED", session.validation.summary, { session }, 422);
      return true;
    }
    sendOk(session, { status: 201 });
    return true;
  }

  const simSessionMatch = /^\/api\/v1\/simulations\/sessions\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (simSessionMatch && method === "GET") {
    const { getSharedM82Runtime } = await import("../../m82/index.js");
    const found = getSharedM82Runtime().getSession(simSessionMatch[1]!);
    if (!found) {
      sendErr("RESOURCE_NOT_FOUND", `Simulation session ${simSessionMatch[1]} not found`, {});
      return true;
    }
    sendOk(found);
    return true;
  }

  const simControlMatch = /^\/api\/v1\/simulations\/sessions\/([a-zA-Z0-9_-]+)\/control$/.exec(path);
  if (simControlMatch && method === "POST") {
    const { getSharedM82Runtime } = await import("../../m82/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (!b.action || typeof b.action !== "string") {
      sendErr("VALIDATION_ERROR", "Missing required field: action", {});
      return true;
    }
    try {
      const updated = getSharedM82Runtime().controlSession(simControlMatch[1]!, b as any);
      sendOk(updated);
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Session not found", {});
    }
    return true;
  }

  if (path === "/api/v1/simulations/experiments" && method === "GET") {
    const { getSharedM82ExperimentManager } = await import("../../m82/index.js");
    const experiments = getSharedM82ExperimentManager().listExperiments(50);
    sendOk({ experiments, total: experiments.length });
    return true;
  }

  if (path === "/api/v1/simulations/experiments" && method === "POST") {
    const { getSharedM82ExperimentManager } = await import("../../m82/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const topic = typeof b.topic === "string" ? b.topic : "";
    if (!topic.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: topic", {});
      return true;
    }
    const record = getSharedM82ExperimentManager().createAndRunExperiment({
      name: typeof b.name === "string" ? b.name : undefined,
      topic,
      parameters: (b.parameters && typeof b.parameters === "object" ? b.parameters : undefined) as Record<string, number | string | boolean> | undefined,
      seed: typeof b.seed === "number" ? b.seed : undefined,
      steps: typeof b.steps === "number" ? b.steps : undefined,
    });
    sendOk(record, { status: 201 });
    return true;
  }

  if (path === "/api/v1/simulations/experiments/compare" && method === "POST") {
    const { getSharedM82ExperimentManager } = await import("../../m82/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.leftId !== "string" || typeof b.rightId !== "string") {
      sendErr("VALIDATION_ERROR", "Missing required fields: leftId and rightId", {});
      return true;
    }
    try {
      const comparison = getSharedM82ExperimentManager().compareExperiments(b.leftId, b.rightId);
      sendOk(comparison);
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experiment not found", {});
    }
    return true;
  }

  const expExportMatch = /^\/api\/v1\/simulations\/experiments\/([a-zA-Z0-9_-]+)\/export$/.exec(path);
  if (expExportMatch && method === "GET") {
    const { getSharedM82ExperimentManager } = await import("../../m82/index.js");
    const format = req.query?.format === "csv" ? "csv" : "json";
    try {
      const exported = getSharedM82ExperimentManager().exportExperiment(expExportMatch[1]!, format);
      sendOk(exported);
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experiment not found", {});
    }
    return true;
  }

  // ── M8.3 Universal 2D/3D Experience Engine ─────────────────────────────
  if (path === "/api/v1/experiences/objects" && method === "GET") {
    const { listM83SpatialObjectTemplates } = await import("../../m83/index.js");
    const objects = listM83SpatialObjectTemplates();
    sendOk({ objects, total: objects.length });
    return true;
  }

  if (path === "/api/v1/experiences/plan-mode" && method === "POST") {
    const { buildCanonicalSemanticContext } = await import("../../m81/index.js");
    const { planM83RenderMode } = await import("../../m83/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const topic = typeof b.topic === "string" ? b.topic : "";
    const semantic = buildCanonicalSemanticContext(topic);
    const decision = planM83RenderMode(semantic, {
      prefer3D: Boolean(b.prefer3D),
      webglAvailable: b.webglAvailable !== false,
      hasAnatomicalModelData: Boolean(b.hasAnatomicalModelData),
    });
    sendOk({ topic, conceptId: semantic.normalizedConceptId, decision });
    return true;
  }

  if (path === "/api/v1/experiences/create" && method === "POST") {
    const { getSharedM83Engine } = await import("../../m83/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const topic = typeof b.topic === "string" ? b.topic : "";
    const scene = getSharedM83Engine().createExperience({
      topic,
      prefer3D: Boolean(b.prefer3D),
      webglAvailable: b.webglAvailable !== false,
      reducedMotion: Boolean(b.reducedMotion),
      width: typeof b.width === "number" ? b.width : undefined,
      height: typeof b.height === "number" ? b.height : undefined,
      simParameters: (b.simParameters && typeof b.simParameters === "object" ? b.simParameters : undefined) as Record<string, number | string | boolean> | undefined,
      semanticContext: (b.semanticContext && typeof b.semanticContext === "object" ? b.semanticContext : undefined) as any,
    });
    if (!scene.validation.passed) {
      sendErr("SCIENTIFIC_VALIDATION_BLOCKED", scene.validation.summary, { scene }, 422);
      return true;
    }
    sendOk(scene, { status: 201 });
    return true;
  }

  const m83GetMatch = /^\/api\/v1\/experiences\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (m83GetMatch && method === "GET") {
    const { getSharedM83Engine } = await import("../../m83/index.js");
    const found = getSharedM83Engine().getExperience(m83GetMatch[1]!);
    if (!found) {
      sendErr("RESOURCE_NOT_FOUND", `Experience ${m83GetMatch[1]} not found`, {});
      return true;
    }
    sendOk(found);
    return true;
  }

  if (m83GetMatch && method === "DELETE") {
    const { getSharedM83Engine } = await import("../../m83/index.js");
    const disposed = getSharedM83Engine().disposeExperience(m83GetMatch[1]!);
    sendOk(disposed);
    return true;
  }

  const m83ControlMatch = /^\/api\/v1\/experiences\/([a-zA-Z0-9_-]+)\/control$/.exec(path);
  if (m83ControlMatch && method === "POST") {
    const { getSharedM83Engine } = await import("../../m83/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (!b.action || typeof b.action !== "string") {
      sendErr("VALIDATION_ERROR", "Missing required field: action", {});
      return true;
    }
    try {
      const updated = getSharedM83Engine().controlExperience(m83ControlMatch[1]!, b as any);
      sendOk(updated);
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experience not found", {});
    }
    return true;
  }

  const m83RenderMatch = /^\/api\/v1\/experiences\/([a-zA-Z0-9_-]+)\/render$/.exec(path);
  if (m83RenderMatch && method === "GET") {
    const { getSharedM83Engine } = await import("../../m83/index.js");
    const rawFmt = req.query?.format;
    const fmt = rawFmt === "png" ? "png" : rawFmt === "video_adapter" ? "video_adapter" : "svg";
    try {
      const rendered = getSharedM83Engine().renderArtifact(m83RenderMatch[1]!, fmt);
      sendOk(rendered);
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experience not found", {});
    }
    return true;
  }

  // ── M8.4 Interactive Algorithm & Mathematics Lab ─────────────────────────
  if (path === "/api/v1/lab/algorithms" && method === "GET") {
    const { listM84Algorithms } = await import("../../m84/index.js");
    const algorithms = listM84Algorithms();
    sendOk({ algorithms, total: algorithms.length });
    return true;
  }

  if (path === "/api/v1/lab/algorithms/execute" && method === "POST") {
    const { executeM84Algorithm } = await import("../../m84/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.algorithmId !== "string" || !b.algorithmId.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: algorithmId", {});
      return true;
    }
    try {
      const result = executeM84Algorithm(
        b.algorithmId.trim(),
        (b.input && typeof b.input === "object" ? b.input : {}) as Record<string, unknown>
      );
      sendOk(result);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Algorithm execution error", {});
    }
    return true;
  }

  if (path === "/api/v1/lab/algorithms/compare" && method === "POST") {
    const { compareM84Algorithms } = await import("../../m84/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (!Array.isArray(b.algorithmIds) || b.algorithmIds.length < 2) {
      sendErr("VALIDATION_ERROR", "Provide at least 2 algorithmIds to compare", {});
      return true;
    }
    try {
      const comparison = compareM84Algorithms({
        algorithmIds: b.algorithmIds.map(String),
        input: (b.input && typeof b.input === "object" ? b.input : {}) as Record<string, unknown>,
      });
      sendOk(comparison);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Comparison error", {});
    }
    return true;
  }

  if (path === "/api/v1/lab/algorithms/benchmark" && method === "POST") {
    const { benchmarkM84Algorithms } = await import("../../m84/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const bench = benchmarkM84Algorithms({
        algorithmIds: Array.isArray(b.algorithmIds) ? b.algorithmIds.map(String) : undefined,
        sizes: Array.isArray(b.sizes) ? b.sizes.map(Number) : undefined,
        seed: typeof b.seed === "number" ? b.seed : undefined,
      });
      sendOk(bench);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Benchmark error", {});
    }
    return true;
  }

  if (path === "/api/v1/lab/math/evaluate" && method === "POST") {
    const { evaluateM84MathModule } = await import("../../m84/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.moduleId !== "string" || !b.moduleId.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: moduleId", {});
      return true;
    }
    try {
      const result = evaluateM84MathModule(
        b.moduleId.trim(),
        (b.inputs && typeof b.inputs === "object" ? b.inputs : {}) as Record<string, unknown>
      );
      sendOk(result);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Math evaluation error", {});
    }
    return true;
  }

  if (path === "/api/v1/lab/expression/evaluate" && method === "POST") {
    const { evaluateSafeExpression, sampleSafeExpressionPlot } = await import("../../m84/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.expression !== "string" || !b.expression.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: expression", {});
      return true;
    }
    try {
      const vars = (b.variables && typeof b.variables === "object" ? b.variables : { x: 2 }) as Record<string, number>;
      const evalRes = evaluateSafeExpression(b.expression, vars);
      const plot = b.includePlot === true ? sampleSafeExpressionPlot(b.expression, -6, 6, 49) : undefined;
      sendOk({ ...evalRes, plot });
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Unsafe or malformed expression", {});
    }
    return true;
  }

  if (path === "/api/v1/lab/crypto/inspect" && method === "POST") {
    const { inspectBitcoinCryptoLab } = await import("../../m84/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const lab = inspectBitcoinCryptoLab({
        inputText: typeof b.inputText === "string" ? b.inputText : undefined,
        nonce: typeof b.nonce === "number" ? b.nonce : undefined,
        difficultyZeros: typeof b.difficultyZeros === "number" ? b.difficultyZeros : undefined,
        transactions: Array.isArray(b.transactions) ? b.transactions.map(String) : undefined,
        rsaMessage: typeof b.rsaMessage === "number" ? b.rsaMessage : undefined,
      });
      sendOk(lab);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Crypto inspection error", {});
    }
    return true;
  }

  if (path === "/api/v1/lab/experiments" && method === "GET") {
    const { defaultM84ExperimentStore } = await import("../../m84/index.js");
    const experiments = defaultM84ExperimentStore.list();
    sendOk({ experiments, total: experiments.length });
    return true;
  }

  if (path === "/api/v1/lab/experiments" && method === "POST") {
    const { defaultM84ExperimentStore } = await import("../../m84/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const exp = defaultM84ExperimentStore.create({
      name: typeof b.name === "string" ? b.name : "M8.4 Lab Experiment",
      kind: (b.kind === "comparison" || b.kind === "math" || b.kind === "crypto" ? b.kind : "algorithm"),
      algorithmIds: Array.isArray(b.algorithmIds) ? b.algorithmIds.map(String) : [],
      input: (b.input && typeof b.input === "object" ? b.input : {}) as Record<string, unknown>,
      resultSummary: (b.resultSummary && typeof b.resultSummary === "object" ? b.resultSummary : {}) as Record<string, unknown>,
    });
    sendOk(exp, { status: 201 });
    return true;
  }

  const m84ExportMatch = /^\/api\/v1\/lab\/experiments\/([a-zA-Z0-9_-]+)\/export$/.exec(path);
  if (m84ExportMatch && method === "GET") {
    const { defaultM84ExperimentStore } = await import("../../m84/index.js");
    const fmt = req.query?.format === "csv" ? "csv" : "json";
    try {
      const exported = defaultM84ExperimentStore.exportExperiment(m84ExportMatch[1]!, fmt);
      sendOk(exported);
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experiment not found", {});
    }
    return true;
  }

  // ── M8.5 Interactive Science Lab ─────────────────────────────────────────
  if (path === "/api/v1/science/domains" && method === "GET") {
    const { M85_DOMAIN_REGISTRY } = await import("../../m85/index.js");
    sendOk({ domains: M85_DOMAIN_REGISTRY, total: M85_DOMAIN_REGISTRY.length });
    return true;
  }

  if (path === "/api/v1/science/models" && method === "GET") {
    const { listM85Models } = await import("../../m85/index.js");
    const models = listM85Models();
    sendOk({ models, total: models.length });
    return true;
  }

  if (path === "/api/v1/science/experiments/run" && method === "POST") {
    const { runM85ScienceExperiment } = await import("../../m85/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.modelId !== "string" || !b.modelId.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: modelId", {});
      return true;
    }
    try {
      const result = runM85ScienceExperiment(
        b.modelId.trim(),
        (b.parameters && typeof b.parameters === "object" ? b.parameters : {}) as Record<string, unknown>
      );
      sendOk(result);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Science experiment execution error", {});
    }
    return true;
  }

  if (path === "/api/v1/science/experiments/from-topic" && method === "POST") {
    const { createM85ScienceExperienceFromTopic } = await import("../../m85/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.topic !== "string" || !b.topic.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: topic", {});
      return true;
    }
    try {
      const out = createM85ScienceExperienceFromTopic(
        b.topic.trim(),
        (b.parameters && typeof b.parameters === "object" ? b.parameters : {}) as Record<string, unknown>
      );
      sendOk(out);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Topic science experiment failed", {});
    }
    return true;
  }

  if (path === "/api/v1/science/experiments/compare" && method === "POST") {
    const { compareM85Experiments } = await import("../../m85/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.modelId !== "string" || !b.modelId.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: modelId", {});
      return true;
    }
    try {
      const cmp = compareM85Experiments({
        modelId: b.modelId.trim(),
        leftParameters: (b.leftParameters && typeof b.leftParameters === "object" ? b.leftParameters : {}) as Record<string, unknown>,
        rightParameters: (b.rightParameters && typeof b.rightParameters === "object" ? b.rightParameters : {}) as Record<string, unknown>,
      });
      sendOk(cmp);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Science comparison failed", {});
    }
    return true;
  }

  if (path === "/api/v1/science/units/convert" && method === "POST") {
    const { convertUnit } = await import("../../m85/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const converted = convertUnit(Number(b.value), String(b.fromUnit ?? ""), String(b.toUnit ?? ""));
      sendOk({ value: Number(b.value), fromUnit: b.fromUnit, toUnit: b.toUnit, converted });
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Unit conversion failed", {});
    }
    return true;
  }

  if (path === "/api/v1/science/experiments" && method === "GET") {
    const { defaultM85ScienceStore } = await import("../../m85/index.js");
    const experiments = defaultM85ScienceStore.list();
    sendOk({ experiments, total: experiments.length });
    return true;
  }

  if (path === "/api/v1/science/experiments" && method === "POST") {
    const { defaultM85ScienceStore, runM85ScienceExperiment } = await import("../../m85/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.modelId !== "string" || !b.modelId.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: modelId", {});
      return true;
    }
    try {
      const run = runM85ScienceExperiment(
        b.modelId.trim(),
        (b.parameters && typeof b.parameters === "object" ? b.parameters : {}) as Record<string, unknown>
      );
      const saved = defaultM85ScienceStore.createFromRun(typeof b.name === "string" ? b.name : run.name, run);
      sendOk({ saved, run }, { status: 201 });
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Failed to save science experiment", {});
    }
    return true;
  }

  const m85ExportMatch = /^\/api\/v1\/science\/experiments\/([a-zA-Z0-9_-]+)\/export$/.exec(path);
  if (m85ExportMatch && method === "GET") {
    const { defaultM85ScienceStore } = await import("../../m85/index.js");
    const fmt = req.query?.format === "csv" ? "csv" : "json";
    try {
      const exported = defaultM85ScienceStore.export(m85ExportMatch[1]!, fmt);
      sendOk(exported);
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Science experiment not found", {});
    }
    return true;
  }

  // ── M8.6 Real-Time Parameter & Experiment Controller ─────────────────────
  if (path === "/api/v1/controller/models" && method === "GET") {
    const { listM86ControllableModels } = await import("../../m86/index.js");
    const models = listM86ControllableModels();
    sendOk({ models, total: models.length });
    return true;
  }

  if (path === "/api/v1/controller/parameters" && method === "GET") {
    const { getM86ModelParameters } = await import("../../m86/index.js");
    const modelId = typeof req.query?.modelId === "string" ? req.query.modelId.trim() : "";
    if (!modelId) {
      sendErr("VALIDATION_ERROR", "Missing required query param: modelId", {});
      return true;
    }
    try {
      const parameters = getM86ModelParameters(modelId);
      sendOk({ modelId, parameters, total: parameters.length });
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Model not found", {});
    }
    return true;
  }

  if (path === "/api/v1/controller/sessions" && method === "POST") {
    const { getSharedM86Controller } = await import("../../m86/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.modelId !== "string" || !b.modelId.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: modelId", {});
      return true;
    }
    try {
      const session = getSharedM86Controller().createSession({
        modelId: b.modelId.trim(),
        initialParameters: (b.initialParameters && typeof b.initialParameters === "object" ? b.initialParameters : undefined) as Record<string, unknown> | undefined,
        updateMode: b.updateMode === "apply_to_run" ? "apply_to_run" : "live",
        seed: typeof b.seed === "number" ? b.seed : undefined,
      });
      sendOk(session, { status: 201 });
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Failed to create controller session", {});
    }
    return true;
  }

  const m86SessMatch = /^\/api\/v1\/controller\/sessions\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (m86SessMatch && method === "GET") {
    const { getSharedM86Controller } = await import("../../m86/index.js");
    const found = getSharedM86Controller().getSession(m86SessMatch[1]!);
    if (!found) {
      sendErr("RESOURCE_NOT_FOUND", `Controller session ${m86SessMatch[1]} not found`, {});
      return true;
    }
    sendOk(found);
    return true;
  }

  if (m86SessMatch && method === "DELETE") {
    const { getSharedM86Controller } = await import("../../m86/index.js");
    sendOk({ sessionId: m86SessMatch[1], disposed: getSharedM86Controller().disposeSession(m86SessMatch[1]!) });
    return true;
  }

  const m86ParamMatch = /^\/api\/v1\/controller\/sessions\/([a-zA-Z0-9_-]+)\/parameters$/.exec(path);
  if (m86ParamMatch && method === "POST") {
    const { getSharedM86Controller } = await import("../../m86/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (!b.parameters || typeof b.parameters !== "object") {
      sendErr("VALIDATION_ERROR", "Missing required field: parameters object", {});
      return true;
    }
    try {
      const updated = getSharedM86Controller().updateParameters(
        m86ParamMatch[1]!,
        b.parameters as Record<string, unknown>,
        {
          forceApplyNow: Boolean(b.forceApplyNow),
          clientRevision: typeof b.clientRevision === "number" ? b.clientRevision : undefined,
        }
      );
      sendOk(updated);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Parameter update rejected", {});
    }
    return true;
  }

  const m86CtrlMatch = /^\/api\/v1\/controller\/sessions\/([a-zA-Z0-9_-]+)\/control$/.exec(path);
  if (m86CtrlMatch && method === "POST") {
    const { getSharedM86Controller } = await import("../../m86/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.action !== "string" || !b.action.trim()) {
      sendErr("VALIDATION_ERROR", "Missing required field: action", {});
      return true;
    }
    try {
      const updated = getSharedM86Controller().control(m86CtrlMatch[1]!, b as any);
      sendOk(updated);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Control command failed", {});
    }
    return true;
  }

  if (path === "/api/v1/controller/presets" && method === "GET") {
    const { defaultM86PresetStore } = await import("../../m86/index.js");
    const modelId = typeof req.query?.modelId === "string" ? req.query.modelId : undefined;
    const presets = defaultM86PresetStore.list(modelId);
    sendOk({ presets, total: presets.length });
    return true;
  }

  if (path === "/api/v1/controller/presets" && method === "POST") {
    const { defaultM86PresetStore } = await import("../../m86/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const saved = defaultM86PresetStore.savePreset({
        name: String(b.name ?? ""),
        description: typeof b.description === "string" ? b.description : "",
        modelId: String(b.modelId ?? ""),
        modelVersion: typeof b.modelVersion === "string" ? b.modelVersion : undefined,
        parameters: (b.parameters && typeof b.parameters === "object" ? b.parameters : {}) as Record<string, unknown>,
        seed: typeof b.seed === "number" ? b.seed : undefined,
        confirmOverwrite: Boolean(b.confirmOverwrite),
      });
      sendOk(saved, { status: 201 });
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Preset save failed", {});
    }
    return true;
  }

  if (path === "/api/v1/controller/presets/import" && method === "POST") {
    const { defaultM86PresetStore } = await import("../../m86/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const imported = defaultM86PresetStore.importPreset(
        typeof b.presetJson === "string" ? b.presetJson : JSON.stringify(b.preset ?? {}),
        Boolean(b.confirmOverwrite)
      );
      sendOk(imported, { status: 201 });
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Preset import failed", {});
    }
    return true;
  }

  const m86DupMatch = /^\/api\/v1\/controller\/presets\/([a-zA-Z0-9_-]+)\/duplicate$/.exec(path);
  if (m86DupMatch && method === "POST") {
    const { defaultM86PresetStore } = await import("../../m86/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const dup = defaultM86PresetStore.duplicatePreset(
        m86DupMatch[1]!,
        typeof b.name === "string" ? b.name : undefined
      );
      sendOk(dup, { status: 201 });
    } catch (err) {
      sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Preset not found", {});
    }
    return true;
  }

  if (path === "/api/v1/controller/compare" && method === "POST") {
    const { compareM86Configurations } = await import("../../m86/index.js");
    const b = (req.body ?? {}) as Record<string, unknown>;
    try {
      const cmp = compareM86Configurations({
        modelId: String(b.modelId ?? ""),
        modelVersion: typeof b.modelVersion === "string" ? b.modelVersion : undefined,
        configurations: Array.isArray(b.configurations) ? (b.configurations as any[]) : [],
      });
      sendOk(cmp);
    } catch (err) {
      sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Multi-run comparison failed", {});
    }
    return true;
  }

  // -------------------------------------------------------------------------

  return false;
}

export const interactiveLabsSubRouter: M69SubRouterModule = {
  id: "m69.routes.interactive-labs",
  domain: "interactive_labs_m81_m86",
  handler: handleInteractiveLabsRoutes,
};
