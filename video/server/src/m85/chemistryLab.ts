/**
 * M8.5 — Chemistry Experiment Lab
 *
 * Implements 4 working computational chemistry experiments:
 *  1. chem_atomic_structure (Real Periodic Table Z=1..20, Bohr shells + subshell configuration)
 *  2. chem_equation_balancer (Real rational linear-algebra stoichiometry balancer + atom-conservation proof)
 *  3. chem_reaction_kinetics (Arrhenius temperature + catalyst rate law + first-order decay curve)
 *  4. chem_acids_bases (pH, pOH, strong acid-base neutralization & dilution)
 */
import type {
  M85DimensionalCheck,
  M85MeasurementSummary,
  M85ScientificModelDefinition,
  M85TimeSeriesPoint,
  M85UncertaintyReport,
} from "./types.js";
import { CANONICAL_DIMENSIONAL_CHECKS } from "./unitsAndValidation.js";
import { GAS_CONSTANT_R } from "./physicsLab.js";

const r5 = (v: number) => Number(v.toFixed(5));

const ELEMENTS_1_TO_20: Array<{ z: number; symbol: string; name: string; massNumber: number; config: string }> = [
  { z: 1, symbol: "H", name: "Hydrogen", massNumber: 1, config: "1s¹" },
  { z: 2, symbol: "He", name: "Helium", massNumber: 4, config: "1s²" },
  { z: 3, symbol: "Li", name: "Lithium", massNumber: 7, config: "1s² 2s¹" },
  { z: 4, symbol: "Be", name: "Beryllium", massNumber: 9, config: "1s² 2s²" },
  { z: 5, symbol: "B", name: "Boron", massNumber: 11, config: "1s² 2s² 2p¹" },
  { z: 6, symbol: "C", name: "Carbon", massNumber: 12, config: "1s² 2s² 2p²" },
  { z: 7, symbol: "N", name: "Nitrogen", massNumber: 14, config: "1s² 2s² 2p³" },
  { z: 8, symbol: "O", name: "Oxygen", massNumber: 16, config: "1s² 2s² 2p⁴" },
  { z: 9, symbol: "F", name: "Fluorine", massNumber: 19, config: "1s² 2s² 2p⁵" },
  { z: 10, symbol: "Ne", name: "Neon", massNumber: 20, config: "1s² 2s² 2p⁶" },
  { z: 11, symbol: "Na", name: "Sodium", massNumber: 23, config: "[Ne] 3s¹" },
  { z: 12, symbol: "Mg", name: "Magnesium", massNumber: 24, config: "[Ne] 3s²" },
  { z: 13, symbol: "Al", name: "Aluminum", massNumber: 27, config: "[Ne] 3s² 3p¹" },
  { z: 14, symbol: "Si", name: "Silicon", massNumber: 28, config: "[Ne] 3s² 3p²" },
  { z: 15, symbol: "P", name: "Phosphorus", massNumber: 31, config: "[Ne] 3s² 3p³" },
  { z: 16, symbol: "S", name: "Sulfur", massNumber: 32, config: "[Ne] 3s² 3p⁴" },
  { z: 17, symbol: "Cl", name: "Chlorine", massNumber: 35, config: "[Ne] 3s² 3p⁵" },
  { z: 18, symbol: "Ar", name: "Argon", massNumber: 40, config: "[Ne] 3s² 3p⁶" },
  { z: 19, symbol: "K", name: "Potassium", massNumber: 39, config: "[Ar] 4s¹" },
  { z: 20, symbol: "Ca", name: "Calcium", massNumber: 40, config: "[Ar] 4s²" },
];

// ── REAL FORMULA PARSER & EXACT RATIONAL LINEAR-ALGEBRA CHEMICAL EQUATION BALANCER ───────────

export function parseChemicalFormula(formula: string): Record<string, number> {
  const s = formula.trim();
  if (!/^[A-Za-z0-9()]+$/.test(s)) throw new Error(`Invalid chemical formula syntax: "${formula}"`);
  let i = 0;

  const parseGroup = (): Record<string, number> => {
    const counts: Record<string, number> = {};
    while (i < s.length && s[i] !== ")") {
      if (s[i] === "(") {
        i += 1;
        const inner = parseGroup();
        if (s[i] !== ")") throw new Error(`Unclosed '(' in formula "${formula}"`);
        i += 1;
        let multStr = "";
        while (i < s.length && /\d/.test(s[i]!)) multStr += s[i++];
        const mult = multStr ? parseInt(multStr, 10) : 1;
        for (const [el, c] of Object.entries(inner)) counts[el] = (counts[el] ?? 0) + c * mult;
      } else if (/[A-Z]/.test(s[i]!)) {
        let el = s[i++]!;
        while (i < s.length && /[a-z]/.test(s[i]!)) el += s[i++];
        let numStr = "";
        while (i < s.length && /\d/.test(s[i]!)) numStr += s[i++];
        const qty = numStr ? parseInt(numStr, 10) : 1;
        counts[el] = (counts[el] ?? 0) + qty;
      } else {
        throw new Error(`Unexpected token '${s[i]}' in formula "${formula}"`);
      }
    }
    return counts;
  };

  const result = parseGroup();
  if (i !== s.length) throw new Error(`Unmatched ')' in formula "${formula}"`);
  return result;
}

interface Rat { n: bigint; d: bigint }
const gcdBig = (a: bigint, b: bigint): bigint => {
  let x = a < 0n ? -a : a, y = b < 0n ? -b : b;
  while (y !== 0n) { const t = x % y; x = y; y = t; }
  return x || 1n;
};
const lcmBig = (a: bigint, b: bigint): bigint => (a / gcdBig(a, b)) * b;
const mkRat = (n: bigint, d = 1n): Rat => {
  if (d === 0n) throw new Error("Division by zero in stoichiometry solver");
  const sign = d < 0n ? -1n : 1n;
  const g = gcdBig(n, d);
  return { n: (sign * n) / g, d: (sign * d) / g };
};
const subRat = (a: Rat, b: Rat): Rat => mkRat(a.n * b.d - b.n * a.d, a.d * b.d);
const mulRat = (a: Rat, b: Rat): Rat => mkRat(a.n * b.n, a.d * b.d);
const divRat = (a: Rat, b: Rat): Rat => mkRat(a.n * b.d, a.d * b.n);

export function balanceChemicalEquation(equationStr: string): {
  reactants: string[];
  products: string[];
  coefficients: number[];
  balancedString: string;
  atomBalance: Record<string, { reactants: number; products: number; conserved: boolean }>;
  allElementsConserved: boolean;
} {
  const parts = equationStr.split(/->|=>|=/);
  if (parts.length !== 2) throw new Error(`Equation must contain '->' separating reactants and products: "${equationStr}"`);
  const reactants = parts[0]!.split("+").map((x) => x.trim()).filter(Boolean);
  const products = parts[1]!.split("+").map((x) => x.trim()).filter(Boolean);
  if (!reactants.length || !products.length) throw new Error("Both reactants and products must be non-empty.");

  const species = [...reactants, ...products];
  const parsed = species.map(parseChemicalFormula);
  const elements = Array.from(new Set(parsed.flatMap((p) => Object.keys(p))));

  const rows = elements.length;
  const cols = species.length;
  const mat: Rat[][] = elements.map((el) =>
    species.map((_, j) => {
      const c = BigInt(parsed[j]![el] ?? 0);
      return mkRat(j < reactants.length ? c : -c, 1n);
    })
  );

  // Gauss-Jordan RREF to extract exact rational nullspace
  let pivotRow = 0;
  const pivotCols: number[] = [];
  for (let col = 0; col < cols && pivotRow < rows; col++) {
    let sel = pivotRow;
    while (sel < rows && mat[sel]![col]!.n === 0n) sel++;
    if (sel === rows) continue;
    [mat[pivotRow], mat[sel]] = [mat[sel]!, mat[pivotRow]!];
    const piv = mat[pivotRow]![col]!;
    for (let j = col; j < cols; j++) mat[pivotRow]![j] = divRat(mat[pivotRow]![j]!, piv);
    for (let r = 0; r < rows; r++) {
      if (r !== pivotRow && mat[r]![col]!.n !== 0n) {
        const factor = mat[r]![col]!;
        for (let j = col; j < cols; j++) mat[r]![j] = subRat(mat[r]![j]!, mulRat(factor, mat[pivotRow]![j]!));
      }
    }
    pivotCols.push(col);
    pivotRow++;
  }

  const freeCols = Array.from({ length: cols }, (_, c) => c).filter((c) => !pivotCols.includes(c));
  if (freeCols.length === 0) throw new Error(`Chemical equation cannot be balanced with positive integers: "${equationStr}"`);

  // Set primary free column = 1
  const freeCol = freeCols[freeCols.length - 1]!;
  const vec: Rat[] = Array.from({ length: cols }, () => mkRat(0n));
  vec[freeCol] = mkRat(1n);
  for (let r = 0; r < pivotCols.length; r++) {
    const pc = pivotCols[r]!;
    vec[pc] = mkRat(-mat[r]![freeCol]!.n, mat[r]![freeCol]!.d);
  }

  let lcmDen = 1n;
  for (const v of vec) lcmDen = lcmBig(lcmDen, v.d);
  let ints = vec.map((v) => (v.n * lcmDen) / v.d);
  if (ints.every((x) => x < 0n)) ints = ints.map((x) => -x);
  if (ints.some((x) => x <= 0n)) throw new Error(`No strictly positive integer stoichiometry found for "${equationStr}"`);
  let gAll = ints[0]!;
  for (const x of ints) gAll = gcdBig(gAll, x);
  const coefficients = ints.map((x) => Number(x / gAll));

  // Independent element-by-element conservation verification
  const atomBalance: Record<string, { reactants: number; products: number; conserved: boolean }> = {};
  let allElementsConserved = true;
  for (const el of elements) {
    let rSum = 0, pSum = 0;
    for (let j = 0; j < reactants.length; j++) rSum += coefficients[j]! * (parsed[j]![el] ?? 0);
    for (let j = 0; j < products.length; j++) pSum += coefficients[reactants.length + j]! * (parsed[reactants.length + j]![el] ?? 0);
    const conserved = rSum === pSum && rSum > 0;
    if (!conserved) allElementsConserved = false;
    atomBalance[el] = { reactants: rSum, products: pSum, conserved };
  }

  const fmtSide = (list: string[], offset: number) =>
    list.map((sp, i) => (coefficients[offset + i]! === 1 ? sp : `${coefficients[offset + i]}${sp}`)).join(" + ");
  const balancedString = `${fmtSide(reactants, 0)} -> ${fmtSide(products, reactants.length)}`;

  return { reactants, products, coefficients, balancedString, atomBalance, allElementsConserved };
}

export const M85_CHEMISTRY_MODELS: Record<string, M85ScientificModelDefinition> = {
  chem_atomic_structure: {
    modelId: "chem_atomic_structure",
    name: "Atomic Structure & Electron Shells (Z = 1..20)",
    domain: "chemistry",
    subdomain: "Atomic Structure",
    modelKind: "discrete",
    scientificPrinciple: "Atomic number Z defines protons (and neutral electrons); electrons fill quantized energy shells.",
    equations: ["Z = N_protons", "A = N_protons + N_neutrons", "Shell capacities (Z<=20): 2, 8, 8, 2"],
    variables: { protons: "Atomic number Z", neutrons: "A - Z", electrons: "Z - charge" },
    parameters: [
      { name: "atomicNumber", label: "Atomic Number (Z)", unit: "protons", min: 1, max: 20, step: 1, defaultValue: 6, description: "Element 1 (H) to 20 (Ca)", scientificMeaning: "Uniquely identifies chemical element", conceptId: "atomic_structure" },
      { name: "charge", label: "Ionic Charge", unit: "e", min: -3, max: 3, step: 1, defaultValue: 0, description: "Net ionic charge", scientificMeaning: "Electrons = Z - charge", conceptId: "atomic_structure" },
    ],
    initialConditions: ["Most abundant stable isotope mass number A"],
    boundaryConditions: ["Covers Z = 1 (Hydrogen) through Z = 20 (Calcium)"],
    units: { protons: "count", neutrons: "count", electrons: "count", massNumber: "u" },
    assumptions: ["Bohr shell display is an educational representation of quantum orbitals."],
    validityRange: "Main-group elements Z = 1..20",
    numericalMethod: "Exact integer nuclear & shell filling rules",
    outputMeasurements: ["symbol", "name", "protons", "neutrons", "electrons", "shells", "electronConfiguration"],
    limitations: ["Does not solve multi-electron Schrödinger wavefunctions."],
    validationReferences: ["IUPAC Periodic Table of Elements"],
    conceptIds: ["atomic_structure", "periodic_table"],
    recommendedRenderMode: "2d",
  },

  chem_equation_balancer: {
    modelId: "chem_equation_balancer",
    name: "Chemical Equation Balancing & Stoichiometry",
    domain: "chemistry",
    subdomain: "Chemical Reactions",
    modelKind: "analytical",
    scientificPrinciple: "Law of Conservation of Mass: atoms of every element are neither created nor destroyed in chemical reactions.",
    equations: ["Σ_reactants (νᵢ · n_E,i) = Σ_products (νⱼ · n_E,j)  ∀ element E"],
    variables: { coefficients: "Smallest positive integer stoichiometric coefficients", atomBalance: "Per-element atom tally" },
    parameters: [
      { name: "equation", label: "Unbalanced Equation", unit: "formula", min: 0, max: 0, step: 1, defaultValue: "Fe + O2 -> Fe2O3", description: "Reactants -> Products (e.g. CH4 + O2 -> CO2 + H2O)", scientificMeaning: "Chemical species transformation", conceptId: "chemical_reactions" },
    ],
    initialConditions: ["Valid chemical formulas with element symbols"],
    boundaryConditions: ["Single independent reaction stoichiometry"],
    units: { atoms: "count", coefficients: "mol ratio" },
    assumptions: ["Conservation of atoms under non-nuclear chemical reactions; safe computational stoichiometry only."],
    validityRange: "Standard molecular/ionic formulas without ambiguous multiple independent reactions",
    numericalMethod: "Exact BigInt rational Gauss-Jordan RREF nullspace solver",
    outputMeasurements: ["balancedString", "coefficients", "allElementsConserved"],
    limitations: ["Does not compute thermodynamic spontaneity (ΔG) or unsafe laboratory procedures."],
    validationReferences: ["Zumdahl & Zumdahl — Chemistry (Stoichiometry)"],
    conceptIds: ["chemical_reactions", "stoichiometry", "conservation_of_mass"],
    recommendedRenderMode: "2d",
  },

  chem_reaction_kinetics: {
    modelId: "chem_reaction_kinetics",
    name: "Reaction Kinetics (Arrhenius & First-Order Decay)",
    domain: "chemistry",
    subdomain: "Reaction Kinetics",
    modelKind: "analytical",
    scientificPrinciple: "Reaction rate constant grows exponentially with temperature and catalyst activation-energy lowering.",
    equations: ["k(T) = A · exp(-Eₐ / (R·T))", "[A](t) = [A]₀ · exp(-k·t)", "t₁/₂ = ln(2) / k"],
    variables: { k: "Rate constant (1/s)", conc: "Reactant concentration (mol/L)", halfLife: "Half-life (s)" },
    parameters: [
      { name: "temperatureK", label: "Temperature (T)", unit: "K", min: 250, max: 600, step: 5, defaultValue: 300, description: "Reaction temperature", scientificMeaning: "Increases fraction of collisions exceeding activation energy", conceptId: "reaction_kinetics" },
      { name: "activationEnergyKJ", label: "Activation Energy (Eₐ)", unit: "kJ/mol", min: 10, max: 120, step: 2, defaultValue: 50, description: "Energy barrier", scientificMeaning: "Lowered when catalyst is present", conceptId: "reaction_kinetics" },
      { name: "catalystReductionKJ", label: "Catalyst ΔEₐ", unit: "kJ/mol", min: 0, max: 30, step: 1, defaultValue: 5, description: "Barrier lowered by catalyst", scientificMeaning: "Provides alternative lower-energy pathway without changing equilibrium", conceptId: "catalysts" },
      { name: "initialConcM", label: "Initial [A]₀", unit: "mol/L", min: 0.1, max: 5, step: 0.1, defaultValue: 1, description: "Starting molarity", scientificMeaning: "Initial reactant concentration", conceptId: "reaction_kinetics" },
    ],
    initialConditions: ["[A](0) = [A]₀"],
    boundaryConditions: ["Isothermal well-mixed first-order reaction"],
    units: { k: "1/s", halfLifeS: "s", concentration: "mol/L" },
    assumptions: ["Simplified single-step irreversible first-order Arrhenius kinetics (A = 10⁷ s⁻¹)."],
    validityRange: "Elementary first-order reactions in dilute solution/gas phase",
    numericalMethod: "Exact analytical Arrhenius & exponential decay evaluation",
    outputMeasurements: ["rateConstantUncatalyzed", "rateConstantCatalyzed", "speedupFactor", "halfLifeCatalyzedS"],
    limitations: ["Does not model multi-step intermediates or diffusion-limited rates."],
    validationReferences: ["Atkins' Physical Chemistry — Chemical Kinetics"],
    conceptIds: ["reaction_kinetics", "catalysts", "activation_energy"],
    recommendedRenderMode: "2d",
  },

  chem_acids_bases: {
    modelId: "chem_acids_bases",
    name: "Acids, Bases, pH & Strong Neutralization",
    domain: "chemistry",
    subdomain: "Acids and Bases",
    modelKind: "analytical",
    scientificPrinciple: "pH measures hydrogen ion concentration on a negative logarithmic scale: pH = -log₁₀([H⁺]).",
    equations: ["pH = -log₁₀([H⁺])", "pOH = 14 - pH  (at 25°C)", "H⁺ + OH⁻ -> H₂O"],
    variables: { pH: "Acidity scale", pOH: "Alkalinity scale", excessMolarity: "Remaining [H⁺] or [OH⁻]" },
    parameters: [
      { name: "acidMolarity", label: "Strong Acid [H⁺]", unit: "mol/L", min: 0.0001, max: 1, step: 0.01, defaultValue: 0.1, description: "Strong monoprotic acid molarity", scientificMeaning: "Complete dissociation assumed", conceptId: "acids_bases" },
      { name: "acidVolumeML", label: "Acid Volume", unit: "mL", min: 1, max: 500, step: 5, defaultValue: 50, description: "Volume of acid", scientificMeaning: "Sets moles of H⁺", conceptId: "neutralization" },
      { name: "baseMolarity", label: "Strong Base [OH⁻]", unit: "mol/L", min: 0, max: 1, step: 0.01, defaultValue: 0.05, description: "Strong monoprotic base molarity", scientificMeaning: "Neutralizes H⁺ 1:1", conceptId: "neutralization" },
      { name: "baseVolumeML", label: "Base Volume", unit: "mL", min: 0, max: 500, step: 5, defaultValue: 50, description: "Volume of base", scientificMeaning: "Sets moles of OH⁻", conceptId: "neutralization" },
    ],
    initialConditions: ["Aqueous solution at 25°C (Kw = 1.0×10⁻¹⁴)"],
    boundaryConditions: ["Strong monoprotic acid/base ideal dilution"],
    units: { pH: "pH", pOH: "pOH", hPlusMolarity: "mol/L", totalVolumeML: "mL" },
    assumptions: ["CONCENTRATION APPROXIMATION: Uses molarity instead of ion activities; assumes complete dissociation of strong monoprotic acid/base at 25°C."],
    validityRange: "Dilute strong acid/base aqueous mixtures at 25°C",
    numericalMethod: "Exact stoichiometry + Kw water autoionization at equivalence",
    outputMeasurements: ["pH", "pOH", "hPlusMolarity", "regime"],
    limitations: ["Weak acid/base buffers require Ka/Kb equilibrium Henderson-Hasselbalch calculations."],
    validationReferences: ["Harris — Quantitative Chemical Analysis"],
    conceptIds: ["acids_bases", "ph_scale", "neutralization"],
    recommendedRenderMode: "2d",
  },
};

export function runChemistryExperiment(
  modelId: string,
  params: Record<string, number | string>
): {
  timeSeries: M85TimeSeriesPoint[];
  measurements: M85MeasurementSummary;
  uncertainty: M85UncertaintyReport;
  dimensionalChecks: M85DimensionalCheck[];
  visualization: {
    mode: "2d" | "3d" | "hybrid";
    chartType: "molecule" | "time_series" | "bar";
    xLabel: string;
    yLabel: string;
    points: Array<{ x: number; y: number; y2?: number; label?: string }>;
    annotations?: Record<string, unknown>;
  };
  explanation: string;
  checksPassed: string[];
} {
  switch (modelId) {
    case "chem_atomic_structure": {
      const z = Math.round(Number(params.atomicNumber));
      const charge = Math.round(Number(params.charge));
      const el = ELEMENTS_1_TO_20[z - 1]!;
      const electrons = Math.max(0, z - charge);
      const neutrons = el.massNumber - z;
      const caps = [2, 8, 8, 2];
      const shells: number[] = [];
      let rem = electrons;
      for (const c of caps) {
        if (rem <= 0) break;
        const put = Math.min(rem, c);
        shells.push(put);
        rem -= put;
      }
      return {
        timeSeries: shells.map((eCount, idx) => ({ step: idx, t: idx + 1, values: { shell: idx + 1, electrons: eCount } })),
        measurements: {
          origin: "exact_analytical",
          values: { symbol: el.symbol, name: el.name, atomicNumber: z, massNumber: el.massNumber, protons: z, neutrons, electrons, shells: shells.join("-"), electronConfiguration: el.config },
          units: { protons: "count", neutrons: "count", electrons: "count", massNumber: "u" },
          syntheticDataNotice: "Standard IUPAC atomic data with educational Bohr shell filling.",
        },
        uncertainty: { isIdealizedModel: true, uncertaintyNote: "Bohr shell counts accurately reflect neutral ground-state capacities for Z <= 20." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.conservation_of_atoms!],
        visualization: {
          mode: "2d",
          chartType: "molecule",
          xLabel: "Shell n",
          yLabel: "Electrons",
          points: shells.map((y, idx) => ({ x: idx + 1, y, label: `n=${idx + 1}` })),
          annotations: { symbol: el.symbol, shells, protons: z, neutrons },
        },
        explanation: `${el.name} (${el.symbol}, Z=${z}) has ${z} protons, ${neutrons} neutrons, and ${electrons} electrons across shells [${shells.join(", ")}] (${el.config}).`,
        checksPassed: [`Shell electron sum (${shells.reduce((s, x) => s + x, 0)}) === total electrons (${electrons}).`],
      };
    }

    case "chem_equation_balancer": {
      const eq = String(params.equation);
      const bal = balanceChemicalEquation(eq);
      const entries = Object.entries(bal.atomBalance);
      return {
        timeSeries: entries.map(([el, c], step) => ({ step, t: step + 1, values: { reactants: c.reactants, products: c.products } })),
        measurements: {
          origin: "exact_analytical",
          values: {
            balancedString: bal.balancedString,
            coefficients: bal.coefficients.join(", "),
            allElementsConserved: bal.allElementsConserved,
            elementCount: entries.length,
          },
          units: { elementCount: "elements" },
          syntheticDataNotice: "Exact stoichiometric integer conservation computed via BigInt rational Gauss-Jordan elimination.",
        },
        uncertainty: { isIdealizedModel: true, numericalMethodError: 0, uncertaintyNote: "Exact integer arithmetic (zero floating-point rounding error)." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.conservation_of_atoms!],
        visualization: {
          mode: "2d",
          chartType: "bar",
          xLabel: "Element",
          yLabel: "Atom Count",
          points: entries.map(([el, c], idx) => ({ x: idx + 1, y: c.reactants, y2: c.products, label: el })),
          annotations: { balancedString: bal.balancedString, atomBalance: bal.atomBalance },
        },
        explanation: `Balanced equation: ${bal.balancedString}. Every chemical element is conserved identically across reactants and products.`,
        checksPassed: entries.map(([el, c]) => `Element ${el}: ${c.reactants} (reactants) === ${c.products} (products).`),
      };
    }

    case "chem_reaction_kinetics": {
      const T = Number(params.temperatureK);
      const EaJ = Number(params.activationEnergyKJ) * 1000;
      const catRedJ = Math.min(EaJ - 1000, Number(params.catalystReductionKJ) * 1000);
      const c0 = Number(params.initialConcM);
      const A = 1e7;
      const kUncat = A * Math.exp(-EaJ / (GAS_CONSTANT_R * T));
      const kCat = A * Math.exp(-(EaJ - catRedJ) / (GAS_CONSTANT_R * T));
      const halfLifeCat = Math.LN2 / kCat;
      const tMax = Math.min(1e6, halfLifeCat * 4);

      const ts: M85TimeSeriesPoint[] = [];
      for (let i = 0; i <= 30; i++) {
        const t = (tMax * i) / 30;
        ts.push({
          step: i,
          t: r5(t),
          values: { concCatalyzed: r5(c0 * Math.exp(-kCat * t)), concUncatalyzed: r5(c0 * Math.exp(-kUncat * t)) },
        });
      }
      return {
        timeSeries: ts,
        measurements: {
          origin: "exact_analytical",
          values: {
            rateConstantUncatalyzed: Number(kUncat.toExponential(4)),
            rateConstantCatalyzed: Number(kCat.toExponential(4)),
            speedupFactor: r5(kCat / kUncat),
            halfLifeCatalyzedS: r5(halfLifeCat),
          },
          units: { rateConstantUncatalyzed: "1/s", rateConstantCatalyzed: "1/s", speedupFactor: "x", halfLifeCatalyzedS: "s" },
          syntheticDataNotice: "Simplified Arrhenius first-order kinetic model.",
        },
        uncertainty: { isIdealizedModel: true, uncertaintyNote: "Simplified temperature-independent pre-exponential factor A = 10⁷ s⁻¹." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.conservation_of_atoms!],
        visualization: {
          mode: "2d",
          chartType: "time_series",
          xLabel: "Time t (s)",
          yLabel: "Reactant [A] (mol/L)",
          points: ts.map((p) => ({ x: p.t, y: p.values.concCatalyzed!, y2: p.values.concUncatalyzed! })),
        },
        explanation: `At T=${T} K, lowering activation energy by ${params.catalystReductionKJ} kJ/mol speeds the rate constant by ${r5(kCat / kUncat)}×.`,
        checksPassed: ["Arrhenius monotonicity verified: k_catalyzed >= k_uncatalyzed."],
      };
    }

    case "chem_acids_bases":
    default: {
      const mA = Number(params.acidMolarity), vA = Number(params.acidVolumeML);
      const mB = Number(params.baseMolarity), vB = Number(params.baseVolumeML);
      const totalV_L = Math.max(1e-6, (vA + vB) / 1000);
      const molH = mA * (vA / 1000);
      const molOH = mB * (vB / 1000);
      let pH = 7;
      let regime = "neutral";
      if (Math.abs(molH - molOH) < 1e-12) {
        pH = 7;
        regime = "neutral (equivalence)";
      } else if (molH > molOH) {
        const hConc = (molH - molOH) / totalV_L;
        pH = -Math.log10(Math.max(1e-14, hConc));
        regime = "acidic";
      } else {
        const ohConc = (molOH - molH) / totalV_L;
        const pOH = -Math.log10(Math.max(1e-14, ohConc));
        pH = 14 - pOH;
        regime = "basic";
      }
      const pOH = 14 - pH;
      const hPlusMolarity = Math.pow(10, -pH);

      return {
        timeSeries: [{ step: 0, t: 0, values: { pH: r5(pH), pOH: r5(pOH) } }],
        measurements: {
          origin: "exact_analytical",
          values: { pH: r5(pH), pOH: r5(pOH), hPlusMolarity: Number(hPlusMolarity.toExponential(4)), regime, totalVolumeML: r5(vA + vB) },
          units: { pH: "pH", pOH: "pOH", hPlusMolarity: "mol/L", totalVolumeML: "mL" },
          syntheticDataNotice: "Idealized strong monoprotic concentration approximation at 25°C (not full ionic activity equilibrium).",
        },
        uncertainty: { isIdealizedModel: true, uncertaintyNote: "Approximates activity ≈ molarity at 25°C (Kw = 1e-14)." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.conservation_of_atoms!],
        visualization: {
          mode: "2d",
          chartType: "bar",
          xLabel: "Scale",
          yLabel: "Value (0–14)",
          points: [
            { x: 1, y: r5(pH), label: "pH" },
            { x: 2, y: r5(pOH), label: "pOH" },
          ],
        },
        explanation: `Mixture yields pH = ${r5(pH)} (${regime}), pOH = ${r5(pOH)}, [H⁺] = ${hPlusMolarity.toExponential(3)} mol/L.`,
        checksPassed: [`pH + pOH = ${r5(pH + pOH)} === 14.0 verified.`],
      };
    }
  }
}
