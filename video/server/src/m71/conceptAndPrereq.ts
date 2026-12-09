/**
 * M7.1 Phases E & F — Concept Decomposition Engine & Prerequisite Knowledge Graph
 *
 * - Decomposes any topic into structured concepts with canonical identities, aliases,
 *   examples, non-examples, misconceptions, and 12 typed relationships.
 * - Prevents accidental homonym merging (e.g., thermodynamic entropy vs Shannon entropy
 *   are kept DISTINCT even though both contain the word "entropy").
 * - Builds a deterministic prerequisite DAG with DFS cycle detection, topological order,
 *   missing prerequisites, required vs. optional edges, prerequisite depth, independent
 *   concepts, and formal-derivation flags.
 */

import type {
  ConceptDecompositionResult,
  ConceptRelationshipEdge,
  DecomposedConcept,
  DomainClassificationResult,
  M71AbstractionLevel,
  M71ComplexityCategory,
  PrerequisiteEdge,
  PrerequisiteGraph,
} from "./types.js";

interface ConceptTemplateSeed {
  concept_id: string;
  canonical_name: string;
  aliases: string[];
  definition: string;
  domain: string;
  subdomain: string;
  abstraction_level: M71AbstractionLevel;
  complexity: M71ComplexityCategory;
  prerequisites: Array<{ id: string; strength: "REQUIRED" | "OPTIONAL"; basis: string; uncertain?: boolean }>;
  relations: Array<{ to: string; type: ConceptRelationshipEdge["relation_type"]; basis: string; uncertain?: boolean }>;
  misconceptions: string[];
  examples: string[];
  non_examples: string[];
  notation: string[];
  validation_requirements: string[];
  requires_formal_derivation: boolean;
  can_explain_independently: boolean;
  triggers: string[];
}

/**
 * Extensible canonical concept ontology seeds (structured knowledge primitives across
 * STEM & interdisciplinary domains — NOT topic-specific prompt templates; new concepts
 * can be registered dynamically via `registerCanonicalConceptSeed()`).
 */
const BUILTIN_CONCEPT_SEEDS: ConceptTemplateSeed[] = [
  // ── Mathematics: Fourier Series & Signal Analysis ─────────────────────────
  {
    concept_id: "math.periodic_function",
    canonical_name: "Periodic Function",
    aliases: ["periodic wave", "periodic signal"],
    definition: "A function f(t) satisfying f(t + T) = f(t) for a fundamental period T > 0.",
    domain: "mathematics",
    subdomain: "fourier_analysis",
    abstraction_level: "SEMI_ABSTRACT",
    complexity: "LOW",
    prerequisites: [],
    relations: [],
    misconceptions: ["Assuming every bounded oscillatory function is strictly periodic."],
    examples: ["sin(ωt)", "square wave with period T"],
    non_examples: ["e^{-t} sin(t) (damped, non-periodic)", "t²"],
    notation: ["f(t + T) = f(t)", "ω₀ = 2π/T"],
    validation_requirements: ["verify_fundamental_period_T_positive"],
    requires_formal_derivation: false,
    can_explain_independently: true,
    triggers: ["fourier", "signal reconstruction", "periodic", "harmonic"],
  },
  {
    concept_id: "math.orthogonality_sinusoids",
    canonical_name: "Orthogonality of Sinusoids",
    aliases: ["orthogonal basis", "orthogonal trigonometric functions"],
    definition: "Distinct harmonic sines and cosines have zero inner product over one period, enabling independent coefficient projection.",
    domain: "mathematics",
    subdomain: "fourier_analysis",
    abstraction_level: "ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [
      { id: "math.periodic_function", strength: "REQUIRED", basis: "Inner product is integrated over one fundamental period T." },
    ],
    relations: [
      { to: "math.periodic_function", type: "DEPENDS_ON", basis: "Requires periodic interval [0, T]." },
    ],
    misconceptions: ["Thinking Fourier coefficients interfere with one another when higher harmonics are added."],
    examples: ["∫₀^{2π} sin(mt)cos(nt)dt = 0"],
    non_examples: ["{1, x, x²} on [-1,1] without Gram-Schmidt orthogonalization"],
    notation: ["⟨f, g⟩ = ∫ f(t)g(t)dt"],
    validation_requirements: ["verify_inner_product_identities"],
    requires_formal_derivation: true,
    can_explain_independently: false,
    triggers: ["fourier", "harmonic", "orthogonal"],
  },
  {
    concept_id: "math.fourier_series",
    canonical_name: "Fourier Series Expansion",
    aliases: ["trigonometric series", "harmonic decomposition"],
    definition: "Representation of a periodic function as a weighted sum of harmonically related sine and cosine waves.",
    domain: "mathematics",
    subdomain: "fourier_analysis",
    abstraction_level: "ABSTRACT",
    complexity: "HIGH",
    prerequisites: [
      { id: "math.periodic_function", strength: "REQUIRED", basis: "Fourier series applies to periodic functions (or finite-interval extensions)." },
      { id: "math.orthogonality_sinusoids", strength: "REQUIRED", basis: "Orthogonality yields explicit integral formulas for a_n, b_n." },
    ],
    relations: [
      { to: "math.periodic_function", type: "REPRESENTS", basis: "Decomposes periodic signals into harmonic components." },
      { to: "math.orthogonality_sinusoids", type: "GOVERNED_BY", basis: "Coefficient extraction relies on basis orthogonality." },
    ],
    misconceptions: ["Assuming finite partial sums converge uniformly at jump discontinuities (ignoring Gibbs phenomenon)."],
    examples: ["Square wave approximated by odd harmonics sin(t) + (1/3)sin(3t) + ..."],
    non_examples: ["Non-periodic transient signal on (-∞, ∞) — requires Fourier Transform instead"],
    notation: ["f(t) ~ a₀/2 + Σ [a_n cos(nω₀t) + b_n sin(nω₀t)]"],
    validation_requirements: ["verify_dirichlet_convergence_conditions", "distinguish_pointwise_vs_L2_convergence"],
    requires_formal_derivation: true,
    can_explain_independently: false,
    triggers: ["fourier", "signal reconstruction"],
  },
  {
    concept_id: "eng.signal_reconstruction",
    canonical_name: "Signal Reconstruction & Gibbs Phenomenon",
    aliases: ["harmonic synthesis", "partial sum reconstruction"],
    definition: "Reconstructing a time-domain signal from truncated frequency components, exhibiting ~9% overshoot near jump discontinuities.",
    domain: "engineering",
    subdomain: "signal_processing",
    abstraction_level: "SEMI_ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [
      { id: "math.fourier_series", strength: "REQUIRED", basis: "Synthesis sums the computed harmonic coefficients." },
    ],
    relations: [
      { to: "math.fourier_series", type: "DEPENDS_ON", basis: "Uses partial sums S_N(t) of Fourier coefficients." },
    ],
    misconceptions: ["Believing adding more harmonics eliminates the peak overshoot height of Gibbs ringing (the width narrows, peak ~9% remains)."],
    examples: ["Truncated N=1, 5, 25 harmonic reconstruction of a square wave"],
    non_examples: ["Lossless bit-exact string decoding"],
    notation: ["S_N(t) = Σ_{|n|≤N} c_n e^{inω₀t}"],
    validation_requirements: ["verify_gibbs_overshoot_description_accuracy"],
    requires_formal_derivation: false,
    can_explain_independently: false,
    triggers: ["signal reconstruction", "fourier"],
  },

  // ── Physics: Spacetime Curvature & General Relativity ─────────────────────
  {
    concept_id: "phys.equivalence_principle",
    canonical_name: "Equivalence Principle",
    aliases: ["Einstein equivalence principle", "local inertial frame"],
    definition: "Locally, the effects of uniform gravitational acceleration are indistinguishable from uniform acceleration in flat spacetime.",
    domain: "physics",
    subdomain: "relativity",
    abstraction_level: "ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [],
    relations: [],
    misconceptions: ["Assuming equivalence holds globally across large regions where tidal forces are measurable."],
    examples: ["Free-falling elevator experiencing local weightlessness"],
    non_examples: ["Global orbital mechanics ignoring tidal gradients"],
    notation: ["m_inertial = m_gravitational"],
    validation_requirements: ["state_locality_condition_tidal_forces"],
    requires_formal_derivation: false,
    can_explain_independently: true,
    triggers: ["spacetime", "general relativity", "curvature", "gravity"],
  },
  {
    concept_id: "math.riemannian_metric",
    canonical_name: "Spacetime Metric & Geodesics",
    aliases: ["metric tensor", "curved manifold geodesic"],
    definition: "A pseudo-Riemannian metric g_μν defines spacetime intervals; free-falling objects follow extremal-proper-time geodesics.",
    domain: "mathematics",
    subdomain: "differential_geometry",
    abstraction_level: "HIGHLY_FORMAL",
    complexity: "VERY_HIGH",
    prerequisites: [
      { id: "phys.equivalence_principle", strength: "REQUIRED", basis: "Local flatness motivates modeling spacetime as a Lorentzian manifold." },
    ],
    relations: [
      { to: "phys.equivalence_principle", type: "GENERALIZES", basis: "Extends local Minkowski frames to curved spacetime." },
    ],
    misconceptions: ["Thinking geodesics are only spatial curves rather than paths through 4D spacetime."],
    examples: ["Planetary orbit as a timelike geodesic in Schwarzschild spacetime"],
    non_examples: ["Accelerated rocket trajectory under thrust"],
    notation: ["ds² = g_μν dx^μ dx^ν"],
    validation_requirements: ["label_2d_rubber_sheet_as_schematic_analogy_only"],
    requires_formal_derivation: true,
    can_explain_independently: false,
    triggers: ["spacetime", "general relativity", "curvature"],
  },
  {
    concept_id: "phys.spacetime_curvature",
    canonical_name: "Spacetime Curvature (Einstein Field Equations)",
    aliases: ["general relativity gravity", "einstein curvature"],
    definition: "Mass-energy and momentum (stress-energy tensor T_μν) determine spacetime curvature (Einstein tensor G_μν), which guides geodesic motion.",
    domain: "physics",
    subdomain: "relativity",
    abstraction_level: "HIGHLY_FORMAL",
    complexity: "VERY_HIGH",
    prerequisites: [
      { id: "phys.equivalence_principle", strength: "REQUIRED", basis: "Motivates geometric formulation of gravity." },
      { id: "math.riemannian_metric", strength: "REQUIRED", basis: "Curvature tensors are constructed from the metric g_μν." },
    ],
    relations: [
      { to: "math.riemannian_metric", type: "GOVERNED_BY", basis: "Einstein tensor is built from metric derivatives." },
    ],
    misconceptions: [
      "Treating the 2D rubber-sheet depression as literally caused by downward gravity (circular analogy).",
      "Ignoring that time-component curvature (g_00) dominates weak-field Newtonian gravity.",
    ],
    examples: ["Gravitational lensing of starlight around a massive galaxy", "GPS relativistic time dilation"],
    non_examples: ["Electrostatic Coulomb attraction"],
    notation: ["G_μν + Λg_μν = (8πG/c⁴) T_μν"],
    validation_requirements: ["explicitly_disclose_2d_embedding_analogy_limits", "verify_constants_G_c"],
    requires_formal_derivation: true,
    can_explain_independently: false,
    triggers: ["spacetime", "general relativity", "curvature"],
  },

  // ── Biology: Photosynthesis & Cellular Energy Conversion ──────────────────
  {
    concept_id: "bio.chloroplast_structure",
    canonical_name: "Chloroplast & Thylakoid Compartmentalization",
    aliases: ["chloroplast", "thylakoid membrane", "stroma"],
    definition: "Organelle containing stacked thylakoid membranes (light reactions) surrounded by aqueous stroma (Calvin cycle).",
    domain: "biology",
    subdomain: "cell_biology",
    abstraction_level: "CONCRETE",
    complexity: "LOW",
    prerequisites: [],
    relations: [],
    misconceptions: ["Assuming photosynthesis occurs inside mitochondria."],
    examples: ["Mesophyll plant cell chloroplasts"],
    non_examples: ["Animal cells (lack chloroplasts)"],
    notation: ["Thylakoid lumen vs Stroma"],
    validation_requirements: ["label_schematic_organelle_scale"],
    requires_formal_derivation: false,
    can_explain_independently: true,
    triggers: ["photosynthesis", "cellular energy"],
  },
  {
    concept_id: "bio.light_dependent_reactions",
    canonical_name: "Light-Dependent Reactions & Chemiosmosis",
    aliases: ["photophosphorylation", "photosystem II and I"],
    definition: "Chlorophyll absorbs photons, splits H₂O releasing O₂, pumps protons across the thylakoid membrane, and synthesizes ATP and NADPH.",
    domain: "biology",
    subdomain: "bioenergetics",
    abstraction_level: "SEMI_ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [
      { id: "bio.chloroplast_structure", strength: "REQUIRED", basis: "Proton gradient requires intact thylakoid membrane." },
    ],
    relations: [
      { to: "bio.chloroplast_structure", type: "PART_OF", basis: "Occurs on the thylakoid membrane." },
    ],
    misconceptions: ["Thinking the O₂ released in photosynthesis comes from CO₂ rather than photolysis of H₂O."],
    examples: ["ATP synthase driven by proton-motive force"],
    non_examples: ["Fermentation (anaerobic, light-independent)"],
    notation: ["2H₂O + light → O₂ + 4H⁺ + 4e⁻", "ADP + P_i → ATP"],
    validation_requirements: ["verify_O2_origin_from_H2O_not_CO2"],
    requires_formal_derivation: false,
    can_explain_independently: false,
    triggers: ["photosynthesis", "cellular energy"],
  },
  {
    concept_id: "bio.calvin_cycle",
    canonical_name: "Calvin Cycle (Carbon Fixation)",
    aliases: ["light-independent reactions", "carbon fixation"],
    definition: "Enzymatic cycle in the stroma using ATP and NADPH (via RuBisCO) to fix CO₂ into triose phosphate sugars.",
    domain: "biology",
    subdomain: "bioenergetics",
    abstraction_level: "SEMI_ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [
      { id: "bio.light_dependent_reactions", strength: "REQUIRED", basis: "Consumes ATP and NADPH generated by light reactions." },
    ],
    relations: [
      { to: "bio.light_dependent_reactions", type: "DEPENDS_ON", basis: "Driven by ATP and NADPH supply." },
    ],
    misconceptions: ["Thinking the 'dark reactions' only occur at night (they occur in daylight whenever ATP/NADPH are available)."],
    examples: ["Fixation of CO₂ onto RuBP catalyzed by RuBisCO"],
    non_examples: ["Krebs/citric acid cycle (catabolic oxidation)"],
    notation: ["6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂"],
    validation_requirements: ["verify_overall_stoichiometric_balance"],
    requires_formal_derivation: false,
    can_explain_independently: false,
    triggers: ["photosynthesis", "cellular energy"],
  },

  // ── Chemistry: Molecular Orbitals & Chemical Bonding ──────────────────────
  {
    concept_id: "chem.atomic_orbitals",
    canonical_name: "Atomic Orbitals & Quantum Wavefunctions",
    aliases: ["atomic orbital", "s and p orbitals", "electron probability cloud"],
    definition: "Solutions ψ(r,θ,φ) of the atomic Schrödinger equation defining spatial probability distributions |ψ|² of electrons.",
    domain: "chemistry",
    subdomain: "quantum_chemistry",
    abstraction_level: "ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [],
    relations: [],
    misconceptions: ["Picturing orbitals as hard circular planet-like tracks rather than probability density distributions."],
    examples: ["1s spherical orbital, 2p dumbbell orbitals"],
    non_examples: ["Classical Bohr circular rings"],
    notation: ["ψ(r,θ,φ)", "|ψ|²", "n, l, m_l"],
    validation_requirements: ["distinguish_probability_density_from_classical_path"],
    requires_formal_derivation: false,
    can_explain_independently: true,
    triggers: ["molecular orbital", "chemical bonding", "orbital", "covalent"],
  },
  {
    concept_id: "chem.lcao_molecular_orbitals",
    canonical_name: "Linear Combination of Atomic Orbitals (MO Theory)",
    aliases: ["molecular orbitals", "bonding and antibonding orbitals", "sigma and pi orbitals"],
    definition: "Constructive and destructive wave interference of atomic orbitals produces lower-energy bonding (σ, π) and higher-energy antibonding (σ*, π*) molecular orbitals.",
    domain: "chemistry",
    subdomain: "chemical_bonding",
    abstraction_level: "ABSTRACT",
    complexity: "HIGH",
    prerequisites: [
      { id: "chem.atomic_orbitals", strength: "REQUIRED", basis: "Molecular orbitals are formed by superposing atomic wavefunctions." },
    ],
    relations: [
      { to: "chem.atomic_orbitals", type: "TRANSFORMS_INTO", basis: "Superposition of atomic wavefunctions creates delocalized MOs." },
    ],
    misconceptions: ["Thinking covalent bonds are tiny physical sticks rather than regions of constructive electron probability lowering total energy."],
    examples: ["H₂ σ₁s bonding orbital (bond order = 1)", "O₂ paramagnetic unpaired electrons in π* orbitals"],
    non_examples: ["Purely classical electrostatic point charges without Pauli exclusion"],
    notation: ["ψ_± = c_A ψ_A ± c_B ψ_B", "Bond Order = ½(N_b - N_a)"],
    validation_requirements: ["verify_bond_order_formula", "verify_pauli_exclusion_and_hund_rule"],
    requires_formal_derivation: true,
    can_explain_independently: false,
    triggers: ["molecular orbital", "chemical bonding", "orbital"],
  },

  // ── Computer Science / AI: Neural Network Backpropagation ─────────────────
  {
    concept_id: "math.calculus_derivatives",
    canonical_name: "Calculus & Single-Variable Derivatives",
    aliases: ["derivatives", "differentiation", "calculus"],
    definition: "Measures instantaneous rate of change df/dx of a smooth function with respect to an input variable.",
    domain: "mathematics",
    subdomain: "calculus",
    abstraction_level: "SEMI_ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [],
    relations: [],
    misconceptions: ["Confusing the derivative (instantaneous slope at a point) with the average rate of change over a wide interval."],
    examples: ["d/dx (x²) = 2x"],
    non_examples: ["Discrete step jump without limit"],
    notation: ["df/dx = lim_{h→0} (f(x+h)-f(x))/h"],
    validation_requirements: ["verify_differentiability_domain"],
    requires_formal_derivation: true,
    can_explain_independently: true,
    triggers: ["backpropagation", "gradient descent", "partial derivative"],
  },
  {
    concept_id: "math.partial_derivatives_chain_rule",
    canonical_name: "Partial Derivatives & Multivariable Chain Rule",
    aliases: ["chain rule", "partial derivative", "gradient"],
    definition: "Computes how a composite scalar loss L changes with respect to intermediate parameters by multiplying local Jacobian/derivative factors.",
    domain: "mathematics",
    subdomain: "calculus",
    abstraction_level: "ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [
      { id: "math.calculus_derivatives", strength: "REQUIRED", basis: "Partial derivatives generalize single-variable differentiation to multivariable loss surfaces." },
    ],
    relations: [],
    misconceptions: ["Confusing partial derivative ∂L/∂w with total derivative when multiple paths depend on w."],
    examples: ["∂L/∂w = (∂L/∂ŷ)(∂ŷ/∂z)(∂z/∂w)"],
    non_examples: ["Finite-difference black-box guessing"],
    notation: ["∇_θ L", "∂L/∂w_ij"],
    validation_requirements: ["verify_chain_rule_factor_ordering"],
    requires_formal_derivation: true,
    can_explain_independently: true,
    triggers: ["backpropagation", "neural network", "gradient descent"],
  },
  {
    concept_id: "ai.forward_pass_loss",
    canonical_name: "Neural Forward Pass & Loss Function",
    aliases: ["forward propagation", "objective function", "loss"],
    definition: "Computes layered affine transforms and nonlinear activations to produce prediction ŷ, then evaluates scalar error L(y, ŷ).",
    domain: "artificial_intelligence",
    subdomain: "neural_networks",
    abstraction_level: "SEMI_ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [],
    relations: [],
    misconceptions: ["Thinking a neural network without nonlinear activations can approximate arbitrary nonlinear functions (linear layers collapse to one matrix)."],
    examples: ["z = Wx + b, a = ReLU(z), L = ½(y - ŷ)²"],
    non_examples: ["Hardcoded rule-based lookup table"],
    notation: ["a^{(l)} = σ(W^{(l)} a^{(l-1)} + b^{(l)})"],
    validation_requirements: ["verify_activation_nonlinearity_requirement"],
    requires_formal_derivation: false,
    can_explain_independently: true,
    triggers: ["backpropagation", "neural network"],
  },
  {
    concept_id: "ai.backpropagation",
    canonical_name: "Backpropagation (Reverse-Mode Automatic Differentiation)",
    aliases: ["backprop", "error backpropagation"],
    definition: "Efficiently computes exact gradients ∂L/∂W for every weight in one backward pass through the computational graph by reusing cached forward activations.",
    domain: "computer_science",
    subdomain: "machine_learning_systems",
    abstraction_level: "ABSTRACT",
    complexity: "HIGH",
    prerequisites: [
      { id: "math.partial_derivatives_chain_rule", strength: "REQUIRED", basis: "Backprop is reverse-mode application of the multivariable chain rule." },
      { id: "ai.forward_pass_loss", strength: "REQUIRED", basis: "Requires forward activations and scalar loss to differentiate." },
    ],
    relations: [
      { to: "math.partial_derivatives_chain_rule", type: "GOVERNED_BY", basis: "Applies chain rule from output layer back to input weights." },
      { to: "ai.forward_pass_loss", type: "DEPENDS_ON", basis: "Differentiates the forward computational graph." },
    ],
    misconceptions: [
      "Confusing backpropagation (gradient computation) with gradient descent (parameter update step).",
      "Assuming biological brains literally implement exact weight-transport backpropagation.",
    ],
    examples: ["Computing δ^{(l)} = ((W^{(l+1)})^T δ^{(l+1)}) ⊙ σ'(z^{(l)})"],
    non_examples: ["Numerical finite-difference perturbation per weight (O(P) slower)"],
    notation: ["∂L/∂W^{(l)} = δ^{(l)} (a^{(l-1)})^T"],
    validation_requirements: ["distinguish_backprop_from_optimizer", "verify_gradient_signs"],
    requires_formal_derivation: true,
    can_explain_independently: false,
    triggers: ["backpropagation", "neural network"],
  },
  {
    concept_id: "ai.gradient_descent",
    canonical_name: "Gradient Descent Parameter Update",
    aliases: ["sgd", "optimization step"],
    definition: "Iteratively updates model weights opposite to the loss gradient scaled by learning rate η to reduce objective error.",
    domain: "artificial_intelligence",
    subdomain: "optimization",
    abstraction_level: "SEMI_ABSTRACT",
    complexity: "MEDIUM",
    prerequisites: [
      { id: "ai.backpropagation", strength: "REQUIRED", basis: "Uses gradients computed by backpropagation." },
    ],
    relations: [
      { to: "ai.backpropagation", type: "DEPENDS_ON", basis: "Consumes ∇_θ L to update θ." },
    ],
    misconceptions: ["Assuming gradient descent is guaranteed to find the global minimum of non-convex deep networks."],
    examples: ["θ_{t+1} = θ_t - η ∇_θ L"],
    non_examples: ["Exhaustive brute-force grid search"],
    notation: ["θ ← θ - η ∇_θ L"],
    validation_requirements: ["note_non_convexity_local_minima_saddle_points"],
    requires_formal_derivation: false,
    can_explain_independently: false,
    triggers: ["backpropagation", "gradient descent", "neural network"],
  },

  // ── Interdisciplinary: Information Theory, Entropy & Biological Systems ───
  {
    concept_id: "info.shannon_entropy",
    canonical_name: "Shannon Information Entropy",
    aliases: ["information entropy", "shannon uncertainty"],
    definition: "Measures average expected uncertainty (in bits) of a discrete random variable X: H(X) = -Σ p(x) log₂ p(x).",
    domain: "mathematics",
    subdomain: "probability_statistics",
    abstraction_level: "ABSTRACT",
    complexity: "HIGH",
    prerequisites: [],
    relations: [
      { to: "phys.thermodynamic_entropy", type: "CONTRASTS_WITH", basis: "Distinct mathematical quantity from physical Boltzmann entropy despite shared logarithmic form." },
    ],
    misconceptions: [
      "Equating Shannon information entropy directly with thermodynamic physical entropy without specifying microstate/energy coupling (Landauer limit).",
    ],
    examples: ["Fair coin H = 1 bit; biased coin (p=0.99) H ≈ 0.08 bits"],
    non_examples: ["Semantic meaning or truth value of a message (Shannon entropy ignores semantics)"],
    notation: ["H(X) = -Σ p(x) log₂ p(x)", "I(X;Y) = H(X) - H(X|Y)"],
    validation_requirements: ["verify_log_base_units_bits_vs_nats", "explicitly_separate_from_semantic_meaning"],
    requires_formal_derivation: true,
    can_explain_independently: true,
    triggers: ["information theory", "entropy", "biological systems"],
  },
  {
    concept_id: "phys.thermodynamic_entropy",
    canonical_name: "Thermodynamic & Statistical Entropy",
    aliases: ["boltzmann entropy", "physical entropy"],
    definition: "Physical state function S = k_B ln Ω quantifying accessible microstates; total entropy of an isolated system does not decrease (Second Law).",
    domain: "physics",
    subdomain: "thermodynamics",
    abstraction_level: "ABSTRACT",
    complexity: "HIGH",
    prerequisites: [],
    relations: [
      { to: "info.shannon_entropy", type: "CONTRASTS_WITH", basis: "Carries physical units (J/K) via Boltzmann constant k_B." },
    ],
    misconceptions: [
      "Believing living organisms violate the Second Law of Thermodynamics (living cells are OPEN systems that export heat/entropy to their environment).",
    ],
    examples: ["Heat flow from hot to cold reservoir; Landauer erasure dissipation ≥ k_B T ln 2"],
    non_examples: ["Informal subjective messiness of a desk"],
    notation: ["S = k_B ln Ω", "ΔS_universe ≥ 0", "E_erase ≥ k_B T ln 2"],
    validation_requirements: ["distinguish_open_vs_isolated_systems", "verify_units_J_per_K"],
    requires_formal_derivation: true,
    can_explain_independently: true,
    triggers: ["entropy", "information theory", "biological systems", "thermodynamics"],
  },
  {
    concept_id: "bio.open_system_information",
    canonical_name: "Biological Information Processing in Open Thermodynamic Systems",
    aliases: ["genetic information channel", "cellular open-system order"],
    definition: "Living cells maintain low internal entropy by consuming free energy (ATP/light) and exporting heat, while storing and transmitting heritable information via DNA/RNA/protein signaling channels.",
    domain: "interdisciplinary",
    subdomain: "information_biology",
    abstraction_level: "ABSTRACT",
    complexity: "VERY_HIGH",
    prerequisites: [
      { id: "info.shannon_entropy", strength: "REQUIRED", basis: "Mutual information quantifies fidelity of genetic and cellular signaling channels." },
      { id: "phys.thermodynamic_entropy", strength: "REQUIRED", basis: "Open-system non-equilibrium thermodynamics explains local order without violating the Second Law." },
    ],
    relations: [
      { to: "info.shannon_entropy", type: "MEASURED_BY", basis: "Channel capacity and mutual information quantify signaling fidelity." },
      { to: "phys.thermodynamic_entropy", type: "GOVERNED_BY", basis: "Free-energy dissipation pays the thermodynamic cost of biological order and proofreading." },
    ],
    misconceptions: [
      "Assuming biological evolution contradicts the Second Law of Thermodynamics.",
      "Overclaiming that Shannon bits capture biological fitness or functional semantics directly.",
    ],
    examples: ["Kinetic proofreading in DNA replication/translation", "Chemotaxis sensory mutual information"],
    non_examples: ["Isolated equilibrium ideal gas box"],
    notation: ["I(Signal; Response)", "ΔG = ΔH - TΔS"],
    validation_requirements: ["preserve_open_system_distinction", "avoid_unsupported_teleological_claims"],
    requires_formal_derivation: false,
    can_explain_independently: false,
    triggers: ["information theory", "entropy", "biological systems"],
  },
  {
    concept_id: "info.mutual_information",
    canonical_name: "Mutual Information & Channel Fidelity",
    aliases: ["channel capacity", "mutual information"],
    definition: "Measures reduction in uncertainty about one random variable given another: I(X;Y) = H(X) - H(X|Y), quantifying transmission fidelity in noisy biochemical or communication channels.",
    domain: "mathematics",
    subdomain: "information_theory",
    abstraction_level: "ABSTRACT",
    complexity: "HIGH",
    prerequisites: [
      { id: "info.shannon_entropy", strength: "REQUIRED", basis: "Mutual information is defined directly as a difference of Shannon entropies." },
    ],
    relations: [
      { to: "bio.open_system_information", type: "MEASURED_BY", basis: "Quantifies sensory and genetic signaling fidelity in biological systems." },
    ],
    misconceptions: ["Assuming mutual information implies directional causation (I(X;Y) is symmetric)."],
    examples: ["Gene regulatory input-output fidelity in bits"],
    non_examples: ["Linear Pearson correlation (misses nonlinear statistical dependence)"],
    notation: ["I(X;Y) = H(X) - H(X|Y) ≥ 0"],
    validation_requirements: ["verify_non_negativity_and_symmetry"],
    requires_formal_derivation: true,
    can_explain_independently: false,
    triggers: ["information theory", "entropy", "biological systems"],
  },
];

const CUSTOM_CONCEPTS: ConceptTemplateSeed[] = [];

export function registerCanonicalConceptSeed(seed: ConceptTemplateSeed): void {
  CUSTOM_CONCEPTS.push(seed);
}

/**
 * Resolve concept terms strictly by canonical ID or explicit alias — NEVER merging
 * distinct homonyms (e.g. "entropy" in physics vs "entropy" in information theory).
 */
export function decomposeTopicConcepts(
  topic: string,
  domainResult: DomainClassificationResult
): ConceptDecompositionResult {
  const lower = topic.toLowerCase();
  const allSeeds = [...BUILTIN_CONCEPT_SEEDS, ...CUSTOM_CONCEPTS];
  const aliasLog: ConceptDecompositionResult["alias_resolution_log"] = [];

  const matchedSeeds = allSeeds.filter(
    (seed) =>
      seed.triggers.some((tr) => lower.includes(tr.toLowerCase())) ||
      seed.aliases.some((al) => al.length >= 4 && lower.includes(al.toLowerCase()))
  );

  // Homonym check: if both thermodynamic_entropy and shannon_entropy matched, explicitly log KEPT_DISTINCT_HOMONYM
  const hasShannon = matchedSeeds.some((s) => s.concept_id === "info.shannon_entropy");
  const hasThermo = matchedSeeds.some((s) => s.concept_id === "phys.thermodynamic_entropy");
  if (hasShannon && hasThermo) {
    aliasLog.push({
      input_term: "entropy",
      resolved_concept_id: "info.shannon_entropy | phys.thermodynamic_entropy",
      action: "KEPT_DISTINCT_HOMONYM",
      reason: "Shannon Information Entropy (bits) and Thermodynamic Entropy (J/K) share a name but have distinct physical units and definitions; kept strictly separate.",
    });
  }

  const concepts: DecomposedConcept[] = [];
  const relationships: ConceptRelationshipEdge[] = [];
  const includedIds = new Set<string>();

  for (const s of matchedSeeds) {
    includedIds.add(s.concept_id);
    const matchedAlias = s.aliases.find((al) => al.length >= 4 && lower.includes(al.toLowerCase()));
    const matchedTrigger = s.triggers.some((tr) => lower.includes(tr.toLowerCase()));
    aliasLog.push({
      input_term: matchedAlias && !matchedTrigger ? matchedAlias : s.canonical_name,
      resolved_concept_id: s.concept_id,
      action: matchedAlias && !matchedTrigger ? "ALIAS_MATCH" : "CANONICAL_MATCH",
      reason:
        matchedAlias && !matchedTrigger
          ? `Resolved alias '${matchedAlias}' to canonical concept '${s.concept_id}'`
          : `Matched canonical concept in ${s.domain}/${s.subdomain}`,
    });
  }

  for (const s of matchedSeeds) {
    const prereqIds = s.prerequisites.map((p) => p.id);
    const relatedIds = s.relations.map((r) => r.to).filter((id) => includedIds.has(id));
    concepts.push({
      concept_id: s.concept_id,
      canonical_name: s.canonical_name,
      aliases: [...s.aliases],
      definition: s.definition,
      domain: s.domain,
      subdomain: s.subdomain,
      abstraction_level: s.abstraction_level,
      complexity: s.complexity,
      prerequisite_concepts: prereqIds,
      related_concepts: [...new Set(relatedIds)],
      parent_concepts: [],
      child_concepts: [],
      misconceptions: [...s.misconceptions],
      examples: [...s.examples],
      non_examples: [...s.non_examples],
      notation: [...s.notation],
      validation_requirements: [...s.validation_requirements],
      evidence_references: [
        ...(domainResult.primary_domain.m42_concept_id
          ? [
              {
                ref_id: `m42:${domainResult.primary_domain.m42_domain_id}/${domainResult.primary_domain.m42_concept_id}`,
                status: "LOCAL_M42_MODEL" as const,
                note: "Grounded in local M4.2 verified domain plugin.",
              },
            ]
          : []),
        {
          ref_id: `unresearched:${s.concept_id}`,
          status: "UNRESEARCHED_REQUIRES_M72" as const,
          note: "Pre-research structural concept; primary/textbook literature retrieval occurs in M7.2.",
        },
      ],
      requires_formal_derivation: s.requires_formal_derivation,
      can_explain_independently: s.can_explain_independently,
    });

    for (const rel of s.relations) {
      if (includedIds.has(rel.to)) {
        relationships.push({
          from_concept_id: s.concept_id,
          to_concept_id: rel.to,
          relation_type: rel.type,
          basis: rel.basis,
          uncertain: Boolean(rel.uncertain),
        });
      }
    }
  }

  // Fallback generic structured decomposition for any arbitrary unknown / novel topic
  if (concepts.length === 0) {
    const slug = topic
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 36) || "unknown_topic";
    const dom = domainResult.primary_domain.domain_id;
    const sub = domainResult.subdomains[0] ?? "general";

    const coreId = `${dom}.${slug}_core`;
    const mechId = `${dom}.${slug}_mechanism`;
    const ctxId = `${dom}.${slug}_context`;

    concepts.push(
      {
        concept_id: ctxId,
        canonical_name: `Foundational Context of ${topic.trim()}`,
        aliases: [],
        definition: `Core definitions, scope, and terminology required to interpret "${topic.trim()}". (Requires M7.2 research to populate sourced definitions.)`,
        domain: dom,
        subdomain: sub,
        abstraction_level: "SEMI_ABSTRACT",
        complexity: "LOW",
        prerequisite_concepts: [],
        related_concepts: [coreId],
        parent_concepts: [],
        child_concepts: [coreId],
        misconceptions: [],
        examples: [],
        non_examples: [],
        notation: [],
        validation_requirements: ["verify_authoritative_definitions_in_m72"],
        evidence_references: [
          {
            ref_id: `unresearched:${ctxId}`,
            status: "UNRESEARCHED_REQUIRES_M72",
            note: "Not yet researched; structural placeholder generated deterministically.",
          },
        ],
        requires_formal_derivation: false,
        can_explain_independently: true,
      },
      {
        concept_id: coreId,
        canonical_name: topic.trim() || "Unknown Topic",
        aliases: [],
        definition: `Primary subject of inquiry: "${topic.trim()}". Specific claims require M7.2 sourced evidence.`,
        domain: dom,
        subdomain: sub,
        abstraction_level: "UNKNOWN",
        complexity: "UNKNOWN",
        prerequisite_concepts: [ctxId],
        related_concepts: [ctxId, mechId],
        parent_concepts: [ctxId],
        child_concepts: [mechId],
        misconceptions: [],
        examples: [],
        non_examples: [],
        notation: [],
        validation_requirements: ["require_primary_or_textbook_sources_before_verification"],
        evidence_references: [
          {
            ref_id: `unresearched:${coreId}`,
            status: "UNRESEARCHED_REQUIRES_M72",
            note: "Awaiting M7.2 literature research.",
          },
        ],
        requires_formal_derivation: false,
        can_explain_independently: false,
      },
      {
        concept_id: mechId,
        canonical_name: `Mechanisms & Constraints of ${topic.trim()}`,
        aliases: [],
        definition: `Underlying causal mechanisms, boundary conditions, or comparative models governing "${topic.trim()}".`,
        domain: dom,
        subdomain: sub,
        abstraction_level: "UNKNOWN",
        complexity: "UNKNOWN",
        prerequisite_concepts: [coreId],
        related_concepts: [coreId],
        parent_concepts: [coreId],
        child_concepts: [],
        misconceptions: [],
        examples: [],
        non_examples: [],
        notation: [],
        validation_requirements: ["verify_causal_mechanisms_and_boundary_conditions"],
        evidence_references: [
          {
            ref_id: `unresearched:${mechId}`,
            status: "UNRESEARCHED_REQUIRES_M72",
            note: "Awaiting M7.2 literature research.",
          },
        ],
        requires_formal_derivation: false,
        can_explain_independently: false,
      }
    );

    relationships.push(
      {
        from_concept_id: coreId,
        to_concept_id: ctxId,
        relation_type: "DEPENDS_ON",
        basis: "Domain terminology and context are structurally prerequisite to core concept analysis.",
        uncertain: true,
      },
      {
        from_concept_id: mechId,
        to_concept_id: coreId,
        relation_type: "PART_OF",
        basis: "Mechanisms explain how the core concept operates.",
        uncertain: true,
      }
    );

    aliasLog.push({
      input_term: topic.trim(),
      resolved_concept_id: coreId,
      action: "CREATED_NEW",
      reason: "Novel/unseeded topic decomposed into deterministic structural skeleton pending M7.2 research.",
    });
  }

  return { concepts, relationships, alias_resolution_log: aliasLog };
}

/**
 * Build a deterministic, inspectable Prerequisite Knowledge Graph with DFS cycle
 * detection, topological sort, missing-prerequisite detection, and depth estimation.
 */
export function buildPrerequisiteGraph(
  concepts: DecomposedConcept[],
  explicitEdges?: PrerequisiteEdge[]
): PrerequisiteGraph {
  const byId = new Map<string, DecomposedConcept>();
  for (const c of concepts) byId.set(c.concept_id, c);

  const edges: PrerequisiteEdge[] = [];
  const missing: PrerequisiteGraph["missing_prerequisites"] = [];

  if (explicitEdges && explicitEdges.length > 0) {
    edges.push(...explicitEdges);
  } else {
    for (const c of concepts) {
      for (const prereqId of c.prerequisite_concepts) {
        if (!byId.has(prereqId)) {
          missing.push({
            concept_id: c.concept_id,
            missing_prerequisite_name: prereqId,
            reason: `Referenced prerequisite '${prereqId}' is not present in the decomposed concept set.`,
          });
          continue;
        }
        edges.push({
          prerequisite_id: prereqId,
          dependent_id: c.concept_id,
          strength: "REQUIRED",
          basis: `Prerequisite declared for ${c.canonical_name}`,
          uncertain: c.evidence_references.every((e) => e.status === "UNRESEARCHED_REQUIRES_M72"),
        });
      }
    }
  }

  // Adjacency: prerequisite -> dependents
  const prereqsOf = new Map<string, string[]>();
  const dependentsOf = new Map<string, string[]>();
  for (const c of concepts) {
    prereqsOf.set(c.concept_id, []);
    dependentsOf.set(c.concept_id, []);
  }
  for (const e of edges) {
    if (!byId.has(e.prerequisite_id) || !byId.has(e.dependent_id)) continue;
    prereqsOf.get(e.dependent_id)!.push(e.prerequisite_id);
    dependentsOf.get(e.prerequisite_id)!.push(e.dependent_id);
  }

  // DFS cycle detection
  const color = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const detectedCycles: string[][] = [];

  const dfs = (id: string) => {
    color.set(id, 1);
    stack.push(id);
    for (const next of dependentsOf.get(id) ?? []) {
      const c = color.get(next) ?? 0;
      if (c === 1) {
        const idx = stack.indexOf(next);
        detectedCycles.push([...stack.slice(idx), next]);
      } else if (c === 0) {
        dfs(next);
      }
    }
    stack.pop();
    color.set(id, 2);
  };

  for (const c of concepts) {
    if ((color.get(c.concept_id) ?? 0) === 0) dfs(c.concept_id);
  }

  // Kahn's topological sort + depth calculation (safe even if cycle exists)
  const inDegree = new Map<string, number>();
  for (const c of concepts) inDegree.set(c.concept_id, (prereqsOf.get(c.concept_id) ?? []).length);
  const queue: string[] = [];
  const depth = new Map<string, number>();

  for (const c of concepts) {
    if ((inDegree.get(c.concept_id) ?? 0) === 0) {
      queue.push(c.concept_id);
      depth.set(c.concept_id, 0);
    }
  }

  const topo: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    topo.push(cur);
    const curDepth = depth.get(cur) ?? 0;
    for (const dep of dependentsOf.get(cur) ?? []) {
      depth.set(dep, Math.max(depth.get(dep) ?? 0, curDepth + 1));
      const nextIn = (inDegree.get(dep) ?? 1) - 1;
      inDegree.set(dep, nextIn);
      if (nextIn === 0) queue.push(dep);
    }
  }

  let maxDepth = 0;
  for (const d of depth.values()) {
    if (d > maxDepth) maxDepth = d;
  }

  const nodes = concepts.map((c) => {
    const d = depth.get(c.concept_id) ?? 0;
    return {
      concept_id: c.concept_id,
      canonical_name: c.canonical_name,
      domain: c.domain,
      depth: d,
      is_root_prerequisite: (prereqsOf.get(c.concept_id) ?? []).length === 0,
      can_explain_independently: c.can_explain_independently,
      requires_formal_derivation: c.requires_formal_derivation,
    };
  });

  return {
    nodes,
    edges,
    topological_order: topo,
    max_depth: maxDepth,
    has_cycle: detectedCycles.length > 0,
    detected_cycles: detectedCycles,
    missing_prerequisites: missing,
    independent_concepts: concepts.filter((c) => c.can_explain_independently).map((c) => c.concept_id),
    formal_derivation_concepts: concepts.filter((c) => c.requires_formal_derivation).map((c) => c.concept_id),
    uncertain_edges: edges.filter((e) => e.uncertain),
  };
}
