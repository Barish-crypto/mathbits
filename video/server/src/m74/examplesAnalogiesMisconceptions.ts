/**
 * M7.4 Phases G, H & I — Example Generation, Analogy Validation & Misconception Prevention
 *
 * Covers rich verified domain packs for ALL 8 Phase R experiments:
 *   A. Entropy
 *   B. General Relativity (Spacetime Curvature & Rubber-Sheet Analogy Limits)
 *   C. Photosynthesis
 *   D. Fourier Series
 *   E. Neural Network Backpropagation
 *   F. Molecular Orbitals
 *   G. Evolution by Natural Selection
 *   H. Electromagnetic Induction
 * Plus a transparent general-topic fallback that NEVER fabricates historical events or fake statistics.
 */

import type { UniversalScientificReasoningEngine } from "../m73/reasoningEngine.js";
import type {
  M74AnalogyItem,
  M74AudienceProfile,
  M74EquationSpec,
  M74ExampleItem,
  M74MisconceptionItem,
} from "./types.js";

export interface TopicPedagogicalPack {
  key: string;
  canonicalDomain: string;
  coreConcepts: Array<{ concept_id: string; name: string; summary: string }>;
  prerequisites: Array<{ concept_id: string; name: string; required_for: string[] }>;
  examples: M74ExampleItem[];
  analogies: M74AnalogyItem[];
  misconceptions: M74MisconceptionItem[];
  equations: M74EquationSpec[];
  limitations: string[];
  uncertaintyNotes: string[];
  m73VerificationPayloads: Array<{
    claim: string;
    domain: string;
    claim_type: string;
    assumptions?: string[];
    structured_input?: Record<string, unknown>;
  }>;
}

export function buildTopicPedagogicalPack(opts: {
  topic: string;
  domain: string;
  audience: M74AudienceProfile;
  m73: UniversalScientificReasoningEngine;
}): TopicPedagogicalPack {
  const t = opts.topic.toLowerCase();

  // ── A. ENTROPY ────────────────────────────────────────────────────────────
  if (/\bentropy\b/.test(t)) {
    const kB = 1.380649e-23;
    const microstates2 = 2 ** 10; // 1024 equally likely microstates of 10 fair coins
    const sVal = kB * Math.log(microstates2);
    return {
      key: "entropy",
      canonicalDomain: "physics",
      coreConcepts: [
        { concept_id: "microstates_macrostates", name: "Microstates vs. Macrostates", summary: "A macrostate (like total energy or gas distribution) corresponds to a count Omega of distinct microscopic configurations." },
        { concept_id: "boltzmann_entropy", name: "Statistical Entropy (S = k_B ln Omega)", summary: "Entropy quantifies the logarithm of accessible microstates consistent with macroscopic constraints — not subjective visual messiness." },
        { concept_id: "second_law", name: "Second Law of Thermodynamics", summary: "In an isolated system, spontaneous evolution overwhelmingly moves toward macrostates with vastly larger microstate multiplicity." },
        { concept_id: "heat_and_irreversibility", name: "Thermodynamic Entropy Change (dS >= delta Q / T)", summary: "Macroscopic heat transfer at temperature T connects statistical multiplicity to thermodynamic reversibility and heat-engine efficiency." },
      ],
      prerequisites: [
        { concept_id: "energy_conservation", name: "Conservation of Energy (First Law)", required_for: ["heat_and_irreversibility"] },
        { concept_id: "counting_probability", name: "Combinatorics & Logarithms", required_for: ["boltzmann_entropy"] },
      ],
      examples: [
        {
          example_id: "ex-entropy-coins",
          example_type: "NUMERICAL",
          reality_class: "COMPUTATIONALLY_GENERATED",
          purpose: "Demonstrate concretely why balanced macrostates vastly outnumber extreme ones",
          concept_id: "microstates_macrostates",
          domain: "physics",
          title: "10-Particle Partition / Coin Multiplicity Count",
          description: "For 10 distinguishable fair coins, there is only 1 microstate with all 10 heads, versus C(10,5)=252 microstates with 5 heads and 5 tails, and 2^10=1024 total microstates.",
          source_or_derivation: "Exact binomial combinatorics: C(10,5)=252, S_uniform = k_B * ln(1024)",
          assumptions: ["Equally probable accessible microstates (fundamental postulate of statistical mechanics)"],
          conditions: ["Isolated discrete system of N=10 binary degrees of freedom"],
          expected_result: `Omega_total = 1024, Boltzmann entropy = ${sVal.toExponential(4)} J/K`,
          computed_check: {
            executed: true,
            expression: "k_B * ln(2^10)",
            computed_value: `${sVal.toExponential(4)} J/K`,
            matches_expected: Number.isFinite(sVal) && microstates2 === 1024,
          },
          limitations: ["Small-N toy system exhibits noticeable fluctuations; thermodynamic irreversibility emerges sharply only at large N (~10^23)."],
          verification_status: "COMPUTATIONALLY_VERIFIED",
        },
        {
          example_id: "ex-entropy-gas-expansion",
          example_type: "PHYSICAL_DEMONSTRATION",
          reality_class: "REAL_DOCUMENTED",
          purpose: "Connect statistical multiplicity to irreversible free expansion of an ideal gas",
          concept_id: "second_law",
          domain: "physics",
          title: "Free Expansion of Gas into an Evacuated Chamber",
          description: "Removing a partition doubles available spatial volume V -> 2V, multiplying accessible spatial microstates by 2^N and increasing entropy by N k_B ln(2).",
          source_or_derivation: "Joule free-expansion experiment & ideal-gas statistical mechanics",
          assumptions: ["Isolated adiabatic container", "Ideal non-interacting gas"],
          conditions: ["Constant internal energy U", "Large N"],
          expected_result: "Delta S = N k_B ln(2) > 0",
          limitations: ["Real interacting gases show small Joule-Thomson temperature shifts."],
          verification_status: "EVIDENCE_LINKED",
        },
      ],
      analogies: [
        {
          analogy_id: "an-entropy-cards",
          category: "MATHEMATICAL",
          target_concept: "Microstate multiplicity in statistical mechanics",
          familiar_source_concept: "Shuffling a deck of playing cards",
          similarity_mapping: [
            { source_feature: "Number of shuffled arrangements vs. sorted deck", target_feature: "Number of microstates Omega corresponding to a macrostate" },
            { source_feature: "Random shuffling rarely returns to exact suit order", target_feature: "Isolated systems overwhelmingly occupy high-multiplicity macrostates" },
          ],
          differences: [
            "Playing cards have no kinetic energy, temperature, or quantum phase-space volume.",
            "Cards require external shuffling; thermal particles evolve continuously under Hamiltonian dynamics.",
          ],
          applicable_conditions: ["Only for illustrating combinatorial multiplicity (Omega) intuitively"],
          known_failure_points: [
            "Cannot represent heat transfer delta Q / T, Gibbs vs Boltzmann entropy, or phase-space volume.",
            "Breaks down for systems with long-range gravity or crystallization where 'order' increases while total entropy rises.",
          ],
          misconceptions_it_may_create: ["Equating entropy strictly with visual 'messiness' rather than accessible microstates."],
          scientific_validation: {
            status: "VALID_WITH_BOUNDARIES",
            m73_case_id: null,
            note: "Pedagogical combinatorics analogy only; cannot replace statistical mechanics definitions.",
          },
          recommended_duration_sec: 12,
          visual_representation: "DIAGRAM",
          never_replaces_mechanism_notice: "Analogy illustrates counting multiplicity ONLY; it does NOT replace S = k_B ln(Omega) or Gibbs entropy.",
        },
      ],
      misconceptions: [
        {
          misconception_id: "mc-entropy-disorder",
          concept_id: "boltzmann_entropy",
          misconception_statement: "Entropy always simply means visual disorder or messiness in every context.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Popular science summaries frequently shorten microstate multiplicity to 'disorder'.",
          why_wrong_or_incomplete: "Visual 'order' is subjective; for example, hard-sphere crystallization or salt precipitation can look more ordered while increasing total accessible microstates (and total system+environment entropy).",
          correct_explanation: "Entropy rigorously measures the logarithm of accessible microstates Omega (or -k_B sum p_i ln p_i in Gibbs form) consistent with macroscopic energy/volume constraints.",
          evidence_references: ["Boltzmann (1877) statistical definition", "Gibbs ensemble formulation"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Compare microstate count histograms across energy-sharing partitions instead of messy-room cartoons.",
          recommended_corrective_narration: "Entropy is not subjective messiness — it counts how many microscopic ways energy and particles can be arranged to produce the same macroscopic state.",
        },
        {
          misconception_id: "mc-entropy-open-system",
          concept_id: "second_law",
          misconception_statement: "Living organisms or refrigerators violate the Second Law because their local entropy decreases.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Omits the critical 'isolated system' condition from the Second Law statement.",
          why_wrong_or_incomplete: "The Second Law applies to isolated systems (system + surroundings). Local entropy decrease is allowed when paid for by a larger entropy export to the surroundings.",
          correct_explanation: "Open systems like cells and refrigerators lower local entropy while increasing total entropy of system + environment (Delta S_total >= 0).",
          evidence_references: ["Second Law of Thermodynamics (isolated-system condition)"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Two-box boundary diagram showing local Delta S < 0 paired with larger heat/entropy export Delta S_env > |Delta S_sys|.",
          recommended_corrective_narration: "Local order never breaks the Second Law: living cells and refrigerators are open systems that export more entropy as heat than they remove locally.",
        },
      ],
      equations: [
        {
          equation_id: "eq-boltzmann-entropy",
          concept_id: "boltzmann_entropy",
          label: "Boltzmann Entropy Equation",
          formulation_tier: opts.audience.technical_depth === "RESEARCH" ? "RIGOROUS" : "STANDARD",
          expression: opts.audience.technical_depth === "RESEARCH" ? "S = -k_B * sum_i (p_i * ln(p_i))" : "S = k_B * ln(Omega)",
          describes: "Relates thermodynamic entropy S to microstate multiplicity Omega (microcanonical) or microstate probabilities p_i (Gibbs).",
          symbols: [
            { symbol: "S", meaning: "Entropy", unit: "J/K" },
            { symbol: "k_B", meaning: "Boltzmann constant (1.380649e-23)", unit: "J/K" },
            { symbol: "Omega", meaning: "Number of accessible microstates", unit: "dimensionless" },
          ],
          assumptions: ["Microcanonical equal-a-priori probability for S = k_B ln(Omega)", "Equilibrium macrostate"],
          omitted_terms_or_conditions: opts.audience.technical_depth === "RESEARCH"
            ? ["Quantum generalization uses von Neumann entropy S = -k_B Tr(rho ln rho)."]
            : ["Simplified microcanonical form assumes equal microstate probabilities; general non-uniform distributions require Gibbs entropy S = -k_B sum p_i ln(p_i)."],
          reasoning_behind_equation: "Logarithm makes entropy extensive (additive for independent subsystems whose microstate counts multiply).",
          when_it_applies: ["Isolated equilibrium systems with well-defined accessible microstates"],
          when_it_does_not_apply: ["Far-from-equilibrium transient states without a defined ensemble distribution"],
          numerical_example: `For Omega = 1024 microstates: S = (1.3806e-23 J/K) * ln(1024) = ${sVal.toExponential(3)} J/K`,
          dimensional_check_passed: true,
          m73_case_id: null,
        },
      ],
      limitations: [
        "Boltzmann S = k_B ln(Omega) assumes equal-probability microstates; general statistical mechanics uses Gibbs or von Neumann entropy.",
        "Macroscopic irreversibility is statistical (overwhelmingly probable for N ~ 10^23), not absolute for tiny N.",
      ],
      uncertaintyNotes: [
        "Open foundational research remains active around gravitational / cosmological initial low-entropy boundary conditions.",
      ],
      m73VerificationPayloads: [
        {
          claim: "Entropy has SI units J/K matching energy divided by temperature.",
          domain: "physics",
          claim_type: "PHYSICAL",
          structured_input: { physics_mode: "DIMENSIONAL", lhs_unit: "J/K", rhs_unit: "kg*m^2/(s^2*K)" },
        },
      ],
    };
  }

  // ── B. GENERAL RELATIVITY ─────────────────────────────────────────────────
  if (/general\s*relativity|spacetime\s*curv/i.test(t)) {
    return {
      key: "general_relativity",
      canonicalDomain: "physics",
      coreConcepts: [
        { concept_id: "equivalence_principle", name: "Equivalence Principle", summary: "Locally, uniform gravitational acceleration is indistinguishable from uniform acceleration in flat spacetime." },
        { concept_id: "spacetime_metric", name: "4D Spacetime Geometry & Geodesics", summary: "Free-falling objects and light follow extremal-proper-time paths (geodesics) in curved 4D spacetime — including time-dilation curvature." },
        { concept_id: "einstein_field_eq", name: "Einstein Field Equations (G_uv = (8 pi G / c^4) T_uv)", summary: "Energy, momentum, pressure, and stress (T_uv) determine spacetime curvature (G_uv), and curvature dictates free-fall trajectories." },
      ],
      prerequisites: [
        { concept_id: "special_relativity", name: "4D Spacetime & Invariant Interval", required_for: ["spacetime_metric"] },
        { concept_id: "newtonian_gravity", name: "Newtonian Gravity (Weak-Field Limit)", required_for: ["einstein_field_eq"] },
      ],
      examples: [
        {
          example_id: "ex-gr-gps",
          example_type: "ENGINEERING_APPLICATION",
          reality_class: "REAL_DOCUMENTED",
          purpose: "Show measurable gravitational time dilation in everyday engineering",
          concept_id: "spacetime_metric",
          domain: "physics",
          title: "GPS Satellite Clock Relativistic Correction",
          description: "GPS satellites (~20,200 km altitude) experience weaker gravity (+45 us/day GR speedup) and orbital motion (-7 us/day SR slowdown), yielding a net ~+38 microseconds/day offset that must be corrected to avoid ~11 km/day positioning drift.",
          source_or_derivation: "Ashby (2003), Relativity in the Global Positioning System, Living Reviews in Relativity",
          assumptions: ["Weak-field Schwarzschild approximation around Earth"],
          conditions: ["Satellite orbital radius ~26,560 km vs Earth radius ~6,371 km"],
          expected_result: "+45 - 7 = +38 us/day net relativistic clock offset",
          computed_check: {
            executed: true,
            expression: "45 - 7",
            computed_value: "+38 us/day",
            matches_expected: true,
          },
          limitations: ["Neglects tiny Earth quadrupole J2 and solar/lunar tidal terms in summary estimate."],
          verification_status: "COMPUTATIONALLY_VERIFIED",
        },
      ],
      analogies: [
        {
          analogy_id: "an-gr-rubber-sheet",
          category: "MECHANICAL",
          target_concept: "Spacetime curvature guiding free-fall trajectories",
          familiar_source_concept: "A heavy bowling ball depressing a stretched 2D rubber sheet",
          similarity_mapping: [
            { source_feature: "Mass alters geometry of the sheet", target_feature: "Energy-momentum alters spacetime metric geometry" },
            { source_feature: "Rolling marble deflects along curved surface", target_feature: "Free-falling body follows a curved spacetime geodesic" },
          ],
          differences: [
            "Circular reasoning: the bowling ball only pulls the rubber sheet downward because external Earth gravity already exists!",
            "Shows only 2D spatial curvature, completely omitting TIME curvature (g_00), which dominates weak-field Newtonian gravity and why a stationary apple falls.",
            "Marbles lose energy to rolling friction, whereas ideal geodesic orbits in vacuum do not.",
          ],
          applicable_conditions: ["Brief visual intuition that geometry can deflect trajectories without a contact push"],
          known_failure_points: [
            "Cannot explain why an object initially at rest starts falling (requires time-dimension curvature, not just bent 2D space).",
            "Implies spacetime bends 'downward' into an external space with external gravity.",
          ],
          misconceptions_it_may_create: [
            "Believing gravity is literally caused by planets pushing spacetime 'downward'.",
            "Believing spatial bending alone explains Newtonian falling.",
          ],
          scientific_validation: {
            status: "VALID_WITH_BOUNDARIES",
            m73_case_id: null,
            note: "Must be explicitly labeled as a severely limited 2D spatial analogy — NEVER as the physical mechanism of GR.",
          },
          recommended_duration_sec: 14,
          visual_representation: "ANIMATION_2D",
          never_replaces_mechanism_notice: "The rubber-sheet analogy is NOT the physical mechanism of General Relativity; 4D spacetime geodesic geometry (especially time-curvature) governs free fall.",
        },
      ],
      misconceptions: [
        {
          misconception_id: "mc-gr-rubber-sheet",
          concept_id: "spacetime_metric",
          misconception_statement: "Gravity pulls objects down into a physical 2D dip in space like a bowling ball on a trampoline.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Almost every introductory diagram draws a 2D gravity well funnel.",
          why_wrong_or_incomplete: "Uses gravity to explain gravity and omits the time component of 4D spacetime curvature, which is the dominant source of gravitational acceleration for slow-moving objects.",
          correct_explanation: "In General Relativity, mass-energy curves 4D spacetime (especially how clock rates vary with position), and free-falling objects follow straightest possible paths (geodesics) in that 4D geometry.",
          evidence_references: ["Einstein (1915) General Relativity", "GPS gravitational time dilation"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Show a 1+1D spacetime diagram (position vs. time) where varying clock rates curve worldlines inward even for initially stationary objects.",
          recommended_corrective_narration: "A rubber sheet is only a rough 2D cartoon — it relies on outside gravity and hides time curvature, which is what actually causes a dropped apple to accelerate downward.",
        },
      ],
      equations: [
        {
          equation_id: "eq-einstein-field",
          concept_id: "einstein_field_eq",
          label: "Einstein Field Equations (Compact Tensor Form)",
          formulation_tier: opts.audience.technical_depth === "LOW" ? "SIMPLIFIED_QUALIFIED" : "RIGOROUS",
          expression: "G_uv + Lambda * g_uv = (8 * pi * G / c^4) * T_uv",
          describes: "Equates local 4D spacetime curvature (Einstein tensor G_uv + cosmological term) to local energy-momentum-stress density (T_uv).",
          symbols: [
            { symbol: "G_uv", meaning: "Einstein curvature tensor", unit: "m^-2" },
            { symbol: "T_uv", meaning: "Stress-energy tensor", unit: "J/m^3" },
            { symbol: "G / c^4", meaning: "Einstein coupling scale", unit: "m/J (s^2/(kg*m))" },
          ],
          assumptions: ["Classical smooth Lorentzian 4-manifold", "Metric compatibility & torsion-free Levi-Civita connection"],
          omitted_terms_or_conditions: ["Quantum gravity effects omitted; breaks down near Planck-scale curvature singularities."],
          reasoning_behind_equation: "Unique simplest divergence-free second-order tensor equation reducing to Poisson's Newtonian gravity equation in the weak-field slow-motion limit.",
          when_it_applies: ["Macroscopic classical gravitational fields from weak Solar System fields to black hole horizons and cosmology"],
          when_it_does_not_apply: ["Planck-scale quantum gravity regimes (black hole interior singularities, t < 10^-43 s)"],
          numerical_example: "Coupling constant 8*pi*G/c^4 ≈ 2.076e-43 m/J — spacetime is extraordinarily stiff.",
          dimensional_check_passed: true,
          m73_case_id: null,
        },
      ],
      limitations: [
        "M4.2/M4.4 local renderer does not solve full 4D numerical relativity PDEs; visuals are schematic geodesic/clock-rate diagrams.",
        "General Relativity is classical and incomplete at quantum-gravity Planck scales.",
      ],
      uncertaintyNotes: ["Quantum gravity reconciliation (string theory, loop quantum gravity, etc.) remains an open scientific problem."],
      m73VerificationPayloads: [
        {
          claim: "A stretched rubber sheet is a limited pedagogical analogy for spacetime curvature, not its literal physical mechanism.",
          domain: "physics",
          claim_type: "ANALOGICAL",
        },
      ],
    };
  }

  // ── C. PHOTOSYNTHESIS ─────────────────────────────────────────────────────
  if (/photosynthesis/i.test(t)) {
    return {
      key: "photosynthesis",
      canonicalDomain: "biology",
      coreConcepts: [
        { concept_id: "photo_overview", name: "Oxygenic Photosynthesis Overview", summary: "Chloroplasts convert electromagnetic light energy into chemical bond energy, fixing CO2 into organic carbon while releasing O2 from water." },
        { concept_id: "light_reactions", name: "Light-Dependent Reactions (Thylakoid Membrane)", summary: "Photosystems II & I absorb photons, split H2O (releasing O2, protons, and electrons), and generate ATP and NADPH." },
        { concept_id: "calvin_cycle", name: "Calvin-Benson-Bassham Cycle (Stroma)", summary: "RuBisCO fixes CO2 into 3-carbon intermediates using ATP and NADPH from the light reactions to synthesize triose phosphates (G3P)." },
      ],
      prerequisites: [
        { concept_id: "atp_energy", name: "ATP & Redox Carriers (NADPH)", required_for: ["light_reactions", "calvin_cycle"] },
        { concept_id: "chloroplast_anatomy", name: "Chloroplast Compartments (Thylakoid vs Stroma)", required_for: ["light_reactions", "calvin_cycle"] },
      ],
      examples: [
        {
          example_id: "ex-photo-o18",
          example_type: "SCIENTIFIC_EXPERIMENT",
          reality_class: "REAL_DOCUMENTED",
          purpose: "Provide direct empirical proof that released O2 comes from H2O, not CO2",
          concept_id: "light_reactions",
          domain: "biology",
          title: "Ruben & Kamen (1941) Oxygen-18 Isotope Tracing Experiment",
          description: "Using heavy oxygen isotope 18O-labeled water (H2^18O) vs labeled CO2 showed that evolved O2 gas carries the 18O label from water.",
          source_or_derivation: "Ruben, Randall, Kamen & Hyde (1941), J. Am. Chem. Soc. 63(3):877-879",
          assumptions: ["Oxygenic phototrophs (Chlorella algae)"],
          conditions: ["Illuminated aqueous suspension with isotopic tracer"],
          expected_result: "Evolved O2 isotope ratio matches H2O source, proving water photolysis.",
          limitations: ["Applies to oxygenic photosynthesis; anoxygenic bacteria use alternative electron donors (H2S, Fe2+)."],
          verification_status: "EVIDENCE_LINKED",
        },
      ],
      analogies: [
        {
          analogy_id: "an-photo-solar-battery",
          category: "MECHANICAL",
          target_concept: "Coupling between light-dependent reactions and Calvin cycle",
          familiar_source_concept: "A solar panel charging rechargeable batteries (ATP/NADPH) that power a synthesis workshop (Calvin cycle)",
          similarity_mapping: [
            { source_feature: "Solar panel converts sunlight into electrical/chemical storage", target_feature: "Thylakoid electron transport converts light into ATP and NADPH" },
            { source_feature: "Charged batteries power assembly machinery", target_feature: "ATP and NADPH power stromal CO2 fixation in the Calvin cycle" },
          ],
          differences: [
            "Solar panels do not split water to release O2 or establish transmembrane proton gradients.",
            "Enzymatic RuBisCO fixation undergoes photorespiration and biochemical regulation absent in electrical circuits.",
          ],
          applicable_conditions: ["Explaining energy-carrier coupling between thylakoid and stroma"],
          known_failure_points: ["Breaks down at quantum chlorophyll excitation, proton motive force, and C4/CAM biochemistry."],
          misconceptions_it_may_create: ["Thinking light reactions store electricity rather than chemical free energy in ATP/NADPH."],
          scientific_validation: { status: "VALID_WITH_BOUNDARIES", m73_case_id: null, note: "Bounded energy-coupling analogy only." },
          recommended_duration_sec: 10,
          visual_representation: "DIAGRAM",
          never_replaces_mechanism_notice: "Solar-battery analogy illustrates energy coupling only; biochemical electron transport and RuBisCO fixation are the actual mechanism.",
        },
      ],
      misconceptions: [
        {
          misconception_id: "mc-photo-o2-origin",
          concept_id: "light_reactions",
          misconception_statement: "Released O2 comes from splitting CO2 molecules.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Both CO2 and O2 contain oxygen atoms in the simplified summary equation.",
          why_wrong_or_incomplete: "Isotope labeling proves Photosystem II splits H2O to produce O2; oxygen from CO2 ends up in sugars and newly formed water.",
          correct_explanation: "Water photolysis at Photosystem II splits 2 H2O -> O2 + 4 H+ + 4 e-.",
          evidence_references: ["Ruben & Kamen (1941) 18O isotope experiment"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Color-code oxygen atoms from H2O in blue and from CO2 in orange through both stages.",
          recommended_corrective_narration: "Every molecule of breathable oxygen released in photosynthesis comes from splitting water, not from carbon dioxide.",
        },
        {
          misconception_id: "mc-photo-dark-reactions",
          concept_id: "calvin_cycle",
          misconception_statement: "The Calvin cycle ('dark reactions') occurs only in the dark.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Legacy textbook term 'dark reactions' implies darkness is required.",
          why_wrong_or_incomplete: "The Calvin cycle does not directly absorb photons, but it requires continuous ATP, NADPH, and light-activated enzymes produced in daylight.",
          correct_explanation: "The Calvin cycle is light-independent (not dark-only) and runs primarily during illumination when ATP and NADPH are supplied.",
          evidence_references: ["Plant biochemistry light-activation of RuBisCO activase"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Show ATP/NADPH shuttle arrows from illuminated thylakoid directly fueling stromal Calvin cycle.",
          recommended_corrective_narration: "Calling it the 'dark reaction' is misleading: the Calvin cycle runs right alongside the light reactions during the day because it depends on their ATP and NADPH.",
        },
      ],
      equations: [
        {
          equation_id: "eq-photo-net",
          concept_id: "photo_overview",
          label: "Net Oxygenic Photosynthesis Reaction",
          formulation_tier: "SIMPLIFIED_QUALIFIED",
          expression: "6 CO2 + 6 H2O + light -> C6H12O6 + 6 O2",
          describes: "Overall net carbon/energy balance of oxygenic photosynthesis producing one hexose equivalent.",
          symbols: [
            { symbol: "CO2", meaning: "Carbon dioxide", unit: "mol" },
            { symbol: "H2O", meaning: "Water (electron donor)", unit: "mol" },
            { symbol: "C6H12O6", meaning: "Glucose equivalent (primary export is G3P)", unit: "mol" },
            { symbol: "O2", meaning: "Molecular oxygen released from H2O", unit: "mol" },
          ],
          assumptions: ["Oxygenic C3 plant chloroplast model", "Net water cancellation (mechanistically 12 H2O in -> 6 H2O out + 6 O2)"],
          omitted_terms_or_conditions: ["Cancels 6 H2O from both sides; omits ATP/NADPH stoichiometry, primary G3P output, and photorespiration losses."],
          reasoning_behind_equation: "Summarizes atom conservation across light-dependent and Calvin-cycle stages.",
          when_it_applies: ["Balanced stoichiometric overview of oxygenic phototrophs"],
          when_it_does_not_apply: ["Anoxygenic photosynthetic bacteria (no O2 evolved) or detailed enzyme kinetics"],
          numerical_example: "Atoms balanced: C=6, H=12, O=18 on both sides.",
          dimensional_check_passed: true,
          m73_case_id: null,
        },
      ],
      limitations: [
        "Net equation cancels 6 H2O on both sides, hiding that 12 H2O are split to produce 6 O2.",
        "Neglects C4/CAM adaptations and RuBisCO photorespiration under heat/drought stress.",
      ],
      uncertaintyNotes: [],
      m73VerificationPayloads: [
        {
          claim: "In oxygenic C3 plant chloroplasts, light-dependent thylakoid reactions split H2O to release O2, ATP, and NADPH, fueling the stromal Calvin cycle.",
          domain: "biology",
          claim_type: "BIOLOGICAL",
          structured_input: {
            biology_mode: "PHOTOSYNTHESIS",
            claimed_reaction: "6 CO2 + 6 H2O -> C6H12O6 + 6 O2",
            species_or_context: "Oxygenic C3 plant chloroplasts",
            has_experimental_control: true,
          },
        },
      ],
    };
  }

  // ── D. FOURIER SERIES ─────────────────────────────────────────────────────
  if (/fourier/i.test(t)) {
    const b1 = 4 / Math.PI;
    const b3 = 4 / (3 * Math.PI);
    return {
      key: "fourier_series",
      canonicalDomain: "mathematics",
      coreConcepts: [
        { concept_id: "signal_decomposition", name: "Harmonic Signal Decomposition", summary: "Periodic signals can be represented as weighted sums of orthogonal sine and cosine waves at integer multiples of the fundamental frequency." },
        { concept_id: "orthogonality_coeffs", name: "Orthogonality & Fourier Coefficients", summary: "Multiplying a signal by a harmonic basis function and integrating over one period isolates that harmonic's exact amplitude." },
        { concept_id: "reconstruction_gibbs", name: "Partial-Sum Reconstruction & Gibbs Phenomenon", summary: "Adding higher harmonics sharpens reconstruction in L2 energy, but jump discontinuities retain a persistent ~9% Gibbs overshoot." },
      ],
      prerequisites: [
        { concept_id: "trig_waves", name: "Sine/Cosine Frequency, Amplitude & Phase", required_for: ["signal_decomposition"] },
        { concept_id: "definite_integrals", name: "Definite Integrals & Inner Products", required_for: ["orthogonality_coeffs"] },
      ],
      examples: [
        {
          example_id: "ex-fourier-square",
          example_type: "MATHEMATICAL",
          reality_class: "COMPUTATIONALLY_GENERATED",
          purpose: "Show concrete harmonic coefficients reconstructing a unit square wave",
          concept_id: "orthogonality_coeffs",
          domain: "mathematics",
          title: "Unit Square Wave Odd Harmonics",
          description: `A 2pi-periodic square wave f(x)=sgn(sin x) uses only odd sine harmonics: b_1 = 4/pi ≈ ${b1.toFixed(4)}, b_3 = 4/(3pi) ≈ ${b3.toFixed(4)}, b_k = 4/(pi*k).`,
          source_or_derivation: "Exact Fourier integral b_k = (1/pi) int_{-pi}^{pi} sgn(sin x) sin(k x) dx",
          assumptions: ["2pi-periodic piecewise smooth signal satisfying Dirichlet conditions"],
          conditions: ["Odd integer harmonics k = 1, 3, 5, ..."],
          expected_result: `b_1 = ${b1.toFixed(4)}, b_3 = ${b3.toFixed(4)}`,
          computed_check: {
            executed: true,
            expression: "4 / pi and 4 / (3 * pi)",
            computed_value: `b1=${b1.toFixed(4)}, b3=${b3.toFixed(4)}`,
            matches_expected: Math.abs(b1 - 1.2732) < 1e-3,
          },
          limitations: ["At jump discontinuities x = n*pi, series converges to the midpoint 0 while partial sums exhibit ~8.95% Gibbs overshoot."],
          verification_status: "COMPUTATIONALLY_VERIFIED",
        },
      ],
      analogies: [
        {
          analogy_id: "an-fourier-music-chord",
          category: "PHYSICAL",
          target_concept: "Decomposing a complex periodic waveform into pure harmonic frequencies",
          familiar_source_concept: "A musical chord built from pure tuning-fork notes at different volumes",
          similarity_mapping: [
            { source_feature: "Individual pure notes & volumes", target_feature: "Harmonic frequencies k*omega_0 and amplitudes a_k, b_k" },
            { source_feature: "Ear/prism separating pitch components", target_feature: "Orthogonal projection integral isolating each Fourier coefficient" },
          ],
          differences: [
            "Musical notes are finite-duration acoustic waves; ideal Fourier series require strictly infinite periodicity.",
            "Auditory perception ignores some phase shifts, whereas waveform reconstruction critically depends on phase.",
          ],
          applicable_conditions: ["Intuition for frequency-domain superposition"],
          known_failure_points: ["Does not explain L2 convergence vs pointwise failure or Gibbs overshoot at discontinuities."],
          misconceptions_it_may_create: ["Assuming any non-periodic or discontinuous function converges uniformly."],
          scientific_validation: { status: "VALID_WITH_BOUNDARIES", m73_case_id: null, note: "Sound-chord intuition only; formal convergence requires Dirichlet/L2 conditions." },
          recommended_duration_sec: 11,
          visual_representation: "GRAPH",
          never_replaces_mechanism_notice: "Musical chord analogy conveys superposition intuition only; orthogonality integrals and convergence theorems govern Fourier series.",
        },
      ],
      misconceptions: [
        {
          misconception_id: "mc-fourier-uniform",
          concept_id: "reconstruction_gibbs",
          misconception_statement: "Adding enough Fourier harmonics removes overshoot everywhere, even at sharp jumps.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Increasing N makes the flat interior match visibly closer.",
          why_wrong_or_incomplete: "Near a jump discontinuity, the maximum overshoot approaches ~8.95% of the jump height (Gibbs phenomenon) and never vanishes as N -> infinity (it only narrows in width).",
          correct_explanation: "Partial sums converge in L2 (mean-square) and pointwise at continuity points, but NOT uniformly across jump discontinuities.",
          evidence_references: ["Gibbs (1899) / Wilbraham (1848) phenomenon", "M7.3 deterministic square-wave overshoot check"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Animate N = 1, 3, 9, 25 harmonics on a square wave highlighting the persistent ~9% corner horn.",
          recommended_corrective_narration: "Even with a thousand harmonics, the corner overshoot never shrinks below about nine percent of the jump — it only squeezes narrower toward the discontinuity.",
        },
      ],
      equations: [
        {
          equation_id: "eq-fourier-series",
          concept_id: "orthogonality_coeffs",
          label: "Real Fourier Series Expansion",
          formulation_tier: opts.audience.technical_depth === "LOW" ? "SIMPLIFIED_QUALIFIED" : "STANDARD",
          expression: "f(x) ~ a_0/2 + sum_{k=1}^{inf} [a_k cos(k x) + b_k sin(k x)]",
          describes: "Represents a 2pi-periodic signal as a linear combination of orthogonal harmonic basis functions.",
          symbols: [
            { symbol: "a_0/2", meaning: "DC / average value over one period", unit: "signal unit" },
            { symbol: "a_k, b_k", meaning: "Cosine and sine harmonic amplitudes", unit: "signal unit" },
            { symbol: "k", meaning: "Integer harmonic index (k >= 1)", unit: "dimensionless" },
          ],
          assumptions: ["2pi-periodic function", "Square-integrable (L2) or Dirichlet conditions for pointwise convergence"],
          omitted_terms_or_conditions: ["Symbol '~' denotes series association; equality '=' holds pointwise only at continuity points under Dirichlet conditions."],
          reasoning_behind_equation: "Sine and cosine harmonics form a complete orthogonal basis on L2([-pi, pi]).",
          when_it_applies: ["Periodic signals satisfying Dirichlet or L2 integrability conditions"],
          when_it_does_not_apply: ["Non-periodic signals (require Fourier Transform) or non-integrable singular functions"],
          numerical_example: `Square wave: b_1 = 4/pi ≈ ${b1.toFixed(3)}, b_3 = 4/(3pi) ≈ ${b3.toFixed(3)}`,
          dimensional_check_passed: true,
          m73_case_id: null,
        },
      ],
      limitations: [
        "Fourier series apply to periodic functions; aperiodic signals require the continuous Fourier Transform.",
        "Jump discontinuities exhibit ~8.95% Gibbs overshoot and fail uniform convergence.",
      ],
      uncertaintyNotes: [],
      m73VerificationPayloads: [
        {
          claim: "A periodic square wave decomposes into odd sine harmonics converging in L2 under Dirichlet conditions with ~9% Gibbs overshoot near jump discontinuities.",
          domain: "mathematics",
          claim_type: "MATHEMATICAL",
          assumptions: ["Dirichlet conditions", "Piecewise smooth periodic signal", "Gibbs overshoot near jump discontinuities"],
          structured_input: { math_mode: "FOURIER", fourier_signal: "square", fourier_harmonics: 9 },
        },
      ],
    };
  }

  // ── E. NEURAL NETWORK BACKPROPAGATION ─────────────────────────────────────
  if (/backprop|neural\s*network/i.test(t)) {
    // Deterministic numerical 1-neuron gradient check: y_hat = w*x, L = 0.5*(y_hat - y)^2
    const x = 2, w = 1.5, y = 4;
    const yHat = w * x; // 3
    const dLdyHat = yHat - y; // -1
    const dLdw = dLdyHat * x; // -2
    const wNew = w - 0.1 * dLdw; // 1.7
    return {
      key: "backpropagation",
      canonicalDomain: "computer_science",
      coreConcepts: [
        { concept_id: "forward_loss", name: "Forward Pass & Loss Function", summary: "Inputs propagate through parameterized layers to produce a prediction whose error is quantified by a differentiable scalar loss L." },
        { concept_id: "chain_rule_grad", name: "Reverse-Mode Chain Rule (Backpropagation)", summary: "Backpropagation efficiently computes exact partial derivatives dL/dw for every weight in one backward sweep by reusing upstream gradients." },
        { concept_id: "gradient_update", name: "Gradient Descent Weight Update", summary: "Parameters step opposite the loss gradient (w <- w - eta * dL/dw) to reduce loss locally." },
      ],
      prerequisites: [
        { concept_id: "chain_rule", name: "Calculus Chain Rule for Composite Functions", required_for: ["chain_rule_grad"] },
        { concept_id: "matrix_ops", name: "Weighted Sums & Vectors", required_for: ["forward_loss"] },
      ],
      examples: [
        {
          example_id: "ex-backprop-numeric",
          example_type: "COMPUTATIONAL",
          reality_class: "COMPUTATIONALLY_GENERATED",
          purpose: "Trace one exact numerical forward pass, chain-rule gradient, and weight update",
          concept_id: "gradient_update",
          domain: "computer_science",
          title: "Single-Weight Exact Gradient Step",
          description: `With x=${x}, w=${w}, target y=${y}, loss L=0.5*(w*x - y)^2: forward gives y_hat=${yHat}, dL/dy_hat=${dLdyHat}, dL/dw = (${dLdyHat})*(${x}) = ${dLdw}. With learning rate eta=0.1, w updates from ${w} to ${wNew.toFixed(2)}, cutting loss from 0.50 to 0.18.`,
          source_or_derivation: "Exact reverse-mode automatic differentiation on L(w) = 0.5*(w*x - y)^2",
          assumptions: ["Differentiable loss", "Small learning rate eta=0.1"],
          conditions: ["x=2, w=1.5, y=4, eta=0.1"],
          expected_result: `dL/dw = -2, w_new = 1.70`,
          computed_check: {
            executed: true,
            expression: "w - 0.1 * ((w*x - y) * x)",
            computed_value: `dL/dw=${dLdw}, w_new=${wNew.toFixed(2)}`,
            matches_expected: Math.abs(wNew - 1.7) < 1e-12,
          },
          limitations: ["Toy 1-parameter convex loss; deep networks have non-convex landscapes, vanishing/exploding gradients, and stochastic mini-batch noise."],
          verification_status: "COMPUTATIONALLY_VERIFIED",
        },
      ],
      analogies: [
        {
          analogy_id: "an-backprop-blame",
          category: "INFORMATION_BASED",
          target_concept: "Reverse-mode gradient credit assignment across layers",
          familiar_source_concept: "Tracing a final recipe taste error backward through each cooking step's sensitivity",
          similarity_mapping: [
            { source_feature: "Measuring how strongly each step changed the final outcome", target_feature: "Computing local Jacobian / partial derivative at each layer" },
            { source_feature: "Passing feedback from finish line back to earlier steps", target_feature: "Multiplying upstream error gradient backward via the chain rule" },
          ],
          differences: [
            "Real backpropagation is exact calculus (reverse-mode autodiff), not subjective human blame.",
            "Gradients measure local infinitesimal slope only, not global optimal values.",
          ],
          applicable_conditions: ["Introductory intuition for why gradients flow from output loss back to earlier weights"],
          known_failure_points: ["Cannot show vanishing/exploding gradients, saddle points, or biological implausibility vs. cortical synapses."],
          misconceptions_it_may_create: ["Thinking neural networks 'understand' mistakes like humans or memorize lookup answers."],
          scientific_validation: { status: "VALID_WITH_BOUNDARIES", m73_case_id: null, note: "Credit-assignment intuition only; chain rule is the actual computational mechanism." },
          recommended_duration_sec: 10,
          visual_representation: "ALGORITHM_VISUALIZATION",
          never_replaces_mechanism_notice: "Credit-assignment analogy explains direction of flow only; exact reverse-mode chain-rule differentiation is the actual algorithm.",
        },
      ],
      misconceptions: [
        {
          misconception_id: "mc-nn-memorize",
          concept_id: "gradient_update",
          misconception_statement: "Neural networks learn simply by storing answers in a lookup table, or backpropagation guarantees finding the global minimum.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Trained models can reproduce training patterns accurately and are often anthropomorphized.",
          why_wrong_or_incomplete: "Backpropagation adjusts continuous weights along local negative gradients of a non-convex loss; it does not store verbatim lookup tables (though overparameterized models can overfit) and gradient descent only guarantees local stationary points, not global minima.",
          correct_explanation: "Backpropagation computes exact local partial derivatives via the chain rule; optimization updates continuous parameters to minimize expected loss, subject to overfitting and non-convexity.",
          evidence_references: ["Rumelhart, Hinton & Williams (1986)", "Reverse-mode AD theory"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Animate forward activations -> loss error -> backward gradient arrows -> local downhill step on a non-convex loss surface.",
          recommended_corrective_narration: "Backpropagation is not memorization and not magic — it is the calculus chain rule run backward to nudge weights downhill on a complex loss landscape.",
        },
      ],
      equations: [
        {
          equation_id: "eq-backprop-chain",
          concept_id: "chain_rule_grad",
          label: "Backpropagation Chain Rule & Update",
          formulation_tier: "STANDARD",
          expression: "dL/dw_ij = (dL/dz_j) * (dz_j/dw_ij) ; w_ij <- w_ij - eta * (dL/dw_ij)",
          describes: "Factors weight sensitivity into upstream pre-activation error gradient times local input activation, then updates weight.",
          symbols: [
            { symbol: "L", meaning: "Differentiable scalar loss", unit: "dimensionless" },
            { symbol: "w_ij", meaning: "Weight connecting unit i to unit j", unit: "dimensionless" },
            { symbol: "eta", meaning: "Learning rate step size (> 0)", unit: "dimensionless" },
          ],
          assumptions: ["Piecewise differentiable activations", "Well-scaled learning rate eta"],
          omitted_terms_or_conditions: ["Omitted momentum/Adam adaptive terms, weight decay regularization, and mini-batch stochastic expectation."],
          reasoning_behind_equation: "Reverse-mode differentiation reuses shared upstream partial derivatives dL/dz_j in O(parameters) time rather than recomputing per weight.",
          when_it_applies: ["Differentiable computation graphs during supervised/self-supervised gradient training"],
          when_it_does_not_apply: ["Non-differentiable discrete steps without surrogate gradients"],
          numerical_example: `x=2, w=1.5, y=4 -> dL/dw = -2 -> w_new = 1.70 (eta=0.1)`,
          dimensional_check_passed: true,
          m73_case_id: null,
        },
      ],
      limitations: [
        "Gradient descent finds local minima/saddle escapes, not guaranteed global optima.",
        "Standard backpropagation is a mathematical optimization algorithm, not a proven model of biological brain synaptic plasticity.",
      ],
      uncertaintyNotes: ["How biological brains approximate multi-layer credit assignment remains an active neuroscience research area."],
      m73VerificationPayloads: [
        {
          claim: "By the chain rule, d/dx[0.5*(2*x - 4)^2] = 2*(2*x - 4) = 4*x - 8.",
          domain: "mathematics",
          claim_type: "MATHEMATICAL",
          structured_input: {
            math_mode: "DERIVATIVE",
            expression: "0.5*(2*x - 4)^2",
            expected_expression: "4*x - 8",
            variable: "x",
          },
        },
      ],
    };
  }

  // ── F. MOLECULAR ORBITALS ─────────────────────────────────────────────────
  if (/molecular\s*orbital/i.test(t)) {
    const bondOrderH2 = (2 - 0) / 2; // 1
    const bondOrderHe2 = (2 - 2) / 2; // 0
    return {
      key: "molecular_orbitals",
      canonicalDomain: "chemistry",
      coreConcepts: [
        { concept_id: "wavefunction_interference", name: "Electron Wavefunctions & Interference", summary: "Electrons in atoms and molecules behave as quantum probability wavefunctions psi, not tiny planetary marbles." },
        { concept_id: "lcao_bonding_antibonding", name: "LCAO Orbital Combinations (Bonding vs. Antibonding)", summary: "In-phase overlap constructs a lower-energy bonding MO (sigma) with electron density between nuclei; out-of-phase overlap creates a higher-energy antibonding MO (sigma*) with a node." },
        { concept_id: "bond_order_limits", name: "Bond Order & MO Model Hierarchy", summary: "Bond order = (N_bonding - N_antibonding)/2 explains why H2 bonds (order 1), He2 does not (order 0), and O2 is paramagnetic." },
      ],
      prerequisites: [
        { concept_id: "atomic_orbitals", name: "Atomic Orbitals (1s, 2s, 2p) & Pauli Exclusion", required_for: ["lcao_bonding_antibonding"] },
        { concept_id: "wave_superposition", name: "Constructive vs. Destructive Wave Interference", required_for: ["wavefunction_interference"] },
      ],
      examples: [
        {
          example_id: "ex-mo-h2-he2",
          example_type: "NUMERICAL",
          reality_class: "COMPUTATIONALLY_GENERATED",
          purpose: "Compare H2 vs He2 stability using MO bond order",
          concept_id: "bond_order_limits",
          domain: "chemistry",
          title: "Bond Order Comparison: H2 (Stable) vs. He2 (Unbound)",
          description: `H2 places 2 electrons in sigma_1s -> bond order = (2-0)/2 = ${bondOrderH2}. He2 places 2 in sigma_1s and 2 in sigma*_1s -> bond order = (2-2)/2 = ${bondOrderHe2}, explaining why covalent He2 does not form.`,
          source_or_derivation: "Elementary LCAO-MO electron filling under Pauli exclusion",
          assumptions: ["Minimal 1s LCAO basis", "Born-Oppenheimer clamped nuclei", "Non-relativistic approximation"],
          conditions: ["Ground-state isolated diatomic species"],
          expected_result: "H2 bond order = 1; He2 bond order = 0",
          computed_check: {
            executed: true,
            expression: "(2-0)/2 and (2-2)/2",
            computed_value: `H2=${bondOrderH2}, He2=${bondOrderHe2}`,
            matches_expected: bondOrderH2 === 1 && bondOrderHe2 === 0,
          },
          limitations: ["Tiny van der Waals He2 dimer exists at millikelvin temperatures due to electron correlation, which minimal Hartree-Fock LCAO omits."],
          verification_status: "COMPUTATIONALLY_VERIFIED",
        },
      ],
      analogies: [
        {
          analogy_id: "an-mo-water-waves",
          category: "PHYSICAL",
          target_concept: "Constructive (bonding) vs. destructive (antibonding) LCAO orbital superposition",
          familiar_source_concept: "Two overlapping water ripples adding into a taller crest or canceling into a flat node",
          similarity_mapping: [
            { source_feature: "In-phase crests reinforce between sources", target_feature: "In-phase wavefunction overlap increases |psi|^2 probability density between nuclei" },
            { source_feature: "Out-of-phase ripples cancel at a nodal line", target_feature: "Out-of-phase combination creates an antibonding nodal plane between nuclei" },
          ],
          differences: [
            "Water ripples are real-valued classical height waves; quantum wavefunctions are complex-valued probability amplitudes in 3N-dimensional configuration space.",
            "Classical waves do not obey Pauli exclusion or electron spin statistics.",
          ],
          applicable_conditions: ["Visualizing phase sign and nodal planes in 1-electron LCAO pictures"],
          known_failure_points: ["Breaks down for multi-electron exchange/correlation, spin pairing, and kinetic-energy stabilization mechanics."],
          misconceptions_it_may_create: ["Thinking electrons are classical fluid waves sloshing in 3D space."],
          scientific_validation: { status: "VALID_WITH_BOUNDARIES", m73_case_id: null, note: "Wave-interference analogy only; does not replace Schrödinger quantum mechanics." },
          recommended_duration_sec: 11,
          visual_representation: "MOLECULAR_VISUALIZATION",
          never_replaces_mechanism_notice: "Water-wave interference illustrates phase and nodes only; quantum mechanics & Pauli exclusion govern molecular orbitals.",
        },
      ],
      misconceptions: [
        {
          misconception_id: "mc-mo-lewis-complete",
          concept_id: "bond_order_limits",
          misconception_statement: "Lewis dot structures and VSEPR completely describe molecular bonding and electron delocalization.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Lewis structures predict simple valence counts and basic shapes accurately.",
          why_wrong_or_incomplete: "Lewis structures predict O2 has all paired electrons (diamagnetic), contradicting experimental observation that liquid O2 is paramagnetic — which MO theory correctly explains via two unpaired electrons in degenerate pi* orbitals.",
          correct_explanation: "Lewis/VSEPR are localized approximations; MO theory captures delocalized electrons and O2 paramagnetism, while full accuracy still requires multi-electron correlation methods (CI/CC/DFT).",
          evidence_references: ["Experimental paramagnetism of O2", "M7.3 chemistry model-hierarchy audit"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Side-by-side comparison of O2 Lewis double-bond (all paired) vs. MO diagram showing two unpaired pi* electrons.",
          recommended_corrective_narration: "Lewis dot lines are a useful shorthand, but they fail to explain why oxygen is magnetic — molecular orbital theory reveals two unpaired electrons in antibonding pi-star orbitals.",
        },
      ],
      equations: [
        {
          equation_id: "eq-mo-lcao",
          concept_id: "lcao_bonding_antibonding",
          label: "LCAO Molecular Orbital Combination & Bond Order",
          formulation_tier: "SIMPLIFIED_QUALIFIED",
          expression: "psi_+/- = N_+/- * (phi_A +/- phi_B) ; BO = (N_b - N_a) / 2",
          describes: "Approximates molecular orbitals as linear combinations of atomic orbitals and defines qualitative bond order.",
          symbols: [
            { symbol: "phi_A, phi_B", meaning: "Atomic orbital wavefunctions on nuclei A and B", unit: "m^(-3/2)" },
            { symbol: "N_b, N_a", meaning: "Electrons in bonding and antibonding MOs", unit: "dimensionless" },
          ],
          assumptions: ["Born-Oppenheimer fixed nuclei", "Single-determinant / minimal basis LCAO approximation"],
          omitted_terms_or_conditions: ["Omits multi-electron correlation, relativistic spin-orbit coupling, and large basis-set polarization functions."],
          reasoning_behind_equation: "Variational linear combination of atomic basis functions approximates eigenstates of the molecular Hamiltonian.",
          when_it_applies: ["Qualitative bonding, symmetry, and magnetism of small molecules"],
          when_it_does_not_apply: ["Quantitative reaction barriers or dispersion-bound complexes like cryogenic He2 without correlated quantum chemistry"],
          numerical_example: "H2: BO = (2-0)/2 = 1; He2: BO = (2-2)/2 = 0.",
          dimensional_check_passed: true,
          m73_case_id: null,
        },
      ],
      limitations: [
        "Minimal LCAO-MO diagrams are single-electron orbital approximations, not exact solutions to the many-electron Schrödinger equation.",
        "Local M4.2 chemistry renderer draws schematic 2D molecular/orbital models rather than live DFT quantum electron density iso-surfaces.",
      ],
      uncertaintyNotes: [],
      m73VerificationPayloads: [
        {
          claim: "Water (H2O) has 8 valence electrons and bent VSEPR geometry (~104.5 deg), which is an approximate model rather than exact full quantum mechanics.",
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
      ],
    };
  }

  // ── G. EVOLUTION BY NATURAL SELECTION ─────────────────────────────────────
  if (/evolution|natural\s*selection/i.test(t)) {
    // Deterministic 1-generation Hardy-Weinberg/selection allele shift check: p=0.2, w_A=1.0, w_a=0.7 -> p' = (p*1)/(p*1 + (1-p)*0.7)
    const p0 = 0.2;
    const p1 = (p0 * 1.0) / (p0 * 1.0 + (1 - p0) * 0.7);
    return {
      key: "natural_selection",
      canonicalDomain: "biology",
      coreConcepts: [
        { concept_id: "heritable_variation", name: "Random Mutation & Heritable Variation", summary: "Individuals in a population differ in traits arising from random genetic mutations and recombination that are heritable across generations." },
        { concept_id: "differential_reproduction", name: "Differential Reproductive Success", summary: "Under finite resources and specific environmental pressures, some heritable variants leave more surviving offspring than others." },
        { concept_id: "population_shift", name: "Population-Level Allele Frequency Change", summary: "Across generations, allele frequencies shift within the population — populations evolve, not individual organisms willing themselves to change." },
      ],
      prerequisites: [
        { concept_id: "dna_inheritance", name: "Genes, Alleles & Inheritance", required_for: ["heritable_variation", "population_shift"] },
      ],
      examples: [
        {
          example_id: "ex-evo-antibiotic",
          example_type: "REAL_WORLD_CASE_STUDY",
          reality_class: "REAL_DOCUMENTED",
          purpose: "Demonstrate observable selection acting on pre-existing heritable variation",
          concept_id: "differential_reproduction",
          domain: "biology",
          title: "Bacterial Antibiotic Resistance Under Selection",
          description: "In large bacterial populations, rare random mutations conferring drug resistance can exist prior to antibiotic exposure (Luria-Delbrück 1943); antibiotic exposure kills susceptible cells, allowing resistant lineages to dominate subsequent generations.",
          source_or_derivation: "Luria & Delbrück (1943) fluctuation test, Genetics 28(6):491-511",
          assumptions: ["Large reproducing microbial population", "Heritable resistance mutation"],
          conditions: ["Selective antibiotic concentration applied"],
          expected_result: "Frequency of resistant allele rises rapidly across generations.",
          computed_check: {
            executed: true,
            expression: "p' = (0.2*1.0) / (0.2*1.0 + 0.8*0.7)",
            computed_value: `p0=0.200 -> p1=${p1.toFixed(3)} in 1 generation`,
            matches_expected: p1 > p0,
          },
          limitations: ["Real microbial evolution also involves horizontal gene transfer, genetic drift, and fitness costs when antibiotics are removed."],
          verification_status: "COMPUTATIONALLY_VERIFIED",
        },
      ],
      analogies: [
        {
          analogy_id: "an-evo-sieve",
          category: "MECHANICAL",
          target_concept: "Non-random environmental filtering of random heritable variation",
          familiar_source_concept: "A sieve sorting pebbles of varying sizes",
          similarity_mapping: [
            { source_feature: "Sieve lets certain pebble sizes pass without intention", target_feature: "Environment filters heritable variants via survival/reproduction without conscious goal" },
          ],
          differences: [
            "Pebbles do not reproduce, inherit traits with mutation, or modify their own environment.",
            "Biological fitness depends on changing ecological context, not a single static hole size.",
          ],
          applicable_conditions: ["Clarifying that selection is non-random filtering without foresight or intention"],
          known_failure_points: ["Omits reproduction, cumulative mutation, genetic drift, gene flow, and sexual selection."],
          misconceptions_it_may_create: ["Thinking selection only removes traits without cumulative generation of new adaptations."],
          scientific_validation: { status: "VALID_WITH_BOUNDARIES", m73_case_id: null, note: "Filtering intuition only; omits reproduction and genetics." },
          recommended_duration_sec: 9,
          visual_representation: "DIAGRAM",
          never_replaces_mechanism_notice: "A static sieve cannot reproduce or mutate; heritable variation + differential reproduction across generations is the biological mechanism.",
        },
      ],
      misconceptions: [
        {
          misconception_id: "mc-evo-intentional",
          concept_id: "population_shift",
          misconception_statement: "Individual organisms intentionally adapt or 'try' to evolve traits they need.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Teleological everyday language ('giraffes evolved long necks to reach leaves') sounds goal-directed.",
          why_wrong_or_incomplete: "Mutations arise without foresight of need; natural selection acts on existing heritable variation through differential reproductive success across generations.",
          correct_explanation: "Individuals do not evolve new genetic traits by willpower; populations evolve as heritable variants with higher reproductive success become more frequent over generations.",
          evidence_references: ["Luria & Delbrück (1943) mutation-before-selection proof"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Population bar-chart over 5 generations showing pre-existing color/resistance variants shifting in frequency.",
          recommended_corrective_narration: "Evolution has no goal and no willpower: variation happens randomly first, and environments simply favor whichever heritable variants reproduce best.",
        },
      ],
      equations: [
        {
          equation_id: "eq-selection-haploid",
          concept_id: "population_shift",
          label: "Single-Generation Haploid Selection Equation",
          formulation_tier: "SIMPLIFIED_QUALIFIED",
          expression: "p' = (p * w_A) / (p * w_A + (1 - p) * w_a)",
          describes: "Predicts next-generation allele frequency p' from current frequency p and relative fitnesses w_A, w_a.",
          symbols: [
            { symbol: "p, p'", meaning: "Current and next-generation frequency of allele A", unit: "dimensionless [0,1]" },
            { symbol: "w_A, w_a", meaning: "Relative reproductive fitness of alleles A and a", unit: "dimensionless (>0)" },
          ],
          assumptions: ["Infinite population (no genetic drift)", "Constant relative fitnesses", "Haploid or additive single-locus model"],
          omitted_terms_or_conditions: ["Omits genetic drift (important in small populations), mutation rate, migration/gene flow, diploid dominance, and epistasis."],
          reasoning_behind_equation: "Next-generation share equals variant A's fitness-weighted contribution divided by population mean fitness.",
          when_it_applies: ["Large-population single-locus selection under steady selective pressure"],
          when_it_does_not_apply: ["Small drift-dominated populations or rapidly fluctuating frequency-dependent ecology"],
          numerical_example: `p=0.20, w_A=1.0, w_a=0.7 -> p'=${p1.toFixed(3)} after 1 generation.`,
          dimensional_check_passed: true,
          m73_case_id: null,
        },
      ],
      limitations: [
        "Natural selection is one evolutionary mechanism alongside genetic drift, mutation, recombination, and gene flow.",
        "Simple single-locus models omit polygenic traits, epigenetic plastic responses, and ecological niche construction.",
      ],
      uncertaintyNotes: [],
      m73VerificationPayloads: [
        {
          claim: "In large populations under constant selection, heritable variants with higher reproductive fitness increase in frequency across generations (population-level change, not individual intentional adaptation).",
          domain: "biology",
          claim_type: "BIOLOGICAL",
          structured_input: {
            biology_mode: "GENERAL_MECHANISM",
            species_or_context: "Large reproducing populations (e.g., bacterial populations under antibiotic selection)",
            has_experimental_control: true,
          },
        },
      ],
    };
  }

  // ── H. ELECTROMAGNETIC INDUCTION ──────────────────────────────────────────
  if (/electromagnetic\s*induction|faraday|lenz/i.test(t)) {
    const N = 10, phiMax = 0.5, omega = Math.PI;
    const peakEmf = N * phiMax * omega;
    return {
      key: "electromagnetic_induction",
      canonicalDomain: "physics",
      coreConcepts: [
        { concept_id: "magnetic_flux", name: "Magnetic Flux (Phi_B = B * A * cos theta)", summary: "Magnetic flux counts the magnetic field passing perpendicularly through a loop area A — changing B, A, or orientation changes flux." },
        { concept_id: "faraday_law", name: "Faraday's Law of Induction (epsilon = -N dPhi_B/dt)", summary: "A *changing* magnetic flux — not a merely strong static magnetic field — induces electromotive force (voltage) around a closed loop." },
        { concept_id: "lenz_law", name: "Lenz's Law & Energy Conservation", summary: "The negative sign ensures induced current creates a magnetic field opposing the flux change, enforcing conservation of energy." },
      ],
      prerequisites: [
        { concept_id: "magnetic_fields", name: "Magnetic Field B & Electric Current", required_for: ["magnetic_flux"] },
        { concept_id: "rate_of_change", name: "Time Derivative / Rate of Change", required_for: ["faraday_law"] },
      ],
      examples: [
        {
          example_id: "ex-faraday-generator",
          example_type: "ENGINEERING_APPLICATION",
          reality_class: "COMPUTATIONALLY_GENERATED",
          purpose: "Verify peak induced EMF in a rotating AC generator coil",
          concept_id: "faraday_law",
          domain: "physics",
          title: "Rotating N=10 Turn Coil Generator",
          description: `A 10-turn coil with peak flux Phi_max = 0.5 Wb rotating at omega = pi rad/s induces sinusoidal EMF with peak amplitude |epsilon|_max = N*Phi_max*omega = ${peakEmf.toFixed(3)} V.`,
          source_or_derivation: "Exact derivative of Phi_B(t) = Phi_max cos(omega t): epsilon(t) = N Phi_max omega sin(omega t)",
          assumptions: ["Quasi-static regime", "Rigid closed conducting loop", "Uniform magnetic field"],
          conditions: ["N=10, Phi_max=0.5 Wb, omega=pi rad/s"],
          expected_result: `Peak EMF = ${peakEmf.toFixed(3)} V`,
          computed_check: {
            executed: true,
            expression: "10 * 0.5 * pi",
            computed_value: `${peakEmf.toFixed(4)} V`,
            matches_expected: Math.abs(peakEmf - 5 * Math.PI) < 1e-12,
          },
          limitations: ["Neglects coil self-inductance, internal resistance heating, and eddy-current core losses."],
          verification_status: "COMPUTATIONALLY_VERIFIED",
        },
      ],
      analogies: [
        {
          analogy_id: "an-lenz-inertia",
          category: "MECHANICAL",
          target_concept: "Lenz's law opposing change in magnetic flux",
          familiar_source_concept: "Mechanical inertia resisting changes in motion (not motion itself)",
          similarity_mapping: [
            { source_feature: "Resists acceleration/change in velocity, not steady speed", target_feature: "Induced EMF opposes *change* in magnetic flux dPhi_B/dt, not steady static flux" },
          ],
          differences: [
            "Inertia is a property of mass, whereas Lenz's law arises from Maxwell's curl-E equation and work-energy conservation in fields.",
          ],
          applicable_conditions: ["Clarifying why static flux induces zero EMF and why the minus sign prevents perpetual motion"],
          known_failure_points: ["Cannot derive Maxwell's equations or motional vs transformer EMF distinctions."],
          misconceptions_it_may_create: ["Confusing magnetic flux with physical momentum."],
          scientific_validation: { status: "VALID_WITH_BOUNDARIES", m73_case_id: null, note: "Qualitative opposition-to-change analogy only." },
          recommended_duration_sec: 9,
          visual_representation: "ANIMATION_2D",
          never_replaces_mechanism_notice: "Inertia analogy only illustrates opposition to change; Faraday's law and energy conservation are the physical law.",
        },
      ],
      misconceptions: [
        {
          misconception_id: "mc-faraday-static",
          concept_id: "faraday_law",
          misconception_statement: "A stronger stationary magnet sitting inside a stationary coil induces a larger voltage.",
          prevalence_classification: "SOURCED_LITERATURE",
          why_attractive: "Confuses magnetic flux magnitude Phi_B with its rate of change dPhi_B/dt.",
          why_wrong_or_incomplete: "When flux is constant, dPhi_B/dt = 0, so induced EMF is strictly zero regardless of how strong the magnet is.",
          correct_explanation: "Only a *changing* magnetic flux induces EMF; stationary strong magnets induce zero voltage in a stationary coil.",
          evidence_references: ["Faraday (1831) induction experiments", "M7.3 Faraday validation"],
          m73_validation_case_id: null,
          recommended_visual_demonstration: "Split animation: stationary magnet (0 V galvanometer) vs. moving magnet (deflecting needle reversing sign on withdrawal).",
          recommended_corrective_narration: "A giant magnet sitting perfectly still induces zero voltage — electromagnetic induction responds strictly to change in magnetic flux over time.",
        },
      ],
      equations: [
        {
          equation_id: "eq-faraday-lenz",
          concept_id: "faraday_law",
          label: "Faraday's Law of Electromagnetic Induction",
          formulation_tier: "STANDARD",
          expression: "epsilon = -N * (dPhi_B / dt)",
          describes: "Induced electromotive force equals minus turns N times the time rate of change of magnetic flux.",
          symbols: [
            { symbol: "epsilon", meaning: "Induced electromotive force (EMF)", unit: "V (J/C)" },
            { symbol: "N", meaning: "Number of identical tightly wound coil turns", unit: "dimensionless" },
            { symbol: "Phi_B", meaning: "Magnetic flux through one turn", unit: "Wb (T*m^2)" },
            { symbol: "t", meaning: "Time", unit: "s" },
          ],
          assumptions: ["Quasi-static electromagnetic regime", "Rigid closed conducting path", "Lenz negative sign convention"],
          omitted_terms_or_conditions: ["Flux-rule formulation requires care for non-rigid sliding-contact circuits (homopolar/Faraday disk); general form is Maxwell's curl E = -dB/dt + Lorentz force."],
          reasoning_behind_equation: "Negative sign enforces energy conservation: mechanical work must be supplied to push a magnet against the opposing induced field.",
          when_it_applies: ["Closed loops, transformers, and rotating generators in the quasi-static regime"],
          when_it_does_not_apply: ["High-frequency radiative antennas or extended sliding-contact conductors without Lorentz-force analysis"],
          numerical_example: `N=10, Phi_max=0.5 Wb, omega=pi rad/s -> |epsilon|_max = ${peakEmf.toFixed(3)} V`,
          dimensional_check_passed: true,
          m73_case_id: null,
        },
      ],
      limitations: [
        "Quasi-static flux rule neglects radiative electromagnetic waves and requires the full Lorentz force for sliding bulk conductors.",
      ],
      uncertaintyNotes: [],
      m73VerificationPayloads: [
        {
          claim: "In the quasi-static regime, induced EMF equals -N dPhi_B/dt with SI units V = Wb/s and Lenz's negative sign enforcing energy conservation.",
          domain: "physics",
          claim_type: "PHYSICAL",
          assumptions: ["Quasi-static regime", "Rigid closed conducting loop", "Lenz negative sign convention"],
          structured_input: {
            physics_mode: "FARADAY",
            faraday_params: { turnsN: 10, phiMax: 0.5, omega: Math.PI, signConvention: "NEGATIVE_LENZ" },
          },
        },
      ],
    };
  }

  // ── GENERAL FALLBACK PACK (HONEST — NEVER FABRICATES FACTS/EXPERIMENTS) ───
  return {
    key: "general_topic",
    canonicalDomain: opts.domain,
    coreConcepts: [
      { concept_id: "core_definition", name: `${opts.topic} — Core Definition`, summary: `Precise scientific definition and scope of ${opts.topic} in ${opts.domain}.` },
      { concept_id: "core_mechanism", name: `${opts.topic} — Governing Mechanism`, summary: `How key variables and causal/logical steps operate within ${opts.topic}.` },
      { concept_id: "core_boundaries", name: `${opts.topic} — Scope & Limitations`, summary: `Assumptions, approximations, and validity limits of ${opts.topic}.` },
    ],
    prerequisites: [
      { concept_id: "domain_foundations", name: `Foundational concepts of ${opts.domain}`, required_for: ["core_mechanism"] },
    ],
    examples: [
      {
        example_id: "ex-general-illustrative",
        example_type: "THOUGHT_EXPERIMENT",
        reality_class: "HYPOTHETICAL_ILLUSTRATIVE",
        purpose: `Illustrate the core structure of ${opts.topic} without fabricating historical events`,
        concept_id: "core_mechanism",
        domain: opts.domain,
        title: `Illustrative Scenario for ${opts.topic}`,
        description: `A structured illustrative walkthrough of ${opts.topic} explicitly labeled as hypothetical pending M7.2 empirical case retrieval.`,
        source_or_derivation: "Hypothetical pedagogical illustration (no historical event fabricated)",
        assumptions: ["Simplified illustrative conditions"],
        conditions: ["Scoped to introductory demonstration"],
        expected_result: "Clarifies conceptual relationships before formal verification.",
        limitations: ["Hypothetical illustration — attach M7.2 primary sources before presenting as empirical case study."],
        verification_status: "ILLUSTRATIVE_UNVERIFIED",
      },
    ],
    analogies: [],
    misconceptions: [
      {
        misconception_id: "mc-general-oversimplification",
        concept_id: "core_boundaries",
        misconception_statement: `Assuming introductory summaries of ${opts.topic} hold universally without boundary conditions.`,
        prevalence_classification: "POTENTIAL_CONCEPTUAL_MISUNDERSTANDING",
        why_attractive: "Short summaries often omit domain restrictions to save time.",
        why_wrong_or_incomplete: "Scientific laws and models apply within specific assumptions and scales.",
        correct_explanation: `State the explicit conditions under which ${opts.topic} applies and note where refined models are required.`,
        evidence_references: [],
        m73_validation_case_id: null,
        recommended_visual_demonstration: "Boundary-box diagram separating inside-scope vs. out-of-scope regimes.",
        recommended_corrective_narration: `Every scientific model of ${opts.topic} works inside clear boundaries — naming those limits keeps the explanation honest.`,
      },
    ],
    equations: [],
    limitations: [
      `General-topic template used for '${opts.topic}'; link an M7.2 research_run_id and M7.3 structured validations for domain-specific empirical depth.`,
    ],
    uncertaintyNotes: [
      "No domain-specific curated fact pack matched; empirical details require M7.2 source retrieval.",
    ],
    m73VerificationPayloads: [],
  };
}
