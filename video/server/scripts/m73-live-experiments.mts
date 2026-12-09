/**
 * M7.3 Phase Q — 8 Live Scientific Reasoning Experiments + 8 Deliberately Incorrect Claims
 *
 * Runs against the live local Universal Education AI backend (http://127.0.0.1:3000)
 * over authenticated /api/v1/reasoning/validate, verifying:
 * - Real M6.2 workflow DAG validation
 * - Real M6.4 SHA256 artifact persistence
 * - Real M6.5 source->evidence->claim provenance
 * - Reproducible counterexamples & downstream M4 blocking on incorrect claims
 */

import fs from "node:fs";
import path from "node:path";

const BASE = process.env.API_BASE_URL || "http://127.0.0.1:3000";
const OUT_PATH = path.resolve(process.cwd(), "data/m73_live_experiments_evidence.json");

async function mintToken(): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "m73-live@local", role: "owner" }),
  });
  const j = (await res.json()) as { token?: string; accessToken?: string; data?: { token?: string } };
  const tok = j.token || j.accessToken || j.data?.token;
  if (!tok) throw new Error(`Failed to mint JWT from ${BASE}/api/auth/token: ${JSON.stringify(j)}`);
  return tok;
}

type ExperimentSpec = {
  experiment_id: string;
  label: string;
  polarity: "VALID_OR_CONDITIONAL" | "DELIBERATELY_INCORRECT";
  expected_verdicts: string[];
  payload: Record<string, unknown>;
};

const EXPERIMENTS: ExperimentSpec[] = [
  // A. MATHEMATICS — Fourier Series
  {
    experiment_id: "EXP-A1",
    label: "A. Mathematics — Fourier Series (Valid Qualified)",
    polarity: "VALID_OR_CONDITIONAL",
    expected_verdicts: ["CONDITIONALLY_VALID", "VALIDATED"],
    payload: {
      claim: "A periodic square wave decomposes into odd sine harmonics whose partial sums converge in L2 under Dirichlet conditions with ~9% Gibbs overshoot near jump discontinuities.",
      domain: "mathematics",
      claim_type: "MATHEMATICAL",
      assumptions: ["Dirichlet conditions", "Piecewise smooth periodic signal", "Gibbs overshoot near jump discontinuities"],
      structured_input: { math_mode: "FOURIER", fourier_signal: "square", fourier_harmonics: 9 },
      persist: true,
    },
  },
  {
    experiment_id: "EXP-A2",
    label: "A-NEG. Mathematics — Fourier Series (Incorrect Universal Pointwise Claim)",
    polarity: "DELIBERATELY_INCORRECT",
    expected_verdicts: ["INVALID"],
    payload: {
      claim: "Every function's Fourier series converges uniformly at all points without overshoot or Gibbs phenomenon.",
      domain: "mathematics",
      claim_type: "MATHEMATICAL",
      structured_input: { math_mode: "FOURIER", fourier_signal: "square", fourier_harmonics: 9 },
      persist: true,
    },
  },

  // B. MATHEMATICS — Derivative of Composite Function (Chain Rule)
  {
    experiment_id: "EXP-B1",
    label: "B. Mathematics — Composite Derivative Chain Rule (Valid)",
    polarity: "VALID_OR_CONDITIONAL",
    expected_verdicts: ["VALIDATED"],
    payload: {
      claim: "By the chain rule, d/dx[sin(3*x^2 + 1)] = 6*x*cos(3*x^2 + 1) for all real x.",
      domain: "mathematics",
      claim_type: "MATHEMATICAL",
      structured_input: {
        math_mode: "DERIVATIVE",
        expression: "sin(3*x^2 + 1)",
        expected_expression: "6*x*cos(3*x^2 + 1)",
        variable: "x",
      },
      persist: true,
    },
  },
  {
    experiment_id: "EXP-B2",
    label: "B-NEG. Mathematics — Composite Derivative (Incorrect Dropped Chain Factor)",
    polarity: "DELIBERATELY_INCORRECT",
    expected_verdicts: ["INVALID"],
    payload: {
      claim: "The derivative of sin(3*x^2 + 1) is cos(3*x^2 + 1).",
      domain: "mathematics",
      claim_type: "MATHEMATICAL",
      structured_input: {
        math_mode: "DERIVATIVE",
        expression: "sin(3*x^2 + 1)",
        expected_expression: "cos(3*x^2 + 1)",
        variable: "x",
      },
      persist: true,
    },
  },

  // C. PHYSICS — Projectile Motion
  {
    experiment_id: "EXP-C1",
    label: "C. Physics — Projectile Motion (Valid Idealized Vacuum Model)",
    polarity: "VALID_OR_CONDITIONAL",
    expected_verdicts: ["CONDITIONALLY_VALID", "VALIDATED"],
    payload: {
      claim: "In uniform gravity (g=9.81 m/s^2) with zero air drag and flat launch/landing height, a projectile at 20 m/s and 45 deg conserves mechanical energy and travels ~40.77 m.",
      domain: "physics",
      claim_type: "PHYSICAL",
      assumptions: ["Zero air drag (vacuum)", "Uniform gravity g=9.81 m/s^2", "Flat level ground"],
      structured_input: { physics_mode: "PROJECTILE", projectile_params: { v0: 20, angleDeg: 45, g: 9.81, claimedRange: 40.7747 } },
      persist: true,
    },
  },
  {
    experiment_id: "EXP-C2",
    label: "C-NEG. Physics — Projectile Motion (Incorrect Range 99 m)",
    polarity: "DELIBERATELY_INCORRECT",
    expected_verdicts: ["INVALID"],
    payload: {
      claim: "A projectile launched at 20 m/s and 45 deg in uniform gravity g=9.81 m/s^2 has a flat-ground range of 99 m.",
      domain: "physics",
      claim_type: "PHYSICAL",
      structured_input: { physics_mode: "PROJECTILE", projectile_params: { v0: 20, angleDeg: 45, g: 9.81, claimedRange: 99 } },
      persist: true,
    },
  },

  // D. PHYSICS — Electromagnetic Induction (Faraday's Law)
  {
    experiment_id: "EXP-D1",
    label: "D. Physics — Faraday's Law of Induction (Valid with Lenz Sign)",
    polarity: "VALID_OR_CONDITIONAL",
    expected_verdicts: ["CONDITIONALLY_VALID", "VALIDATED"],
    payload: {
      claim: "In the quasi-static regime for a closed N-turn coil, induced EMF is epsilon = -N dPhi_B/dt, dimensionally V = Wb/s, with Lenz's negative sign opposing flux change.",
      domain: "physics",
      claim_type: "PHYSICAL",
      assumptions: ["Quasi-static regime", "Rigid closed conducting loop", "Lenz negative sign convention"],
      structured_input: { physics_mode: "FARADAY", faraday_params: { turnsN: 10, phiMax: 0.5, omega: Math.PI, signConvention: "NEGATIVE_LENZ" } },
      persist: true,
    },
  },
  {
    experiment_id: "EXP-D2",
    label: "D-NEG. Physics — Faraday's Law (Incorrect Positive Sign Violating Lenz/Energy Conservation)",
    polarity: "DELIBERATELY_INCORRECT",
    expected_verdicts: ["INVALID"],
    payload: {
      claim: "Faraday's law has a positive sign epsilon = +N dPhi_B/dt so induced current reinforces flux change.",
      domain: "physics",
      claim_type: "PHYSICAL",
      structured_input: { physics_mode: "FARADAY", faraday_params: { turnsN: 10, phiMax: 0.5, omega: Math.PI, signConvention: "POSITIVE_WRONG" } },
      persist: true,
    },
  },

  // E. CHEMISTRY — Water Molecule (H2O)
  {
    experiment_id: "EXP-E1",
    label: "E. Chemistry — Water Molecule H2O (Valid VSEPR & Limitations)",
    polarity: "VALID_OR_CONDITIONAL",
    expected_verdicts: ["CONDITIONALLY_VALID", "VALIDATED"],
    payload: {
      claim: "An isolated gas-phase H2O molecule has 8 valence electrons and a bent VSEPR geometry with an H-O-H bond angle of ~104.5 degrees (VSEPR approximation, not exact full QM).",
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
      persist: true,
    },
  },
  {
    experiment_id: "EXP-E2",
    label: "E-NEG. Chemistry — Water Molecule H2O (Incorrect 180 deg Linear + QM_EXACT Overclaim)",
    polarity: "DELIBERATELY_INCORRECT",
    expected_verdicts: ["INVALID"],
    payload: {
      claim: "Water (H2O) is linear with a 180 degree bond angle and VSEPR gives an exact quantum-mechanical electron wavefunction.",
      domain: "chemistry",
      claim_type: "CHEMICAL",
      structured_input: {
        chemistry_mode: "MOLECULAR_GEOMETRY",
        molecule_formula: "H2O",
        claimed_valence_electrons: 8,
        claimed_geometry: "linear",
        claimed_bond_angle_deg: 180,
        claimed_model_level: "QM_EXACT",
      },
      persist: true,
    },
  },

  // F. CHEMISTRY — Chemical Reaction Balancing
  {
    experiment_id: "EXP-F1",
    label: "F. Chemistry — Chemical Reaction Balancing (Valid 2 H2 + O2 -> 2 H2O)",
    polarity: "VALID_OR_CONDITIONAL",
    expected_verdicts: ["VALIDATED"],
    payload: {
      claim: "The reaction 2 H2 + O2 -> 2 H2O conserves both hydrogen/oxygen atoms and net electric charge.",
      domain: "chemistry",
      claim_type: "CHEMICAL",
      structured_input: { chemistry_mode: "REACTION_BALANCE", reaction: "2 H2 + O2 -> 2 H2O" },
      persist: true,
    },
  },
  {
    experiment_id: "EXP-F2",
    label: "F-NEG. Chemistry — Chemical Reaction Balancing (Incorrect Unbalanced H2 + O2 -> H2O)",
    polarity: "DELIBERATELY_INCORRECT",
    expected_verdicts: ["INVALID"],
    payload: {
      claim: "The reaction H2 + O2 -> H2O is stoichiometrically balanced.",
      domain: "chemistry",
      claim_type: "CHEMICAL",
      structured_input: { chemistry_mode: "REACTION_BALANCE", reaction: "H2 + O2 -> H2O" },
      persist: true,
    },
  },

  // G. BIOLOGY — Photosynthesis
  {
    experiment_id: "EXP-G1",
    label: "G. Biology — Photosynthesis (Valid Mechanistic & Species-Scoped)",
    polarity: "VALID_OR_CONDITIONAL",
    expected_verdicts: ["CONDITIONALLY_VALID", "VALIDATED"],
    payload: {
      claim: "In oxygenic C3 plant chloroplasts, light-dependent thylakoid reactions split H2O to release O2, ATP, and NADPH, powering the stromal Calvin cycle to fix CO2 into carbohydrate.",
      domain: "biology",
      claim_type: "BIOLOGICAL",
      structured_input: {
        biology_mode: "PHOTOSYNTHESIS",
        claimed_reaction: "6 CO2 + 6 H2O -> C6H12O6 + 6 O2",
        species_or_context: "Oxygenic C3 plant chloroplasts",
        has_experimental_control: true,
      },
      persist: true,
    },
  },
  {
    experiment_id: "EXP-G2",
    label: "G-NEG. Biology — Photosynthesis (Incorrect O2-from-CO2 + Dark-Only Calvin)",
    polarity: "DELIBERATELY_INCORRECT",
    expected_verdicts: ["INVALID"],
    payload: {
      claim: "In photosynthesis, O2 comes directly from splitting CO2 and the Calvin cycle only occurs in the dark.",
      domain: "biology",
      claim_type: "BIOLOGICAL",
      structured_input: { biology_mode: "PHOTOSYNTHESIS" },
      persist: true,
    },
  },

  // H. COMPUTER SCIENCE — Merge Sort
  {
    experiment_id: "EXP-H1",
    label: "H. Computer Science — Merge Sort (Valid Invariants & Theta(n log n))",
    polarity: "VALID_OR_CONDITIONAL",
    expected_verdicts: ["VALIDATED"],
    payload: {
      claim: "Merge sort preserves array permutation and sorted postcondition across edge and random inputs with O(n log n) comparison complexity.",
      domain: "computer_science",
      claim_type: "COMPUTATIONAL",
      structured_input: { cs_mode: "MERGE_SORT", claimed_complexity: "O(n log n)" },
      persist: true,
    },
  },
  {
    experiment_id: "EXP-H2",
    label: "H-NEG. Computer Science — Merge Sort (Incorrect O(n) Claim + Buggy Merge)",
    polarity: "DELIBERATELY_INCORRECT",
    expected_verdicts: ["INVALID"],
    payload: {
      claim: "Merge sort runs in O(n) worst-case comparison time.",
      domain: "computer_science",
      claim_type: "COMPUTATIONAL",
      structured_input: { cs_mode: "MERGE_SORT", claimed_complexity: "O(n)", inject_buggy_merge: true },
      persist: true,
    },
  },
];

async function main() {
  const token = await mintToken();
  const results: Array<Record<string, unknown>> = [];
  let passed = 0;

  for (const exp of EXPERIMENTS) {
    const res = await fetch(`${BASE}/api/v1/reasoning/validate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "Idempotency-Key": `m73-live-${exp.experiment_id}-${Date.now()}`,
      },
      body: JSON.stringify(exp.payload),
    });
    const json = (await res.json()) as { success?: boolean; data?: { reasoning_case?: any }; error?: any };
    if (!res.ok || !json.success || !json.data?.reasoning_case) {
      throw new Error(`Experiment ${exp.experiment_id} HTTP ${res.status}: ${JSON.stringify(json)}`);
    }
    const rc = json.data.reasoning_case;
    const verdictMatched = exp.expected_verdicts.includes(rc.verdict);
    if (verdictMatched) passed++;

    results.push({
      experiment_id: exp.experiment_id,
      label: exp.label,
      polarity: exp.polarity,
      http_status: res.status,
      verdict_matched: verdictMatched,
      reasoning_case_id: rc.reasoning_case_id,
      domain: rc.domain,
      claim_type: rc.claim_type,
      claim: rc.original_claim,
      verdict: rc.verdict,
      verdict_rationale: rc.verdict_rationale,
      validation_methods: rc.validation_methods,
      independent_methods_count: rc.independent_validation?.independent_methods_count ?? 0,
      assumptions_count: rc.assumptions?.length ?? 0,
      missing_assumptions: rc.missing_assumptions ?? [],
      steps_count: rc.reasoning_steps?.length ?? 0,
      counterexamples: rc.counterexamples ?? [],
      limitations: rc.limitations ?? [],
      downstream_impact: rc.downstream_impact,
      m62_workflow: rc.m62_workflow,
      persistence: rc.persistence,
    });
    console.log(
      `[${verdictMatched ? "PASS" : "FAIL"}] ${exp.experiment_id} (${exp.polarity}) -> verdict=${rc.verdict}, cx=${rc.counterexamples?.length ?? 0}, m4=${rc.downstream_impact?.action}, m64=${rc.persistence?.m64_artifact_id}, m65=${rc.persistence?.m65_claim_id}`
    );
  }

  const evidence = {
    executed_at: new Date().toISOString(),
    backend_url: BASE,
    total_experiments: EXPERIMENTS.length,
    valid_or_conditional_experiments: EXPERIMENTS.filter((e) => e.polarity === "VALID_OR_CONDITIONAL").length,
    incorrect_claim_rejection_experiments: EXPERIMENTS.filter((e) => e.polarity === "DELIBERATELY_INCORRECT").length,
    passed,
    failed: EXPERIMENTS.length - passed,
    results,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(evidence, null, 2), "utf8");
  console.log(`\nSaved M7.3 live evidence to ${OUT_PATH} (${passed}/${EXPERIMENTS.length} passed)`);
  if (passed !== EXPERIMENTS.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
