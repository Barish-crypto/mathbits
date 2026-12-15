/**
 * M8.5 — Unit Conversion, Dimensional Analysis, Uncertainty Propagation & Semantic Domain Router
 */
import type { M85DimensionalCheck, M85ParameterSpec, M85ScienceDomain } from "./types.js";

// ── UNIT CONVERSION ENGINE ───────────────────────────────────────────────────────────────────

export function convertUnit(value: number, fromUnit: string, toUnit: string): number {
  if (!Number.isFinite(value)) throw new Error("Unit conversion requires a finite numeric value.");
  if (fromUnit === toUnit) return value;

  // Temperature (affine)
  if (fromUnit === "C" && toUnit === "K") return Number((value + 273.15).toFixed(6));
  if (fromUnit === "K" && toUnit === "C") return Number((value - 273.15).toFixed(6));
  if (fromUnit === "F" && toUnit === "C") return Number((((value - 32) * 5) / 9).toFixed(6));
  if (fromUnit === "C" && toUnit === "F") return Number(((value * 9) / 5 + 32).toFixed(6));
  if (fromUnit === "F" && toUnit === "K") return Number(((((value - 32) * 5) / 9) + 273.15).toFixed(6));
  if (fromUnit === "K" && toUnit === "F") return Number((((value - 273.15) * 9) / 5 + 32).toFixed(6));

  // Linear scale factors to base SI
  const families: Array<Record<string, number>> = [
    { m: 1, km: 1000, cm: 0.01, mm: 0.001 }, // length
    { "m/s": 1, "km/h": 1 / 3.6 }, // speed
    { kg: 1, g: 0.001 }, // mass
    { Pa: 1, kPa: 1000, atm: 101325, bar: 100000 }, // pressure
    { m3: 1, L: 0.001, mL: 1e-6 }, // volume
    { J: 1, kJ: 1000 }, // energy
    { rad: 1, deg: Math.PI / 180 }, // angle
    { s: 1, min: 60, h: 3600 }, // time
  ];

  for (const fam of families) {
    if (fromUnit in fam && toUnit in fam) {
      const si = value * fam[fromUnit]!;
      return Number((si / fam[toUnit]!).toFixed(8));
    }
  }
  throw new Error(`Incompatible or unsupported unit conversion: "${fromUnit}" -> "${toUnit}".`);
}

// ── DIMENSIONAL ANALYSIS CHECKER ─────────────────────────────────────────────────────────────

export const CANONICAL_DIMENSIONAL_CHECKS: Record<string, M85DimensionalCheck> = {
  newton_second_law: {
    equation: "F = m · a",
    lhsDimension: "[M·L·T⁻²] (N)",
    rhsDimension: "[M] · [L·T⁻²] = [M·L·T⁻²] (kg·m/s²)",
    consistent: true,
    note: "1 N = 1 kg·m/s² verified.",
  },
  projectile_kinematics: {
    equation: "y(t) = y₀ + v₀y·t - ½g·t²",
    lhsDimension: "[L] (m)",
    rhsDimension: "[L] + [L·T⁻¹][T] - [L·T⁻²][T²] = [L] (m)",
    consistent: true,
    note: "Every additive term carries dimension Length [m].",
  },
  pendulum_period: {
    equation: "T = 2π·√(L / g)",
    lhsDimension: "[T] (s)",
    rhsDimension: "√([L] / [L·T⁻²]) = √([T²]) = [T] (s)",
    consistent: true,
    note: "Period depends only on length L and gravity g (independent of mass m in vacuum).",
  },
  ideal_gas_law: {
    equation: "P · V = n · R · T",
    lhsDimension: "[M·L⁻¹·T⁻²][L³] = [M·L²·T⁻²] (Pa·m³ = J)",
    rhsDimension: "[N][M·L²·T⁻²·N⁻¹·Θ⁻¹][Θ] = [M·L²·T⁻²] (J)",
    consistent: true,
    note: "Consistent when P in Pa, V in m³, n in mol, R = 8.314462618 J/(mol·K), T in K.",
  },
  ohms_law: {
    equation: "V = I · R",
    lhsDimension: "[M·L²·T⁻³·I⁻¹] (V)",
    rhsDimension: "[I] · [M·L²·T⁻³·I⁻²] = [M·L²·T⁻³·I⁻¹] (A·Ω = V)",
    consistent: true,
    note: "1 V = 1 A·Ω; power P = V·I has units W = J/s.",
  },
  kepler_third_law: {
    equation: "T² = (4π² / (G·M)) · a³",
    lhsDimension: "[T²] (s²)",
    rhsDimension: "([L³·M⁻¹·T⁻²]·[M])⁻¹ · [L³] = [T²] (s²)",
    consistent: true,
    note: "Exact dimensional balance in SI units (G in m³·kg⁻¹·s⁻²).",
  },
  stefan_boltzmann_balance: {
    equation: "σ·T⁴ = S₀(1 - α)/4",
    lhsDimension: "[M·T⁻³·Θ⁻⁴][Θ⁴] = [M·T⁻³] (W/m²)",
    rhsDimension: "[M·T⁻³] (W/m²)",
    consistent: true,
    note: "Radiative flux equilibrium in W/m².",
  },
  conservation_of_atoms: {
    equation: "Σ_reactants(atoms_E) = Σ_products(atoms_E)",
    lhsDimension: "[count of element E]",
    rhsDimension: "[count of element E]",
    consistent: true,
    note: "Mass & atom conservation verified independently for every chemical element.",
  },
};

// ── PARAMETER VALIDATOR ──────────────────────────────────────────────────────────────────────

export function validateAndCoerceParams(
  specs: M85ParameterSpec[],
  raw: Record<string, unknown> = {}
): { ok: boolean; values: Record<string, number | string>; errors: string[] } {
  const values: Record<string, number | string> = {};
  const errors: string[] = [];

  for (const spec of specs) {
    const incoming = raw[spec.name];
    if (typeof spec.defaultValue === "string") {
      const s = incoming === undefined || incoming === null ? spec.defaultValue : String(incoming).trim();
      if (!s) {
        errors.push(`Parameter "${spec.name}" must be a non-empty string.`);
      } else {
        values[spec.name] = s;
      }
      continue;
    }

    const num = incoming === undefined || incoming === null ? spec.defaultValue : Number(incoming);
    if (!Number.isFinite(num)) {
      errors.push(`Parameter "${spec.name}" must be a finite number (unit: ${spec.unit}).`);
      continue;
    }
    if (num < spec.min || num > spec.max) {
      errors.push(
        `Parameter "${spec.name}"=${num} ${spec.unit} is outside valid range [${spec.min}, ${spec.max}] ${spec.unit}.`
      );
      continue;
    }
    values[spec.name] = num;
  }

  return { ok: errors.length === 0, values, errors };
}

// ── STATISTICAL SUMMARY HELPER ───────────────────────────────────────────────────────────────

export function computeSeriesStats(
  series: Array<{ values: Record<string, number> }>,
  keys: string[]
): Record<string, { min: number; max: number; mean: number; variance: number }> {
  const out: Record<string, { min: number; max: number; mean: number; variance: number }> = {};
  if (!series.length) return out;
  for (const k of keys) {
    const vals = series.map((p) => p.values[k]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (!vals.length) continue;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    const variance = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length;
    out[k] = {
      min: Number(min.toFixed(5)),
      max: Number(max.toFixed(5)),
      mean: Number(mean.toFixed(5)),
      variance: Number(variance.toFixed(5)),
    };
  }
  return out;
}

// ── SEMANTIC TOPIC -> SCIENCE MODEL ROUTER (M7.9 ALIGNED) ────────────────────────────────────

export type M85ScienceRoute = {
  domain: M85ScienceDomain;
  modelId: string;
  rationale: string;
  /** false when no science keyword matched and the physics default was used. Callers must NOT treat that as real physics. */
  matched: boolean;
};

export function detectScienceExperimentForTopic(topic: string): M85ScienceRoute {
  const matched = matchScienceRouteForTopic(topic);
  if (matched) return { ...matched, matched: true };
  return {
    domain: "physics",
    modelId: "phys_projectile_motion",
    rationale: "No physics/chemistry/biology/earth-space keyword matched; legacy projectile default (do not use for non-physics topics).",
    matched: false,
  };
}

/**
 * Classifies topics that do NOT match any science model keyword (e.g. Euler identity, Huffman coding,
 * Diffie-Hellman) into their real domain so they never inherit the physics projectile fallback.
 * Returns null when nothing matches.
 */
export function classifyNonScienceTopicDomain(topic: string): string | null {
  const f = topic.toLowerCase();
  // Kinh tế/tài chính phải nhận diện trước mọi fallback khoa học: "phần trăm"
  // chứa "ph" + nguyên âm có dấu nên regex \bph\b kiểu ASCII từng kéo chủ đề
  // đô la/dự trữ ngoại hối vào chemistry (bug 2026-12-15). Fold dấu để khớp
  // cả bản có dấu lẫn không dấu.
  const folded = f.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  if (/\b(do la|dollar|du tru ngoai hoi|ngoai hoi|ty gia|ty trong|lam phat|ngan hang trung uong|chinh sach tien te|tien te|kinh te|thi truong chung khoan|co phieu|trai phieu|lai suat|exchange rate|foreign exchange|fx reserves?|reserve currency|central bank|inflation|monetary policy|gdp|recession|stock market)\b/.test(folded)) return "economics";
  if (/huffman|bloom\s*filter|trie|prefix\s*tree|knapsack|dynamic\s*programming|consistent\s*hashing/.test(f)) return "algorithms";
  if (/monte\s*carlo|euler'?s?\s*identity|monty\s*hall|mandelbrot|fractal|central\s*limit|bell\s*curve/.test(f)) return "mathematics";
  if (/gradient\s*descent|k-?means|unsupervised\s*cluster|diffusion\s*model|q-?learning|markov\s*decision|convolutional|\bcnn\b|neural\s*network|backprop|transformer|self-?attention|\bllm\b|deep\s*learning|machine\s*learning|reinforcement\s*learning|perceptron/.test(f)) return "ai";
  if (/action\s*potential|neuron\s*action|mrna\s*vaccine|atp\s*synthase|epigenetics/.test(f)) return "biology";
  if (/catalyst|activation\s*energy|solid-?state\s*battery|lithium\s*ion|hydrogen\s*bonding|electrolysis/.test(f)) return "chemistry";
  if (/gravitational\s*lensing|neutron\s*star|pulsar|cosmic\s*microwave|lagrange\s*point/.test(f)) return "astronomy";
  if (/diffie-?hellman|key\s*exchange|zero\s*knowledge|elliptic\s*curve|merkle\s*tree/.test(f)) return "cryptography";
  if (/doppler\s*effect|time\s*dilation|special\s*relativity|superconduct|bernoulli|nuclear\s*fusion/.test(f)) return "physics";
  return null;
}

export function isChemistryOrbitalTopic(topic: string): boolean {
  const t = topic.toLowerCase();
  return (
    /\b(molecular|atomic|electron|hybrid|bonding|antibonding|sp[23]?)\s+orbitals?\b/.test(t) ||
    /\borbital\s+hybridization\b/.test(t) ||
    /\bhybridization\s+of\s+(?:atomic\s+)?orbitals?\b/.test(t) ||
    /obitan\s*(?:ph[aâ]n\s*t[uửư]|nguy[eê]n\s*t[uửư]|lai\s*h[oó]a)|lai\s*h[oó]a\s*obitan/.test(t)
  );
}

export function isAstronomyOrbitalTopic(topic: string): boolean {
  if (isChemistryOrbitalTopic(topic)) return false;
  const t = topic.toLowerCase();
  return /solar\s*system|kepler|planetary\s*orbit|orbital\s*mechanics|\bplanets?\b|black\s*hole|event\s*horizon|schwarzschild|\bgalax(?:y|ies)\b|\bastronomy\b|h[eệ]\s*m[aặ]t\s*tr[oờ]i|qu[yỹ]\s*[dđ][aạ]o\s*h[aà]nh\s*tinh|thi[eê]n\s*v[aă]n|h[oố]\s*[dđ]en|l[oỗ]\s*[dđ]en|ch[aâ]n\s*tr[oờ]i\s*s[uự]\s*ki[eệ]n|h[aà]nh\s*tinh/.test(
    t
  );
}

function matchScienceRouteForTopic(topic: string): { domain: M85ScienceDomain; modelId: string; rationale: string } | null {
  const t = topic.toLowerCase();

  // Negative guards for non-biological/non-chemical/non-orbital homographs:
  // "database" is CS (not acid/base), "solar cell" / "fuel cell" / "battery cell" is physics/engineering (not biological cell),
  // "molecular orbital" / "atomic orbital" is chemistry (not planetary orbit).
  const isSolarOrBatteryCell = /\b(solar|photovoltaic|fuel|battery|electrochemical|spreadsheet)\s+cells?\b/.test(t);
  const isMolecularOrbital = isChemistryOrbitalTopic(t);
  const isDatabaseTerm = /\b(database|codebase|knowledge\s+base|base[\s-]*pair|base[\s-]*rate|base\s+2|base\s+10|based)\b/.test(t);

  // Biology first for unambiguous biological terms (e.g. photosynthesis shouldn't match physics energy!)
  if (/photosynthesis|quang hợp|quang hop|chloroplast|diếp lục|diệp lục/i.test(t)) {
    return { domain: "biology", modelId: "bio_photosynthesis", rationale: "Detected Photosynthesis / Plant Physiology." };
  }
  if (/\bdna\b|\brna\b|replication|nhân đôi|transcription|translation|codon|genetic code|phiên mã|dịch mã/i.test(t)) {
    return { domain: "biology", modelId: "bio_dna_replication", rationale: "Detected DNA Replication & Protein Synthesis." };
  }
  if (/hardy|weinberg|allele|genetic drift|natural selection|tiến hóa|chọn lọc tự nhiên|population genetics/i.test(t)) {
    return { domain: "biology", modelId: "bio_population_genetics", rationale: "Detected Population Genetics & Evolution." };
  }
  if (!isSolarOrBatteryCell && /\bcells?\b|tế bào|te bao|mitochondria|organelle|bào quan|\bnucleus\b/i.test(t)) {
    return { domain: "biology", modelId: "bio_cell_structure", rationale: "Detected Cell Structure & Organelles." };
  }

  // Chemistry
  if (/balance|cân bằng phương trình|phản ứng hóa học|phan ung hoa hoc|stoichiometry|chemical reaction|chemical equation/i.test(t)) {
    return { domain: "chemistry", modelId: "chem_equation_balancer", rationale: "Detected Chemical Reactions & Stoichiometric Equation Balancing." };
  }
  if (/arrhenius|kinetics|reaction rate|tốc độ phản ứng|catalyst|xúc tác|activation energy/i.test(t)) {
    return { domain: "chemistry", modelId: "chem_reaction_kinetics", rationale: "Detected Reaction Kinetics." };
  }
  // pH phải là token thật ("pH", "thang do pH", "pH scale"): \bph\b trên text
  // hạ thường khớp "phần" (ph + ầ không phải \w ASCII) — nguồn bug chemistry.
  if (!isDatabaseTerm && (/\bpH\b/.test(topic) || /thang\s*(?:đo|do)\s*ph\b|ph\s*scale|\bacids?\b|\bbases?\b|\balkali\b|axit|bazơ|neutralization|trung hòa|dilution/i.test(t))) {
    return { domain: "chemistry", modelId: "chem_acids_bases", rationale: "Detected Acids, Bases & pH." };
  }
  if (isMolecularOrbital || /chemical\s+bond|covalent|ionic\s+bond|\batom\b|\batoms\b|nguyên tử|nguyen tu|electron shell|periodic|proton|neutron|bohr/i.test(t)) {
    return { domain: "chemistry", modelId: "chem_atomic_structure", rationale: "Detected Atomic/Molecular Structure & Bonding." };
  }

  // Earth & Space Science (strictly exclude molecular/atomic orbitals and solar cells)
  if (!isMolecularOrbital && !isSolarOrBatteryCell && isAstronomyOrbitalTopic(t)) {
    return { domain: "earth_space", modelId: "space_planetary_orbit", rationale: "Detected Planetary Orbits & Keplerian Mechanics." };
  }
  if (/climate|khí hậu|greenhouse|nhà kính|albedo|energy balance|nhiệt độ trái đất/i.test(t)) {
    return { domain: "earth_space", modelId: "space_climate_balance", rationale: "Detected Climate Radiative Energy Balance." };
  }
  if (/season|mùa|lunar|mặt trăng|day and night|ngày và đêm/i.test(t)) {
    return { domain: "earth_space", modelId: "space_seasons_lunar", rationale: "Detected Earth Seasons & Lunar Phases." };
  }

  // Physics
  if (/pendulum|con lắc|con lac|harmonic|dao động điều hòa/i.test(t)) {
    return { domain: "physics", modelId: "phys_pendulum", rationale: "Detected Pendulum & Harmonic Motion." };
  }
  if (/ideal gas|khí lý tưởng|khi ly tuong|boyle|charles|pv\s*=\s*nrt|thermodynamics|nhiệt động/i.test(t)) {
    return { domain: "physics", modelId: "phys_ideal_gas", rationale: "Detected Thermodynamics & Ideal Gas Law." };
  }
  if (isSolarOrBatteryCell || /circuit|mạch điện|mach dien|ohm|resistor|điện trở|voltage|current|faraday|electromagnetic|induction|photovoltaic/i.test(t)) {
    return { domain: "physics", modelId: "phys_electric_circuit", rationale: "Detected Electricity, Electromagnetism, Photovoltaic or Circuit Physics." };
  }
  if (/collision|va chạm|va cham|momentum|động lượng|dong luong/i.test(t)) {
    return { domain: "physics", modelId: "phys_collision", rationale: "Detected Momentum Conservation & Collisions." };
  }
  if (/newton|định luật newton|dinh luat newton|force|f\s*=\s*ma|friction|ma sát|acceleration/i.test(t)) {
    return { domain: "physics", modelId: "phys_newton_second_law", rationale: "Detected Newton's Second Law (F = ma)." };
  }
  if (/projectile|ném xiên|nem xien|free fall|rơi tự do|roi tu do|trajectory/i.test(t)) {
    return { domain: "physics", modelId: "phys_projectile_motion", rationale: "Detected Projectile Motion & Kinematics." };
  }

  // No science keyword matched: caller decides the fallback (see detectScienceExperimentForTopic).
  return null;
}
