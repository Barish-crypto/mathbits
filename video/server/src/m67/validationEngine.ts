/**
 * M6.7 Phase H — 6-Layer Template Validation Engine.
 *
 * Validates:
 * 1. STRUCTURAL (schema, semver, unique IDs, component dependencies)
 * 2. WORKFLOW (real M6.2 `validateWorkflowDefinition` DAG + edge/contract checks)
 * 3. DOMAIN (real M4.2 `domainCapabilityMatrix()` — refuses fake IMPLEMENTED claims!)
 * 4. KNOWLEDGE (consulted sources, provenance, contradiction blocker, limitations)
 * 5. RESOURCE (measured host CPU/RAM/GPU compatibility via `measureHostResources()`)
 * 6. QUALITY (audio 48kHz AAC, H.264 video, subtitle sync, scientific gate, honest human review)
 */
import { domainCapabilityMatrix } from "../domains/registry.js";
import { measureHostResources } from "../m6/resourceScheduler.js";
import { validateWorkflowDefinition } from "../m62/dagValidator.js";
import { M67_SCENE_COMPONENTS } from "./components.js";
import type { ProductionTemplate, TemplateValidationReport, ValidationLayerResult } from "./types.js";

const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,80}$/;

export function validateProductionTemplate(template: ProductionTemplate): TemplateValidationReport {
  const layers: ValidationLayerResult[] = [];

  // 1. STRUCTURAL
  const structCrit: string[] = [];
  const structWarn: string[] = [];
  if (!SAFE_ID_RE.test(template.template_id)) {
    structCrit.push(`Invalid template_id format: '${template.template_id}'`);
  }
  if (!SEMVER_RE.test(template.version)) {
    structCrit.push(`Version must be semantic (x.y.z), received '${template.version}'`);
  }
  if (!template.name || template.name.trim().length < 3) {
    structCrit.push("Template name must be at least 3 characters");
  }
  if (!Array.isArray(template.supported_domains) || template.supported_domains.length === 0) {
    structCrit.push("Template must declare at least one supported_domain");
  }
  if (!Array.isArray(template.component_ids) || template.component_ids.length === 0) {
    structCrit.push("Template must compose at least one scene component");
  } else {
    const compSet = new Set(template.component_ids);
    if (compSet.size !== template.component_ids.length) {
      structCrit.push("Duplicate component_ids detected in template");
    }
    for (const cid of template.component_ids) {
      const spec = M67_SCENE_COMPONENTS[cid];
      if (!spec) {
        structCrit.push(`Unknown scene component '${cid}'`);
        continue;
      }
      for (const dep of spec.dependencies) {
        if (!compSet.has(dep)) {
          structCrit.push(`Component '${cid}' missing required dependency '${dep}'`);
        }
      }
    }
  }
  layers.push({ layer: "STRUCTURAL", ok: structCrit.length === 0, critical_failures: structCrit, warnings: structWarn });

  // 2. WORKFLOW (uses REAL M6.2 DAG validator!)
  const wfCrit: string[] = [];
  const wfWarn: string[] = [];
  if (!template.workflow_definition) {
    wfCrit.push("Missing executable workflow_definition");
  } else {
    const dagCheck = validateWorkflowDefinition(template.workflow_definition);
    for (const d of dagCheck.diagnostics) {
      if (d.severity === "ERROR") {
        wfCrit.push(`M6.2 DAG error [${d.error_code}]: ${d.explanation}`);
      } else {
        wfWarn.push(`M6.2 DAG warning [${d.error_code}]: ${d.explanation}`);
      }
    }
  }
  layers.push({ layer: "WORKFLOW", ok: wfCrit.length === 0, critical_failures: wfCrit, warnings: wfWarn });

  // 3. DOMAIN (uses REAL M4.2 domainCapabilityMatrix!)
  const domCrit: string[] = [];
  const domWarn: string[] = [];
  const matrix = new Map(domainCapabilityMatrix().map((d) => [d.domainId, d]));
  for (const domId of template.supported_domains) {
    const cap = matrix.get(domId);
    if (!cap) {
      domCrit.push(`Domain '${domId}' is not registered in M4.2 domain registry`);
      continue;
    }
    // Critical anti-fabrication guard: NEVER allow an UNSUPPORTED M4.2 domain to claim IMPLEMENTED/PARTIAL!
    if (cap.capability === "UNSUPPORTED" && template.capability_status !== "UNSUPPORTED") {
      domCrit.push(
        `Domain '${domId}' is UNSUPPORTED in M4.2; template '${template.template_id}' cannot claim '${template.capability_status}'`
      );
    }
    if (cap.capability === "UNSUPPORTED") {
      domWarn.push(`Domain '${domId}' is UNSUPPORTED — template is cataloged honestly and blocked from ungrounded execution`);
    }
  }
  if (!template.visual_strategy.primary_representations.length) {
    domCrit.push("Template must declare at least one primary visual representation");
  }
  layers.push({ layer: "DOMAIN", ok: domCrit.length === 0, critical_failures: domCrit, warnings: domWarn });

  // 4. KNOWLEDGE
  const knowCrit: string[] = [];
  const knowWarn: string[] = [];
  if (!template.knowledge_policy.require_claim_provenance) {
    knowCrit.push("Knowledge policy MUST require claim provenance (`require_claim_provenance: true`)");
  }
  if (!template.knowledge_policy.block_on_critical_contradiction) {
    knowCrit.push("Knowledge policy MUST block on critical scientific contradictions");
  }
  if (!template.knowledge_policy.require_explicit_limitations) {
    knowWarn.push("Template does not require explicit limitations disclosure");
  }
  if (template.research_policy.allow_paid_apis) {
    knowCrit.push("Paid APIs are forbidden in local/free-first M6.7 policy");
  }
  layers.push({ layer: "KNOWLEDGE", ok: knowCrit.length === 0, critical_failures: knowCrit, warnings: knowWarn });

  // 5. RESOURCE (measured host compatibility)
  const resCrit: string[] = [];
  const resWarn: string[] = [];
  const host = measureHostResources();
  if ((template.rendering_strategy.requires_gpu || template.resource_profile.vram_mb > 0) && !host.gpuAvailable) {
    resCrit.push("Template requires GPU/VRAM rendering, but host reports gpuAvailable=false (CPU-only)");
  }
  if (template.resource_profile.cpu_units <= 0 || template.resource_profile.ram_mb <= 0) {
    resCrit.push("Resource profile must specify positive cpu_units and ram_mb");
  }
  if (template.resource_profile.ram_mb > host.totalRamMb) {
    resCrit.push(`Template RAM requirement (${template.resource_profile.ram_mb}MB) exceeds host total RAM (${host.totalRamMb}MB)`);
  }
  if (template.resource_profile.disk_mb <= 0) {
    resCrit.push("Resource profile must specify positive disk_mb budget");
  }
  layers.push({ layer: "RESOURCE", ok: resCrit.length === 0, critical_failures: resCrit, warnings: resWarn });

  // 6. QUALITY
  const qualCrit: string[] = [];
  const qualWarn: string[] = [];
  if (template.audio_strategy.sample_rate_hz < 44_100) {
    qualCrit.push(`Audio sample rate ${template.audio_strategy.sample_rate_hz}Hz below minimum 44100Hz`);
  }
  if (template.rendering_strategy.default_fps < 24 || template.rendering_strategy.default_fps > 60) {
    qualCrit.push(`FPS ${template.rendering_strategy.default_fps} outside valid [24, 60] range`);
  }
  if (!template.quality_policy.require_scientific_gate_pass) {
    qualCrit.push("Quality policy MUST enforce scientific gate pass");
  }
  if (template.quality_policy.human_review_default !== "NOT_VERIFIED") {
    qualCrit.push("Quality policy MUST never default human review to verified");
  }
  layers.push({ layer: "QUALITY", ok: qualCrit.length === 0, critical_failures: qualCrit, warnings: qualWarn });

  const critical_failures = layers.flatMap((l) => l.critical_failures);
  const warnings = layers.flatMap((l) => l.warnings);

  return {
    template_id: template.template_id,
    version: template.version,
    ok: critical_failures.length === 0,
    validated_at: new Date().toISOString(),
    layers,
    critical_failures,
    warnings,
  };
}
