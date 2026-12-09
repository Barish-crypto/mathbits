"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

type CaseSummary = {
  reasoning_case_id: string;
  domain: string;
  claim_type: string;
  verdict: string;
  m64_artifact_id: string | null;
  created_at: string;
};

type ReasoningCase = {
  reasoning_case_id: string;
  domain: string;
  claim_type: string;
  original_claim: string;
  normalized_claim: string;
  premises: string[];
  assumptions: Array<{
    assumption_id: string;
    assumption_type: string;
    description: string;
    explicitly_stated_in_claim: boolean;
    consequences_if_omitted: string;
    sensitivity: string;
  }>;
  missing_assumptions: string[];
  equations: string[];
  units: Record<string, string>;
  conditions: string[];
  evidence_references: Array<{ evidence_id: string; source_id?: string; summary: string; scope: string }>;
  validation_methods: string[];
  reasoning_steps: Array<{
    step_number: number;
    input_expression: string;
    transformation: string;
    rule_or_method: string;
    conditions: string[];
    output_expression: string;
    verification_method: string;
    result: string;
    note?: string;
  }>;
  counterexamples: Array<{
    counterexample_id: string;
    classification: string;
    input_conditions: Record<string, unknown>;
    execution_method: string;
    expected_behavior: string;
    actual_behavior: string;
    reproducibility_note: string;
  }>;
  independent_validation: {
    independent_methods_count: number;
    methods_agree: boolean;
    same_model_warning: string | null;
    methods: Array<{
      method_id: string;
      method_name: string;
      category: string;
      result: string;
      summary: string;
    }>;
  };
  simulation_validation: {
    model_id: string;
    validation_status: string;
    stability_assessment: string;
    visual_plausibility_disclaimer: string;
  } | null;
  uncertainty: {
    level: string;
    reasons: string[];
    epistemic_boundary: string;
  };
  verdict: string;
  verdict_rationale: string;
  limitations: string[];
  recommended_correction: string | null;
  downstream_impact: {
    claim_role: string;
    action: string;
    can_proceed_to_video: boolean;
    required_on_screen_qualifiers: string[];
    recommended_correction: string | null;
  };
  m62_workflow: { workflow_id: string; dag_valid: boolean; node_count: number };
  persistence: {
    m64_artifact_id: string | null;
    m65_claim_id: string | null;
    m68_trace_id: string | null;
  };
};

const PRESETS: Array<{ label: string; payload: Record<string, unknown> }> = [
  {
    label: "A. Math — Fourier Series (Square Wave)",
    payload: {
      claim: "A periodic square wave decomposes into odd sine harmonics converging in L2 with ~9% Gibbs overshoot at jump discontinuities.",
      domain: "mathematics",
      claim_type: "MATHEMATICAL",
      assumptions: ["Dirichlet conditions", "L2 convergence", "Gibbs overshoot near jump discontinuities"],
      structured_input: { math_mode: "FOURIER", fourier_signal: "square", fourier_harmonics: 9 },
    },
  },
  {
    label: "B. Math — Chain Rule d/dx[sin(3*x^2 + 1)]",
    payload: {
      claim: "The derivative of sin(3*x^2 + 1) with respect to x is 6*x*cos(3*x^2 + 1).",
      domain: "mathematics",
      claim_type: "MATHEMATICAL",
      structured_input: {
        math_mode: "DERIVATIVE",
        expression: "sin(3*x^2 + 1)",
        expected_expression: "6*x*cos(3*x^2 + 1)",
        variable: "x",
      },
    },
  },
  {
    label: "C. Physics — Projectile Motion (v0=20, 45 deg)",
    payload: {
      claim: "In uniform gravity with zero air resistance and level ground, a projectile launched at 20 m/s and 45 deg obeys x=v0 cos(theta)t and mechanical energy conservation.",
      domain: "physics",
      claim_type: "PHYSICAL",
      assumptions: ["Vacuum (no air drag)", "Uniform downward gravitational acceleration g=9.81 m/s^2", "Flat level launch/landing elevation"],
      structured_input: { physics_mode: "PROJECTILE", projectile_params: { v0: 20, angleDeg: 45, g: 9.81 } },
    },
  },
  {
    label: "D. Physics — Faraday's Law of Induction",
    payload: {
      claim: "Induced EMF equals -N dPhi_B/dt with Lenz's negative sign opposing flux change.",
      domain: "physics",
      claim_type: "PHYSICAL",
      assumptions: ["Quasi-static electromagnetic regime", "Rigid closed conducting loop", "Lenz negative sign convention"],
      structured_input: { physics_mode: "FARADAY", faraday_params: { turnsN: 10, phiMax: 0.5, omega: 3.1415926535, signConvention: "NEGATIVE_LENZ" } },
    },
  },
  {
    label: "E. Chemistry — Water Molecule (H2O VSEPR)",
    payload: {
      claim: "Water (H2O) has 8 valence electrons and a bent VSEPR molecular geometry with ~104.5 degree H-O-H bond angle in the gas phase.",
      domain: "chemistry",
      claim_type: "CHEMICAL",
      assumptions: ["Isolated gas-phase VSEPR approximation"],
      structured_input: {
        chemistry_mode: "MOLECULAR_GEOMETRY",
        molecule_formula: "H2O",
        claimed_valence_electrons: 8,
        claimed_geometry: "bent",
        claimed_bond_angle_deg: 104.5,
        claimed_model_level: "VSEPR",
      },
    },
  },
  {
    label: "F. Chemistry — Reaction Balance (2 H2 + O2 -> 2 H2O)",
    payload: {
      claim: "2 H2 + O2 -> 2 H2O conserves all hydrogen and oxygen atoms and net electric charge.",
      domain: "chemistry",
      claim_type: "CHEMICAL",
      structured_input: { chemistry_mode: "REACTION_BALANCE", reaction: "2 H2 + O2 -> 2 H2O" },
    },
  },
  {
    label: "G. Biology — Oxygenic Photosynthesis",
    payload: {
      claim: "Oxygenic photosynthesis uses light-dependent thylakoid reactions (splitting H2O to release O2, ATP, NADPH) and the stromal Calvin cycle to fix CO2 into carbohydrate.",
      domain: "biology",
      claim_type: "BIOLOGICAL",
      structured_input: {
        biology_mode: "PHOTOSYNTHESIS",
        claimed_reaction: "6 CO2 + 6 H2O -> C6H12O6 + 6 O2",
        species_or_context: "Oxygenic C3 plant chloroplasts",
        has_experimental_control: true,
      },
    },
  },
  {
    label: "H. CS — Merge Sort Invariants & O(n log n)",
    payload: {
      claim: "Merge sort preserves array permutation and sorted order across edge and random inputs with Theta(n log n) comparison complexity.",
      domain: "computer_science",
      claim_type: "COMPUTATIONAL",
      structured_input: { cs_mode: "MERGE_SORT", claimed_complexity: "O(n log n)" },
    },
  },
];

function verdictStyle(v: string): string {
  if (v === "VALIDATED") return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  if (v === "CONDITIONALLY_VALID" || v === "PARTIALLY_VALID") return "bg-amber-500/20 text-amber-300 border-amber-500/40";
  if (v === "INVALID" || v === "CONTRADICTED") return "bg-rose-500/20 text-rose-300 border-rose-500/40";
  return "bg-slate-500/20 text-slate-300 border-slate-500/40";
}

export default function ScientificReasoningPage() {
  const [presetIdx, setPresetIdx] = useState(0);
  const [claim, setClaim] = useState(String(PRESETS[0]!.payload.claim));
  const [domain, setDomain] = useState(String(PRESETS[0]!.payload.domain));
  const [claimType, setClaimType] = useState(String(PRESETS[0]!.payload.claim_type));
  const [structuredJson, setStructuredJson] = useState(JSON.stringify(PRESETS[0]!.payload.structured_input, null, 2));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCase, setActiveCase] = useState<ReasoningCase | null>(null);
  const [history, setHistory] = useState<CaseSummary[]>([]);

  async function refreshHistory() {
    try {
      const res = await fetch("/api/v1/reasoning/cases?limit=20", { cache: "no-store" });
      const parsed = await parseFetchJson<{ data?: { cases?: CaseSummary[] } }>(res);
      if (parsed.ok && parsed.data?.data?.cases) {
        setHistory(parsed.data.data.cases);
      }
    } catch {
      /* ignore when unauthenticated */
    }
  }

  useEffect(() => {
    void refreshHistory();
  }, []);

  function applyPreset(idx: number) {
    const p = PRESETS[idx];
    if (!p) return;
    setPresetIdx(idx);
    setClaim(String(p.payload.claim));
    setDomain(String(p.payload.domain));
    setClaimType(String(p.payload.claim_type));
    setStructuredJson(JSON.stringify(p.payload.structured_input ?? {}, null, 2));
  }

  async function runValidation() {
    setRunning(true);
    setError(null);
    try {
      let parsedStructured: Record<string, unknown> = {};
      if (structuredJson.trim()) {
        parsedStructured = JSON.parse(structuredJson) as Record<string, unknown>;
      }
      const res = await fetch("/api/v1/reasoning/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claim,
          domain,
          claim_type: claimType,
          structured_input: parsedStructured,
          persist: true,
        }),
      });
      const out = await parseFetchJson<{ data?: { reasoning_case?: ReasoningCase }; error?: { message?: string } }>(res);
      if (!out.ok || !out.data?.data?.reasoning_case) {
        setError(out.data?.error?.message || `Validation request failed (HTTP ${res.status})`);
      } else {
        setActiveCase(out.data.data.reasoning_case);
        void refreshHistory();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  async function loadSavedCase(caseId: string) {
    setError(null);
    const res = await fetch(`/api/v1/reasoning/cases/${encodeURIComponent(caseId)}`, { cache: "no-store" });
    const out = await parseFetchJson<{ data?: { reasoning_case?: ReasoningCase }; error?: { message?: string } }>(res);
    if (out.ok && out.data?.data?.reasoning_case) {
      setActiveCase(out.data.data.reasoning_case);
    } else {
      setError(out.data?.error?.message || `Failed to load case ${caseId}`);
    }
  }

  return (
    <main data-testid="m73-reasoning-dashboard" className="mx-auto max-w-6xl space-y-6 p-6 text-slate-100">
      <header className="space-y-1 border-b border-slate-800 pb-4">
        <h1 className="text-2xl font-bold tracking-tight">M7.3 Universal Scientific Reasoning Engine</h1>
        <p className="text-sm text-slate-400">
          Deterministic domain-routed validation across Mathematics, Physics, Chemistry, Biology, Statistics, Computer
          Science, and M4.2 Simulations. Exposes concise auditable formal steps, equations, counterexamples, and
          evidence — never raw internal chain-of-thought.
        </p>
      </header>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p, i) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(i)}
              className={`rounded-md border px-2.5 py-1 text-xs transition ${
                presetIdx === i
                  ? "border-sky-400 bg-sky-500/20 text-sky-200"
                  : "border-slate-700 bg-slate-800/80 text-slate-300 hover:border-slate-500"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1">Scientific Claim</label>
            <textarea
              value={claim}
              onChange={(e) => setClaim(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-slate-100"
            />
          </div>
          <div className="space-y-2">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Domain</label>
              <input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Claim Type</label>
              <input
                value={claimType}
                onChange={(e) => setClaimType(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">Structured Deterministic Input (JSON)</label>
          <textarea
            value={structuredJson}
            onChange={(e) => setStructuredJson(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 font-mono text-xs text-slate-200"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={running}
            onClick={() => void runValidation()}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            {running ? "Validating..." : "Run Scientific Reasoning Validation"}
          </button>
          {error && <span className="text-xs text-rose-400">{error}</span>}
        </div>
      </section>

      {activeCase && (
        <section className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs uppercase tracking-wider text-slate-400">
                  {activeCase.reasoning_case_id} · {activeCase.domain} · {activeCase.claim_type}
                </span>
                <h2 className="text-lg font-semibold">{activeCase.original_claim}</h2>
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full border px-3 py-1 text-xs font-bold ${verdictStyle(activeCase.verdict)}`}>
                  {activeCase.verdict}
                </span>
                <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                  Uncertainty: {activeCase.uncertainty.level}
                </span>
              </div>
            </div>
            <p className="text-sm text-slate-300">{activeCase.verdict_rationale}</p>

            <div className="grid gap-3 md:grid-cols-3 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-sky-300 mb-1">Downstream M4 Video Impact</div>
                <div>Action: <span className="font-mono">{activeCase.downstream_impact.action}</span></div>
                <div>Can Proceed: {activeCase.downstream_impact.can_proceed_to_video ? "YES (with qualifiers)" : "BLOCKED"}</div>
                {activeCase.downstream_impact.required_on_screen_qualifiers.length > 0 && (
                  <ul className="mt-1 list-disc pl-4 text-amber-300">
                    {activeCase.downstream_impact.required_on_screen_qualifiers.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-emerald-300 mb-1">Independent Validation Methods</div>
                <div>Independent methods: {activeCase.independent_validation.independent_methods_count}</div>
                <div>Methods agree: {String(activeCase.independent_validation.methods_agree)}</div>
                {activeCase.independent_validation.same_model_warning && (
                  <p className="mt-1 text-amber-300">{activeCase.independent_validation.same_model_warning}</p>
                )}
                <ul className="mt-1 space-y-1">
                  {activeCase.independent_validation.methods.map((m) => (
                    <li key={m.method_id} className="text-slate-300">
                      [{m.result}] {m.method_name} ({m.category})
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-violet-300 mb-1">M6.2 / M6.4 / M6.5 Provenance</div>
                <div>M6.2 Workflow: <span className="font-mono">{activeCase.m62_workflow.workflow_id}</span> (valid={String(activeCase.m62_workflow.dag_valid)})</div>
                <div>M6.4 Artifact: <span className="font-mono">{activeCase.persistence.m64_artifact_id ?? "not persisted"}</span></div>
                <div>M6.5 Claim: <span className="font-mono">{activeCase.persistence.m65_claim_id ?? "n/a"}</span></div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-sky-300">Auditable Formal Reasoning Steps</h3>
              {activeCase.reasoning_steps.length === 0 ? (
                <p className="text-xs text-slate-400">No formal derivation steps recorded.</p>
              ) : (
                <ol className="space-y-2 text-xs">
                  {activeCase.reasoning_steps.map((st) => (
                    <li key={st.step_number} className="rounded border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Step {st.step_number}: {st.rule_or_method}</span>
                        <span className="font-mono text-slate-300">{st.result} ({st.verification_method})</span>
                      </div>
                      <div className="mt-1 font-mono text-slate-400">{st.input_expression} -&gt; {st.output_expression}</div>
                      {st.note && <div className="mt-1 text-slate-300">{st.note}</div>}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
                <h3 className="text-sm font-semibold text-amber-300">Assumptions &amp; Missing Assumptions</h3>
                {activeCase.missing_assumptions.length > 0 && (
                  <div className="rounded border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-200">
                    <div className="font-semibold">Missing Assumptions Detected:</div>
                    <ul className="list-disc pl-4">
                      {activeCase.missing_assumptions.map((m) => <li key={m}>{m}</li>)}
                    </ul>
                  </div>
                )}
                <ul className="space-y-1 text-xs text-slate-300">
                  {activeCase.assumptions.map((a) => (
                    <li key={a.assumption_id}>
                      <span className="font-mono text-slate-400">[{a.assumption_type}]</span> {a.description}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
                <h3 className="text-sm font-semibold text-rose-300">Counterexamples &amp; Limitations</h3>
                {activeCase.counterexamples.length > 0 ? (
                  <ul className="space-y-2 text-xs">
                    {activeCase.counterexamples.map((cx) => (
                      <li key={cx.counterexample_id} className="rounded border border-rose-500/30 bg-rose-500/10 p-2">
                        <div className="font-semibold text-rose-200">{cx.classification} ({cx.execution_method})</div>
                        <div>Expected: {cx.expected_behavior}</div>
                        <div>Actual: {cx.actual_behavior}</div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400">No falsifying counterexamples found within bounded checks.</p>
                )}
                {activeCase.limitations.length > 0 && (
                  <ul className="list-disc pl-4 text-xs text-slate-400">
                    {activeCase.limitations.map((l) => <li key={l}>{l}</li>)}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
        <h3 className="text-sm font-semibold text-slate-200">Validation History</h3>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400">No persisted reasoning cases yet.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {history.map((h) => (
              <button
                key={h.reasoning_case_id}
                type="button"
                onClick={() => void loadSavedCase(h.reasoning_case_id)}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-left text-xs hover:border-sky-500/60"
              >
                <div>
                  <div className="font-mono text-slate-200">{h.reasoning_case_id}</div>
                  <div className="text-slate-400">{h.domain} · {h.claim_type}</div>
                </div>
                <span className={`rounded border px-2 py-0.5 font-semibold ${verdictStyle(h.verdict)}`}>{h.verdict}</span>
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
