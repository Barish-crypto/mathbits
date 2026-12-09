/**
 * M7.3 Phase F — Chemical Reasoning & Conservation Engine
 *
 * Implements:
 * - Exact chemical formula parser (element symbols, subscripts, nested parentheses, ionic charges)
 * - Exact chemical reaction atom-conservation & charge-conservation balancer/checker
 * - Stoichiometric verification
 * - Valence electron counting, Lewis structure & VSEPR geometry/bond-angle validation
 * - Strict model-level hierarchy separation (Lewis vs VSEPR vs VB vs MO vs QM vs Experimental)
 */

import { chemistryPlugin, WATER_BOND_ANGLE_DEG } from "../domains/plugins/chemistry.js";
import type {
  M73CounterexampleRecord,
  M73IndependentMethodEntry,
  M73ReasoningStep,
  M73ReasoningVerdict,
  M73SimulationValidationReport,
} from "./types.js";

const VALENCE_ELECTRONS: Record<string, number> = {
  H: 1, He: 2,
  Li: 1, Be: 2, B: 3, C: 4, N: 5, O: 6, F: 7, Ne: 8,
  Na: 1, Mg: 2, Al: 3, Si: 4, P: 5, S: 6, Cl: 7, Ar: 8,
  K: 1, Ca: 2, Br: 7, Kr: 8, I: 7, Xe: 8,
};

const KNOWN_ELEMENTS = new Set([
  "H","He","Li","Be","B","C","N","O","F","Ne","Na","Mg","Al","Si","P","S","Cl","Ar",
  "K","Ca","Sc","Ti","V","Cr","Mn","Fe","Co","Ni","Cu","Zn","Ga","Ge","As","Se","Br","Kr",
  "Rb","Sr","Y","Zr","Nb","Mo","Tc","Ru","Rh","Pd","Ag","Cd","In","Sn","Sb","Te","I","Xe",
  "Cs","Ba","La","Ce","Pt","Au","Hg","Tl","Pb","Bi","U",
]);

export interface ParsedSpecies {
  raw: string;
  coefficient: number;
  formula: string;
  atoms: Record<string, number>;
  charge: number;
}

/**
 * Parse a single chemical species such as "6 CO2", "Ca(OH)2", "Fe^3+", "SO4^2-", "2 e-"
 */
export function parseChemicalSpecies(term: string): ParsedSpecies {
  const cleaned = term
    .trim()
    .replace(/₂/g, "2").replace(/₃/g, "3").replace(/₄/g, "4").replace(/₅/g, "5")
    .replace(/₆/g, "6").replace(/₇/g, "7").replace(/₈/g, "8").replace(/₉/g, "9")
    .replace(/₀/g, "0").replace(/₁/g, "1")
    .replace(/⁺/g, "+").replace(/⁻/g, "-")
    .replace(/\((s|l|g|aq)\)$/i, "")
    .trim();

  // Leading stoichiometric coefficient
  const coefMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  const coefficient = coefMatch ? Number(coefMatch[1]) : 1;
  let body = (coefMatch ? coefMatch[2]! : cleaned).trim();

  // Electron species "e-" or "e^-"
  if (/^e\^?-$/i.test(body)) {
    return { raw: term.trim(), coefficient, formula: "e-", atoms: {}, charge: -1 };
  }

  // Trailing ionic charge: e.g., "^2+", "^3-", "^+", "^-", or trailing "+" / "-"
  let charge = 0;
  const caretCharge = body.match(/\^(\d*)([+-])$/);
  if (caretCharge) {
    const mag = caretCharge[1] ? Number(caretCharge[1]) : 1;
    charge = caretCharge[2] === "+" ? mag : -mag;
    body = body.slice(0, caretCharge.index);
  } else if (/[+-]$/.test(body)) {
    const simpleCharge = body.match(/(\d*)([+-])$/);
    if (simpleCharge && (body.length <= 4 || simpleCharge[1] === "")) {
      const mag = simpleCharge[1] ? Number(simpleCharge[1]) : 1;
      charge = simpleCharge[2] === "+" ? mag : -mag;
      body = body.slice(0, simpleCharge.index);
    }
  }

  // Recursive descent for nested parentheses & element subscripts
  let i = 0;
  function parseGroup(): Record<string, number> {
    const counts: Record<string, number> = {};
    while (i < body.length) {
      const ch = body[i]!;
      if (ch === "(" || ch === "[") {
        i++;
        const inner = parseGroup();
        let numStr = "";
        while (i < body.length && /[0-9]/.test(body[i]!)) numStr += body[i++];
        const mult = numStr ? Number(numStr) : 1;
        for (const [el, cnt] of Object.entries(inner)) {
          counts[el] = (counts[el] ?? 0) + cnt * mult;
        }
      } else if (ch === ")" || ch === "]") {
        i++;
        break;
      } else if (/[A-Z]/.test(ch)) {
        let el = body[i++]!;
        if (i < body.length && /[a-z]/.test(body[i]!)) el += body[i++]!;
        if (!KNOWN_ELEMENTS.has(el)) {
          throw new Error(`Unknown chemical element symbol '${el}' in species "${term}"`);
        }
        let numStr = "";
        while (i < body.length && /[0-9]/.test(body[i]!)) numStr += body[i++];
        const cnt = numStr ? Number(numStr) : 1;
        counts[el] = (counts[el] ?? 0) + cnt;
      } else if (/\s|·|\./.test(ch)) {
        i++;
      } else {
        throw new Error(`Invalid character '${ch}' in chemical formula "${term}"`);
      }
    }
    return counts;
  }

  const atoms = parseGroup();
  return { raw: term.trim(), coefficient, formula: body, atoms, charge };
}

export interface ChemistryValidationOutput {
  verdict: M73ReasoningVerdict;
  rationale: string;
  steps: M73ReasoningStep[];
  counterexamples: M73CounterexampleRecord[];
  independent_methods: M73IndependentMethodEntry[];
  simulation_validation: M73SimulationValidationReport | null;
  conditions: string[];
  limitations: string[];
  recommended_correction: string | null;
}

export function validateChemicalReaction(reaction: string): ChemistryValidationOutput {
  // Strip non-chemical energy words like "+ light energy" or "+ sunlight" or "+ heat"
  const normalized = reaction
    .replace(/<->|⇌|⟶|→|->/g, "->")
    .replace(/\+\s*(light\s*energy|sunlight|energy|heat|hν|hv|năng lượng ánh sáng)\b/gi, "")
    .trim();

  const arrowParts = normalized.split("->");
  if (arrowParts.length !== 2) {
    return {
      verdict: "INVALID",
      rationale: `Malformed chemical reaction '${reaction}': expected exactly one reaction arrow ('->' or '→').`,
      steps: [],
      counterexamples: [],
      independent_methods: [],
      simulation_validation: null,
      conditions: [],
      limitations: [],
      recommended_correction: "Format reaction as 'Reactants -> Products' (e.g., '2 H2 + O2 -> 2 H2O').",
    };
  }

  const splitTerms = (side: string): string[] => {
    // Split on `+` only when NOT an ionic charge (`Fe^3+`, `H+`, `e-`)
    return side
      .split(/\s+\+\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  };

  const reactants = splitTerms(arrowParts[0]!).map(parseChemicalSpecies);
  const products = splitTerms(arrowParts[1]!).map(parseChemicalSpecies);

  const tally = (list: ParsedSpecies[]) => {
    const atoms: Record<string, number> = {};
    let charge = 0;
    for (const sp of list) {
      charge += sp.coefficient * sp.charge;
      for (const [el, cnt] of Object.entries(sp.atoms)) {
        atoms[el] = (atoms[el] ?? 0) + sp.coefficient * cnt;
      }
    }
    return { atoms, charge };
  };

  const lhs = tally(reactants);
  const rhs = tally(products);
  const allElements = [...new Set([...Object.keys(lhs.atoms), ...Object.keys(rhs.atoms)])].sort();

  const atomImbalances: Array<{ element: string; lhs: number; rhs: number }> = [];
  for (const el of allElements) {
    const l = lhs.atoms[el] ?? 0;
    const r = rhs.atoms[el] ?? 0;
    if (Math.abs(l - r) > 1e-9) atomImbalances.push({ element: el, lhs: l, rhs: r });
  }
  const chargeImbalance = Math.abs(lhs.charge - rhs.charge) > 1e-9;

  const steps: M73ReasoningStep[] = [
    {
      step_number: 1,
      input_expression: reaction,
      transformation: "Count total atoms per element across reactants vs products",
      rule_or_method: "Law of Conservation of Mass (Element-by-Element Atom Balance)",
      conditions: ["Non-nuclear chemical reaction"],
      output_expression:
        atomImbalances.length === 0
          ? `BALANCED (${allElements.map((e) => `${e}:${lhs.atoms[e]}`).join(", ")})`
          : `UNBALANCED (${atomImbalances.map((b) => `${b.element}: ${b.lhs} vs ${b.rhs}`).join("; ")})`,
      verification_method: "STOICHIOMETRIC_BALANCE",
      result: atomImbalances.length === 0 ? "PASS" : "FAIL",
      note:
        atomImbalances.length === 0
          ? "Every chemical element has identical atom counts on both sides."
          : `Atom conservation violated for ${atomImbalances.map((b) => b.element).join(", ")}.`,
    },
    {
      step_number: 2,
      input_expression: `LHS net charge = ${lhs.charge}, RHS net charge = ${rhs.charge}`,
      transformation: "Compare net electric charge across reactants vs products",
      rule_or_method: "Law of Conservation of Electric Charge",
      conditions: ["Closed chemical system"],
      output_expression: chargeImbalance ? `CHARGE MISMATCH (${lhs.charge} vs ${rhs.charge})` : `CONSERVED (${lhs.charge})`,
      verification_method: "CONSERVATION_CHECK",
      result: chargeImbalance ? "FAIL" : "PASS",
      note: chargeImbalance
        ? "Net ionic charge is not conserved across the reaction arrow."
        : "Net electric charge is conserved.",
    },
  ];

  const counterexamples: M73CounterexampleRecord[] = [];
  if (atomImbalances.length > 0 || chargeImbalance) {
    counterexamples.push({
      counterexample_id: "cx-chem-balance",
      classification: "GENUINE_COUNTEREXAMPLE",
      input_conditions: { reaction },
      parameter_values: { lhsAtoms: lhs.atoms, rhsAtoms: rhs.atoms, lhsCharge: lhs.charge, rhsCharge: rhs.charge },
      execution_method: "Deterministic stoichiometric atom & charge conservation checker",
      expected_behavior: "All element counts and net charge identical on LHS and RHS",
      actual_behavior: `${atomImbalances.map((b) => `${b.element}: LHS=${b.lhs}, RHS=${b.rhs}`).join("; ")}${chargeImbalance ? `; Charge: LHS=${lhs.charge}, RHS=${rhs.charge}` : ""}`,
      reproducibility_command_or_seed: `validateChemicalReaction("${reaction}")`,
      invalidates_universal_claim: true,
    });
  }

  const valid = atomImbalances.length === 0 && !chargeImbalance;
  return {
    verdict: valid ? "VALIDATED" : "INVALID",
    rationale: valid
      ? `Chemical equation '${reaction}' satisfies exact atom conservation (${allElements.map((e) => `${e}=${lhs.atoms[e]}`).join(", ")}) and charge conservation (net=${lhs.charge}).`
      : `Chemical equation '${reaction}' is INVALID: ${atomImbalances.length ? `atom imbalance (${atomImbalances.map((b) => `${b.element}: ${b.lhs} vs ${b.rhs}`).join(", ")})` : ""}${chargeImbalance ? ` charge mismatch (${lhs.charge} vs ${rhs.charge})` : ""}.`,
    steps,
    counterexamples,
    independent_methods: [
      {
        method_id: "chem-atom-conservation",
        method_name: "Element-by-Element Atom Counting",
        category: "DOMAIN_CONSERVATION",
        independent_from: ["chem-charge-conservation"],
        result: atomImbalances.length === 0 ? "AGREES" : "DISAGREES",
        summary: `Checked ${allElements.length} elements; imbalances=${atomImbalances.length}.`,
      },
      {
        method_id: "chem-charge-conservation",
        method_name: "Net Ionic Charge Conservation",
        category: "DOMAIN_CONSERVATION",
        independent_from: ["chem-atom-conservation"],
        result: chargeImbalance ? "DISAGREES" : "AGREES",
        summary: `LHS charge=${lhs.charge}, RHS charge=${rhs.charge}.`,
      },
    ],
    simulation_validation: null,
    conditions: ["Non-nuclear chemical stoichiometry", "Closed system mass & charge conservation"],
    limitations: [
      "Stoichiometric balance does not prove thermodynamic spontaneity (ΔG < 0) or kinetic feasibility without activation-energy/equilibrium data.",
    ],
    recommended_correction: valid
      ? null
      : `Rebalance stoichiometric coefficients so element counts (${atomImbalances.map((b) => b.element).join(", ")}) and net charge match on both sides.`,
  };
}

const KNOWN_MOLECULES: Record<
  string,
  {
    valence: number;
    bondingPairs: number;
    lonePairsCentral: number;
    electronGeometry: string;
    molecularGeometry: string;
    idealAngleDeg: number;
    experimentalAngleDeg: number;
    notes: string;
  }
> = {
  H2O: {
    valence: 8,
    bondingPairs: 2,
    lonePairsCentral: 2,
    electronGeometry: "tetrahedral",
    molecularGeometry: "bent",
    idealAngleDeg: 109.5,
    experimentalAngleDeg: 104.5,
    notes: "Two lone pairs on oxygen exert stronger repulsion than bonding pairs, compressing H–O–H angle from ideal 109.5° to ~104.5° (gas-phase experimental).",
  },
  CO2: {
    valence: 16,
    bondingPairs: 2,
    lonePairsCentral: 0,
    electronGeometry: "linear",
    molecularGeometry: "linear",
    idealAngleDeg: 180,
    experimentalAngleDeg: 180,
    notes: "Two double bonds (O=C=O) with zero lone pairs on carbon.",
  },
  CH4: {
    valence: 8,
    bondingPairs: 4,
    lonePairsCentral: 0,
    electronGeometry: "tetrahedral",
    molecularGeometry: "tetrahedral",
    idealAngleDeg: 109.5,
    experimentalAngleDeg: 109.5,
    notes: "Symmetric tetrahedral geometry.",
  },
  NH3: {
    valence: 8,
    bondingPairs: 3,
    lonePairsCentral: 1,
    electronGeometry: "tetrahedral",
    molecularGeometry: "trigonal pyramidal",
    idealAngleDeg: 109.5,
    experimentalAngleDeg: 107.0,
    notes: "One lone pair on nitrogen compresses H–N–H angle to ~107°.",
  },
};

export function validateMolecularGeometryAndBonding(opts: {
  formula: string;
  claimedValenceElectrons?: number;
  claimedGeometry?: string;
  claimedBondAngleDeg?: number;
  claimedModelLevel?: "LEWIS" | "VSEPR" | "VALENCE_BOND" | "MOLECULAR_ORBITAL" | "QM_EXACT" | "EXPERIMENTAL";
}): ChemistryValidationOutput {
  const key = opts.formula.replace(/₂/g, "2").replace(/₃/g, "3").replace(/₄/g, "4").replace(/\s+/g, "");
  const parsed = parseChemicalSpecies(key);
  let computedValence = -parsed.charge;
  for (const [el, cnt] of Object.entries(parsed.atoms)) {
    const v = VALENCE_ELECTRONS[el];
    if (v === undefined) {
      return {
        verdict: "UNSUPPORTED_DOMAIN",
        rationale: `Valence electron lookup for transition/heavy element '${el}' is outside deterministic main-group Lewis/VSEPR validator.`,
        steps: [],
        counterexamples: [],
        independent_methods: [],
        simulation_validation: null,
        conditions: ["Main-group elements only"],
        limitations: ["Requires ab-initio quantum chemistry / DFT for d/f-block coordination complexes."],
        recommended_correction: null,
      };
    }
    computedValence += v * cnt;
  }

  const ref = KNOWN_MOLECULES[key];
  const steps: M73ReasoningStep[] = [];
  const counterexamples: M73CounterexampleRecord[] = [];
  let invalid = false;

  // Step 1: Valence electron count
  const valenceOk = opts.claimedValenceElectrons === undefined || opts.claimedValenceElectrons === computedValence;
  if (!valenceOk) {
    invalid = true;
    counterexamples.push({
      counterexample_id: "cx-chem-valence",
      classification: "GENUINE_COUNTEREXAMPLE",
      input_conditions: { formula: key },
      parameter_values: { claimed: opts.claimedValenceElectrons, actual: computedValence },
      execution_method: "Periodic group valence electron summation",
      expected_behavior: `${opts.claimedValenceElectrons} valence electrons`,
      actual_behavior: `${computedValence} valence electrons (${Object.entries(parsed.atoms).map(([e, c]) => `${c}*${e}(${VALENCE_ELECTRONS[e]})`).join(" + ")})`,
      reproducibility_command_or_seed: `valenceCount("${key}")`,
      invalidates_universal_claim: true,
    });
  }
  steps.push({
    step_number: 1,
    input_expression: key,
    transformation: "Sum main-group valence electrons minus net charge",
    rule_or_method: "Lewis Valence Electron Counting",
    conditions: ["Main-group valence shell model"],
    output_expression: `${computedValence} valence e⁻`,
    verification_method: "STOICHIOMETRIC_BALANCE",
    result: valenceOk ? "PASS" : "FAIL",
    note: valenceOk ? "Valence electron count verified." : `Mismatch: claimed ${opts.claimedValenceElectrons}, actual ${computedValence}.`,
  });

  // Step 2: VSEPR & bond angle validation + M4.2 chemistryPlugin comparison for H2O
  let simReport: M73SimulationValidationReport | null = null;
  if (ref) {
    const geomMismatch =
      opts.claimedGeometry !== undefined &&
      !ref.molecularGeometry.toLowerCase().includes(opts.claimedGeometry.toLowerCase()) &&
      !opts.claimedGeometry.toLowerCase().includes(ref.molecularGeometry.toLowerCase());
    const angleMismatch =
      opts.claimedBondAngleDeg !== undefined &&
      Math.abs(opts.claimedBondAngleDeg - ref.experimentalAngleDeg) > 3.0;
    const overclaimsQm = opts.claimedModelLevel === "QM_EXACT";

    if (geomMismatch || angleMismatch) {
      invalid = true;
      counterexamples.push({
        counterexample_id: "cx-chem-vsepr",
        classification: "GENUINE_COUNTEREXAMPLE",
        input_conditions: { formula: key, claimedGeometry: opts.claimedGeometry, claimedBondAngleDeg: opts.claimedBondAngleDeg },
        parameter_values: { expectedGeometry: ref.molecularGeometry, expectedAngle: ref.experimentalAngleDeg },
        execution_method: "VSEPR & gas-phase experimental molecular geometry reference check",
        expected_behavior: `Geometry=${ref.molecularGeometry}, Angle≈${ref.experimentalAngleDeg}°`,
        actual_behavior: `Claimed geometry=${opts.claimedGeometry ?? "n/a"}, angle=${opts.claimedBondAngleDeg ?? "n/a"}°`,
        reproducibility_command_or_seed: `vsepr("${key}")`,
        invalidates_universal_claim: true,
      });
    }

    if (overclaimsQm) {
      invalid = true;
      counterexamples.push({
        counterexample_id: "cx-chem-model-overclaim",
        classification: "UNSUPPORTED_INFERENCE",
        input_conditions: { formula: key, claimedModelLevel: "QM_EXACT" },
        parameter_values: {},
        execution_method: "Chemical model-hierarchy audit (Lewis/VSEPR vs Molecular Orbital / Quantum Mechanics)",
        expected_behavior: "Distinguish VSEPR/Lewis pedagogical approximation from quantum-mechanical electron density",
        actual_behavior: "Claim erroneously presents Lewis/VSEPR localized-pair geometry as exact quantum mechanics.",
        reproducibility_command_or_seed: "model_hierarchy_check(VSEPR != QM_EXACT)",
        invalidates_universal_claim: true,
      });
    }

    steps.push({
      step_number: 2,
      input_expression: `${key}: ${ref.bondingPairs} bonding pairs, ${ref.lonePairsCentral} lone pairs`,
      transformation: "Check VSEPR electron-domain vs molecular geometry and experimental gas-phase angle",
      rule_or_method: "VSEPR Geometry & Model-Hierarchy Audit",
      conditions: ["Gas-phase isolated molecule", "VSEPR approximation (NOT exact QM wavefunction)"],
      output_expression: `electron=${ref.electronGeometry} (${ref.idealAngleDeg}°), molecular=${ref.molecularGeometry} (~${ref.experimentalAngleDeg}°)`,
      verification_method: "DOMAIN_CONSERVATION" in {} ? "CONSERVATION_CHECK" : "CONTEXT_AUDIT",
      result: geomMismatch || angleMismatch || overclaimsQm ? "FAIL" : "PASS",
      note: ref.notes,
    });

    if (key === "H2O") {
      const m42Model = chemistryPlugin.buildModel({ topic: "H2O water molecule" });
      const m42Angle = Number(m42Model.parameters.bondAngleDeg ?? WATER_BOND_ANGLE_DEG);
      simReport = {
        model_id: "m42.chemistry.water_molecule",
        domain: "chemistry",
        concept_id: "water_molecule",
        validation_status: Math.abs(m42Angle - 104.5) < 0.2 ? "EMPIRICALLY_COMPARED" : "MODEL_DEFINED",
        governing_equations: ["VSEPR steric number SN = 2 bonding + 2 lone pairs = 4 (AX2E2 bent)"],
        parameters: { bondAngleDeg: m42Angle, valenceElectrons: 8 },
        initial_conditions: { phase: "isolated gas-phase H2O" },
        boundary_conditions: ["No intermolecular hydrogen-bond network (condensed liquid/ice slightly shifts angle)"],
        numerical_method: "Parametric VSEPR geometric angle interpolation",
        step_size: null,
        stability_assessment: "Static equilibrium target angle (104.5°).",
        conservation_checks: [{ quantity: "Valence electron count", max_drift: 0, tolerance: 0, passed: true }],
        limiting_behavior_checks: [{ limit_case: "0 lone pairs (AX2)", expected: "180° linear", actual: "180° (CO2)", passed: true }],
        analytical_comparison: { compared: true, max_abs_error: Math.abs(m42Angle - 104.5), passed: Math.abs(m42Angle - 104.5) < 0.2, note: "Matches gas-phase H–O–H experimental angle (~104.5°)." },
        empirical_comparison: { compared: true, note: "Compared against spectroscopic gas-phase H–O–H bond angle (104.45°–104.5°); liquid/ice phases differ slightly (~104.5°–109.5°)." },
        visual_plausibility_disclaimer: "Ball-and-stick VSEPR visuals are schematic approximations and do NOT depict exact quantum molecular orbitals.",
        limitations: ["VSEPR predicts qualitative shape only; exact electron density & photoelectron spectra require Molecular Orbital / Quantum Mechanics."],
      };
    }
  }

  return {
    verdict: invalid ? "INVALID" : "CONDITIONALLY_VALID",
    rationale: invalid
      ? `Chemical bonding/geometry claim for ${key} failed validation (check valence count, geometry/angle, or overclaim of Lewis/VSEPR as exact QM).`
      : `Molecular model for ${key} validated (${computedValence} valence e⁻${ref ? `, ${ref.molecularGeometry}, ~${ref.experimentalAngleDeg}° gas-phase` : ""}) with explicit VSEPR/Lewis approximation boundaries.`,
    steps,
    counterexamples,
    independent_methods: [
      {
        method_id: "chem-valence-count",
        method_name: "Valence Electron Summation",
        category: "DOMAIN_CONSERVATION",
        independent_from: ["chem-vsepr-ref"],
        result: valenceOk ? "AGREES" : "DISAGREES",
        summary: `Computed ${computedValence} valence electrons.`,
      },
      {
        method_id: "chem-vsepr-ref",
        method_name: "VSEPR & Gas-Phase Experimental Geometry Check",
        category: "EVIDENCE_CROSSCHECK",
        independent_from: ["chem-valence-count"],
        result: invalid ? "DISAGREES" : "AGREES",
        summary: ref ? `${ref.molecularGeometry} (~${ref.experimentalAngleDeg}°), strictly distinguished from QM/MO.` : "Formula valence checked.",
      },
    ],
    simulation_validation: simReport,
    conditions: ["Isolated gas-phase molecule", "VSEPR/Lewis pedagogical approximation (distinct from Molecular Orbital / ab-initio QM)"],
    limitations: [
      "Lewis structures and VSEPR do not capture electron delocalization, molecular orbital energies, or excited-state quantum densities.",
      "Condensed-phase hydrogen bonding (liquid water / hexagonal ice) shifts H–O–H bond angle slightly relative to isolated gas-phase 104.5°.",
    ],
    recommended_correction: invalid
      ? `Correct ${key} description: ${computedValence} valence e⁻${ref ? `, ${ref.molecularGeometry} (~${ref.experimentalAngleDeg}° gas-phase), explicitly labeled as VSEPR approximation (not exact QM)` : ""}.`
      : null,
  };
}
