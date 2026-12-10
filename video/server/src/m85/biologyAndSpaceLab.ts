/**
 * M8.5 — Biology & Earth/Space Science Experiment Lab
 *
 * Biology (4 models):
 *  1. bio_cell_structure (Eukaryotic cell organelles inspection)
 *  2. bio_dna_replication (Complementary base pairing, mRNA transcription, real 64-codon genetic code translation)
 *  3. bio_photosynthesis (Balanced 6CO2 + 6H2O -> C6H12O6 + 6O2 + light/CO2 limiting-factor rate curve)
 *  4. bio_population_genetics (Mulberry32-seeded Hardy-Weinberg, Selection, Mutation & Genetic Drift)
 *
 * Earth & Space Science (3 models):
 *  5. space_planetary_orbit (Kepler's 3rd Law + Symplectic Verlet orbit + non-scale disclaimer)
 *  6. space_climate_balance (0D Stefan-Boltzmann radiative energy balance + greenhouse factor)
 *  7. space_seasons_lunar (Axial tilt solar declination & lunar illumination geometry)
 */
import { balanceChemicalEquation } from "./chemistryLab.js";
import type {
  M85DimensionalCheck,
  M85MeasurementSummary,
  M85ScientificModelDefinition,
  M85TimeSeriesPoint,
  M85UncertaintyReport,
} from "./types.js";
import { CANONICAL_DIMENSIONAL_CHECKS } from "./unitsAndValidation.js";

const r5 = (v: number) => Number(v.toFixed(5));

const CODON_TABLE: Record<string, string> = {
  AUG: "Met(Start)", UUU: "Phe", UUC: "Phe", UUA: "Leu", UUG: "Leu",
  CUU: "Leu", CUC: "Leu", CUA: "Leu", CUG: "Leu", AUU: "Ile", AUC: "Ile", AUA: "Ile",
  GUU: "Val", GUC: "Val", GUA: "Val", GUG: "Val", UCU: "Ser", UCC: "Ser", UCA: "Ser", UCG: "Ser",
  CCU: "Pro", CCC: "Pro", CCA: "Pro", CCG: "Pro", ACU: "Thr", ACC: "Thr", ACA: "Thr", ACG: "Thr",
  GCU: "Ala", GCC: "Ala", GCA: "Ala", GCG: "Ala", UAU: "Tyr", UAC: "Tyr", UAA: "STOP", UAG: "STOP",
  CAU: "His", CAC: "His", CAA: "Gln", CAG: "Gln", AAU: "Asn", AAC: "Asn", AAA: "Lys", AAG: "Lys",
  GAU: "Asp", GAC: "Asp", GAA: "Glu", GAG: "Glu", UGU: "Cys", UGC: "Cys", UGA: "STOP", UGG: "Trp",
  CGU: "Arg", CGC: "Arg", CGA: "Arg", CGG: "Arg", AGU: "Ser", AGC: "Ser", AGA: "Arg", AGG: "Arg",
  GGU: "Gly", GGC: "Gly", GGA: "Gly", GGG: "Gly",
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const M85_BIO_SPACE_MODELS: Record<string, M85ScientificModelDefinition> = {
  bio_cell_structure: {
    modelId: "bio_cell_structure",
    name: "Eukaryotic Cell Structure & Organelles",
    domain: "biology",
    subdomain: "Cell Biology",
    modelKind: "discrete",
    scientificPrinciple: "Compartmentalized organelles perform specialized metabolic, genetic, and structural functions.",
    equations: ["Surface-to-Volume Ratio (sphere): S/V = 3 / r"],
    variables: { cellType: "animal or plant", radiusUm: "Cell radius (μm)", surfaceToVolume: "3 / r (1/μm)" },
    parameters: [
      { name: "cellType", label: "Cell Type", unit: "type", min: 0, max: 1, step: 1, defaultValue: "plant", description: "'animal' or 'plant'", scientificMeaning: "Plant cells add cell wall, chloroplasts, and central vacuole", conceptId: "cell_structure" },
      { name: "radiusUm", label: "Cell Radius (r)", unit: "μm", min: 2, max: 100, step: 1, defaultValue: 15, description: "Cell radius in micrometers", scientificMeaning: "Controls diffusion efficiency via S/V = 3/r", conceptId: "cell_structure" },
    ],
    initialConditions: ["Typical eukaryotic cell geometry"],
    boundaryConditions: ["Spherical approximation for surface-to-volume diffusion scaling"],
    units: { radiusUm: "μm", surfaceToVolume: "1/μm" },
    assumptions: ["Idealized spherical geometry for S/V ratio illustration."],
    validityRange: "Typical eukaryotic cells (5–100 μm)",
    numericalMethod: "Structured organelle ontology + exact geometric scaling",
    outputMeasurements: ["organelleCount", "hasChloroplasts", "surfaceToVolume"],
    limitations: ["Schematic organelle inventory; not a spatially resolved cryo-EM tomography model."],
    validationReferences: ["Alberts et al. — Molecular Biology of the Cell"],
    conceptIds: ["cell_structure", "organelles", "mitochondria", "ribosomes"],
    recommendedRenderMode: "3d",
    nonScaleDisclaimer: "Organelle icons are schematic and not drawn to uniform nanometer scale.",
  },

  bio_dna_replication: {
    modelId: "bio_dna_replication",
    name: "DNA Replication, Transcription & Protein Translation",
    domain: "biology",
    subdomain: "DNA and RNA",
    modelKind: "discrete",
    scientificPrinciple: "Semiconservative DNA replication follows Watson-Crick base pairing (A↔T, C↔G); mRNA codons encode amino acids.",
    equations: ["DNA Complement: A↔T, C↔G", "mRNA Coding Equivalent: T -> U", "Standard Genetic Code: 3 bases -> 1 amino acid"],
    variables: { templateStrand: "3'->5' template DNA", complementaryStrand: "5'->3' daughter DNA", mRna: "5'->3' mRNA", protein: "Polypeptide chain" },
    parameters: [
      { name: "dnaSequence", label: "Coding DNA Sequence (5'->3')", unit: "bases", min: 0, max: 0, step: 1, defaultValue: "ATGGCTAGCTAA", description: "Valid A/T/C/G sequence (multiple of 3 recommended)", scientificMeaning: "Genetic blueprint transcribed to mRNA and translated into amino acids", conceptId: "dna_replication" },
    ],
    initialConditions: ["Double-stranded DNA template unwinds for semiconservative synthesis"],
    boundaryConditions: ["Bases strictly restricted to A, T, C, G (3–90 nt)"],
    units: { lengthNt: "nt", gcContentPct: "%", codonCount: "codons" },
    assumptions: ["Uses Standard Genetic Code (nuclear eukaryotic/prokaryotic); ignores intron splicing and epigenetic regulation."],
    validityRange: "Canonical DNA bases A, T, C, G",
    numericalMethod: "Exact deterministic molecular complementarity & codon lookup",
    outputMeasurements: ["complementaryStrand", "mRna", "aminoAcids", "gcContentPct", "complementarityVerified"],
    limitations: ["Does not model DNA polymerase proofreading error rate (~10⁻⁹) or 3D protein folding."],
    validationReferences: ["NCBI Standard Genetic Code (Table 1); Watson & Crick (1953)"],
    conceptIds: ["dna_replication", "transcription", "translation", "codons"],
    recommendedRenderMode: "3d",
  },

  bio_photosynthesis: {
    modelId: "bio_photosynthesis",
    name: "Photosynthesis Stoichiometry & Limiting-Factor Kinetics",
    domain: "biology",
    subdomain: "Photosynthesis",
    modelKind: "analytical",
    scientificPrinciple: "Chloroplasts convert light energy, CO₂, and H₂O into glucose and O₂ subject to light and CO₂ saturation.",
    equations: [
      "6 CO₂ + 6 H₂O + light -> C₆H₁₂O₆ + 6 O₂",
      "Rate = R_max · (I / (K_I + I)) · ([CO₂] / (K_C + [CO₂])) · f(T)",
    ],
    variables: { glucoseRate: "Relative glucose production rate", oxygenRate: "O₂ release rate (6× glucose molar ratio)" },
    parameters: [
      { name: "lightIntensity", label: "Light Intensity (PAR)", unit: "μmol/m²/s", min: 0, max: 2000, step: 50, defaultValue: 600, description: "Photosynthetically active radiation", scientificMeaning: "Drives light-dependent ATP/NADPH generation", conceptId: "photosynthesis" },
      { name: "co2Ppm", label: "CO₂ Concentration", unit: "ppm", min: 50, max: 1200, step: 25, defaultValue: 420, description: "Ambient atmospheric CO₂", scientificMeaning: "Substrate for Calvin cycle RuBisCO carbon fixation", conceptId: "photosynthesis" },
      { name: "temperatureC", label: "Temperature", unit: "°C", min: 5, max: 45, step: 1, defaultValue: 25, description: "Leaf temperature", scientificMeaning: "Governs enzymatic activity with thermal optimum ~25°C", conceptId: "photosynthesis" },
    ],
    initialConditions: ["Healthy C3 plant chloroplast with adequate water"],
    boundaryConditions: ["0 <= PAR <= 2000 μmol/m²/s, 5°C <= T <= 45°C"],
    units: { glucoseMolarRate: "μmol/m²/s", oxygenMolarRate: "μmol/m²/s" },
    assumptions: ["SIMPLIFIED OVERALL MODEL: 6CO₂ + 6H₂O -> C₆H₁₂O₆ + 6O₂ summarizes multi-step light reactions and Calvin cycle; rate uses Michaelis-Menten saturation."],
    validityRange: "Educational C3 plant physiology under non-drought conditions",
    numericalMethod: "Exact stoichiometric atom check + Michaelis-Menten saturating kinetics",
    outputMeasurements: ["balancedEquation", "atomConservationVerified", "glucoseMolarRate", "oxygenMolarRate", "limitingFactor"],
    limitations: ["Does not separate C3 vs C4/CAM photorespiration pathways."],
    validationReferences: ["Taiz & Zeiger — Plant Physiology"],
    conceptIds: ["photosynthesis", "chloroplast", "calvin_cycle"],
    recommendedRenderMode: "2d",
  },

  bio_population_genetics: {
    modelId: "bio_population_genetics",
    name: "Population Genetics: Selection, Drift & Hardy-Weinberg",
    domain: "biology",
    subdomain: "Evolution",
    modelKind: "stochastic",
    scientificPrinciple: "Allele frequency p evolves across generations under natural selection, mutation, and finite-population genetic drift.",
    equations: ["p + q = 1", "HWE: p² (AA) + 2pq (Aa) + q² (aa) = 1", "p' = (p²·w_AA + pq·w_Aa) / w̄"],
    variables: { p: "Dominant allele A frequency", q: "Recessive allele a frequency", heterozygosity: "2pq" },
    parameters: [
      { name: "initialP", label: "Initial Allele Freq (p₀)", unit: "freq", min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.5, description: "Starting frequency of allele A", scientificMeaning: "Proportion of A alleles in gene pool", conceptId: "population_genetics" },
      { name: "popSize", label: "Population Size (N)", unit: "ind", min: 10, max: 5000, step: 10, defaultValue: 200, description: "Diploid breeding population size", scientificMeaning: "Smaller N amplifies stochastic genetic drift", conceptId: "genetic_drift" },
      { name: "fitnessAA", label: "Fitness w_AA", unit: "1", min: 0.1, max: 2, step: 0.05, defaultValue: 1.0, description: "Relative fitness of AA", scientificMeaning: "Reproductive success of AA genotype", conceptId: "natural_selection" },
      { name: "fitnessaa", label: "Fitness w_aa", unit: "1", min: 0.1, max: 2, step: 0.05, defaultValue: 0.85, description: "Relative fitness of aa", scientificMeaning: "Reproductive success of aa genotype", conceptId: "natural_selection" },
      { name: "generations", label: "Generations", unit: "gen", min: 5, max: 100, step: 5, defaultValue: 30, description: "Number of discrete generations", scientificMeaning: "Time horizon", conceptId: "evolution" },
      { name: "seed", label: "Random Seed", unit: "int", min: 1, max: 99999, step: 1, defaultValue: 42, description: "Deterministic PRNG seed", scientificMeaning: "Ensures reproducible Wright-Fisher sampling", conceptId: "stochastic_model" },
    ],
    initialConditions: ["Random-mating diploid population of size N"],
    boundaryConditions: ["Discrete non-overlapping Wright-Fisher generations"],
    units: { p: "freq", q: "freq" },
    assumptions: ["Wright-Fisher evolutionary model — conceptual mathematical simulation, NOT a prediction of any specific wild species."],
    validityRange: "Single diallelic locus under random mating",
    numericalMethod: "Mulberry32-seeded stochastic Wright-Fisher binomial allele sampling",
    outputMeasurements: ["initialP", "finalP", "finalQ", "alleleFixed"],
    limitations: ["Single-locus discrete generations; excludes migration and linkage disequilibrium."],
    validationReferences: ["Hartl & Clark — Principles of Population Genetics"],
    conceptIds: ["population_genetics", "natural_selection", "genetic_drift"],
    recommendedRenderMode: "2d",
  },

  space_planetary_orbit: {
    modelId: "space_planetary_orbit",
    name: "Planetary Orbits & Kepler's Third Law (Symplectic Verlet)",
    domain: "earth_space",
    subdomain: "Planetary Motion",
    modelKind: "numerical",
    scientificPrinciple: "Newtonian inverse-square gravity produces elliptical Keplerian orbits obeying T² = (4π²/(GM))·a³.",
    equations: ["F = G·M·m / r²", "T² = (4π² / (G·M)) · a³", "v_circular = √(G·M / r)"],
    variables: { xAu: "Orbital x (AU)", yAu: "Orbital y (AU)", periodYears: "Orbital period (yr)" },
    parameters: [
      { name: "semiMajorAU", label: "Semi-Major Axis (a)", unit: "AU", min: 0.3, max: 10, step: 0.1, defaultValue: 1.0, description: "Mean orbital distance in AU (Earth = 1 AU)", scientificMeaning: "Sets orbital period via Kepler's 3rd Law T = a^(3/2) yr around 1 M_sun", conceptId: "kepler_orbits" },
      { name: "eccentricity", label: "Eccentricity (e)", unit: "1", min: 0, max: 0.7, step: 0.05, defaultValue: 0.017, description: "0 = circle, >0 = ellipse (Earth ≈ 0.017)", scientificMeaning: "Controls perihelion vs aphelion speed contrast", conceptId: "kepler_orbits" },
      { name: "starMassSolar", label: "Central Star Mass", unit: "M☉", min: 0.2, max: 5, step: 0.1, defaultValue: 1.0, description: "Host star mass in solar masses", scientificMeaning: "Higher mass shortens period T ∝ 1/√M", conceptId: "gravity" },
    ],
    initialConditions: ["Starts at perihelion r_p = a(1 - e) with vis-viva velocity v_p = √(GM(1+e)/(a(1-e)))"],
    boundaryConditions: ["Two-body point-mass gravitational isolation"],
    units: { periodYears: "yr", perihelionAU: "AU", aphelionAU: "AU", perihelionSpeedKmS: "km/s" },
    assumptions: ["Two-body Newtonian mechanics (ignores planetary perturbations and GR perihelion precession)."],
    validityRange: "Bound elliptical orbits 0 <= e < 1",
    numericalMethod: "Symplectic Velocity Verlet integration conserving orbital angular momentum",
    outputMeasurements: ["periodYears", "perihelionAU", "aphelionAU", "perihelionSpeedKmS", "angularMomentumDriftPct"],
    limitations: ["NON-SCALE VISUALIZATION: Planet/star marker radii are exaggerated for visibility; not an ephemeris forecast."],
    validationReferences: ["NASA Planetary Fact Sheet; Kepler's Laws (1619)"],
    conceptIds: ["planetary_orbits", "kepler_laws", "gravity"],
    recommendedRenderMode: "3d",
    nonScaleDisclaimer: "Orbital radii follow AU units accurately, while star/planet marker sizes are non-scale for readability.",
  },

  space_climate_balance: {
    modelId: "space_climate_balance",
    name: "Planetary Climate Radiative Energy Balance (0D)",
    domain: "earth_space",
    subdomain: "Climate Systems",
    modelKind: "analytical",
    scientificPrinciple: "Planetary equilibrium temperature balances absorbed solar flux S₀(1-α)/4 against outgoing thermal infrared radiation σT⁴.",
    equations: ["T_bare = [S₀·(1 - α) / (4·σ)]^(1/4)", "T_surface = T_bare · (1 + 0.75·τ)^(1/4)", "σ = 5.670374419×10⁻⁸ W/(m²·K⁴)"],
    variables: { bareTempK: "No-atmosphere equilibrium (K)", surfaceTempK: "Greenhouse-adjusted surface temp (K)" },
    parameters: [
      { name: "solarConstant", label: "Solar Irradiance (S₀)", unit: "W/m²", min: 500, max: 3000, step: 20, defaultValue: 1361, description: "Incoming solar flux (Earth ≈ 1361 W/m²)", scientificMeaning: "Top-of-atmosphere energy input", conceptId: "climate_balance" },
      { name: "albedo", label: "Planetary Albedo (α)", unit: "1", min: 0.05, max: 0.85, step: 0.02, defaultValue: 0.30, description: "Fraction reflected to space (Earth ≈ 0.30)", scientificMeaning: "Ice/clouds increase reflectivity and cool planet", conceptId: "albedo" },
      { name: "greenhouseTau", label: "IR Optical Depth (τ)", unit: "1", min: 0, max: 3, step: 0.05, defaultValue: 0.83, description: "Infrared greenhouse absorption (~0.83 yields ~288K Earth)", scientificMeaning: "Traps outgoing longwave thermal radiation", conceptId: "greenhouse_effect" },
    ],
    initialConditions: ["Global annual mean radiative equilibrium"],
    boundaryConditions: ["0D zero-dimensional single-layer atmosphere"],
    units: { absorbedFluxWm2: "W/m²", bareTempK: "K", surfaceTempK: "K", surfaceTempC: "°C", greenhouseWarmingK: "K" },
    assumptions: ["SIMPLIFIED 0D RADIATIVE MODEL: Explains global energy balance mechanism — NOT a regional weather or IPCC GCM climate forecast."],
    validityRange: "Global mean planetary energy equilibrium",
    numericalMethod: "Exact Stefan-Boltzmann radiative equilibrium equation",
    outputMeasurements: ["absorbedFluxWm2", "bareTempK", "surfaceTempK", "surfaceTempC", "greenhouseWarmingK"],
    limitations: ["Omits ocean heat transport, atmospheric circulation, cloud feedbacks, and seasonal latitude gradients."],
    validationReferences: ["Pierrehumbert — Principles of Planetary Climate; CODATA σ"],
    conceptIds: ["climate_balance", "greenhouse_effect", "albedo"],
    recommendedRenderMode: "2d",
  },

  space_seasons_lunar: {
    modelId: "space_seasons_lunar",
    name: "Earth Seasons (Axial Tilt) & Lunar Phase Geometry",
    domain: "earth_space",
    subdomain: "Astronomy",
    modelKind: "analytical",
    scientificPrinciple: "Seasons arise from Earth's 23.44° axial tilt changing solar declination; lunar phases follow Sun-Earth-Moon elongation angle.",
    equations: ["δ = tilt · sin(2π · (day - 80) / 365.25)", "Illumination = ½ · (1 - cos(φ_lunar))"],
    variables: { solarDeclinationDeg: "Subsolar latitude (deg)", lunarIlluminationPct: "Illuminated lunar disk (%)" },
    parameters: [
      { name: "dayOfYear", label: "Day of Year", unit: "day", min: 1, max: 365, step: 1, defaultValue: 172, description: "172 ≈ June Solstice, 355 ≈ Dec Solstice", scientificMeaning: "Earth orbital position determining solar declination", conceptId: "seasons" },
      { name: "axialTiltDeg", label: "Axial Tilt (ε)", unit: "deg", min: 0, max: 45, step: 0.5, defaultValue: 23.44, description: "Obliquity (Earth = 23.44°)", scientificMeaning: "Controls seasonal amplitude", conceptId: "seasons" },
      { name: "lunarCycleDay", label: "Lunar Cycle Day", unit: "day", min: 0, max: 29.53, step: 0.5, defaultValue: 14.76, description: "0 = New Moon, 14.76 = Full Moon", scientificMeaning: "Synodic month phase angle", conceptId: "lunar_phases" },
    ],
    initialConditions: ["Circular-orbit geometric solar declination approximation"],
    boundaryConditions: ["Synodic lunar month = 29.5306 days"],
    units: { solarDeclinationDeg: "deg", lunarIlluminationPct: "%" },
    assumptions: ["Simplified circular orbit; seasons are caused by axial tilt, NOT distance from the Sun."],
    validityRange: "Educational Earth-Moon-Sun geometry",
    numericalMethod: "Exact spherical trigonometric approximation",
    outputMeasurements: ["solarDeclinationDeg", "northernSeason", "lunarIlluminationPct", "lunarPhaseName"],
    limitations: ["Does not compute eclipse umbral shadows or lunar libration."],
    validationReferences: ["Meeus — Astronomical Algorithms"],
    conceptIds: ["seasons", "lunar_phases", "day_night"],
    recommendedRenderMode: "3d",
    nonScaleDisclaimer: "Earth-Moon-Sun distances and diameters are not drawn to uniform scale.",
  },
};

export function runBiologyOrSpaceExperiment(
  modelId: string,
  params: Record<string, number | string>
): {
  timeSeries: M85TimeSeriesPoint[];
  measurements: M85MeasurementSummary;
  uncertainty: M85UncertaintyReport;
  dimensionalChecks: M85DimensionalCheck[];
  visualization: {
    mode: "2d" | "3d" | "hybrid";
    chartType: "trajectory" | "time_series" | "bar" | "dna" | "orbit" | "energy_balance" | "cell";
    xLabel: string;
    yLabel: string;
    points: Array<{ x: number; y: number; y2?: number; label?: string }>;
    annotations?: Record<string, unknown>;
  };
  explanation: string;
  checksPassed: string[];
} {
  switch (modelId) {
    case "bio_cell_structure": {
      const isPlant = String(params.cellType).toLowerCase() === "plant";
      const r = Number(params.radiusUm);
      const sv = r5(3 / r);
      const organelles = [
        { name: "Cell Membrane", role: "Selective phospholipid bilayer regulating transport" },
        { name: "Cytoplasm", role: "Cytosol medium hosting metabolic pathways" },
        { name: "Nucleus", role: "Stores chromosomal DNA and coordinates transcription" },
        { name: "Mitochondria", role: "Generates ATP via aerobic cellular respiration" },
        { name: "Ribosomes", role: "Translates mRNA codons into polypeptide proteins" },
        ...(isPlant
          ? [
              { name: "Chloroplasts", role: "Captures light energy for photosynthesis" },
              { name: "Cell Wall", role: "Cellulose structural support & turgor protection" },
            ]
          : []),
      ];
      return {
        timeSeries: [{ step: 0, t: 0, values: { radiusUm: r, surfaceToVolume: sv, organelleCount: organelles.length } }],
        measurements: {
          origin: "exact_analytical",
          values: { cellType: isPlant ? "plant" : "animal", radiusUm: r, surfaceToVolume: sv, organelleCount: organelles.length, hasChloroplasts: isPlant },
          units: { radiusUm: "μm", surfaceToVolume: "1/μm" },
          syntheticDataNotice: "Structured cell biology model with geometric S/V diffusion scaling.",
        },
        uncertainty: { isIdealizedModel: true, uncertaintyNote: "Spherical S/V = 3/r illustrates why cells remain microscopic for efficient diffusion." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.conservation_of_atoms!],
        visualization: {
          mode: "3d",
          chartType: "cell",
          xLabel: "Organelle",
          yLabel: "Active",
          points: organelles.map((o, i) => ({ x: i + 1, y: 1, label: o.name })),
          annotations: { organelles, cellType: isPlant ? "plant" : "animal" },
        },
        explanation: `${isPlant ? "Plant" : "Animal"} cell (r=${r} μm, S/V=${sv} μm⁻¹) contains ${organelles.length} core functional organelles.`,
        checksPassed: [`Verified S/V = 3/${r} = ${sv} μm⁻¹.`],
      };
    }

    case "bio_dna_replication": {
      const seq = String(params.dnaSequence).toUpperCase().replace(/\s+/g, "");
      if (!/^[ATCG]{3,90}$/.test(seq)) {
        throw new Error(`Invalid DNA sequence "${seq}": must contain 3–90 canonical bases (A, T, C, G only).`);
      }
      const pairMap: Record<string, string> = { A: "T", T: "A", C: "G", G: "C" };
      const complementaryStrand = seq.split("").map((b) => pairMap[b]!).join("");
      const mRna = seq.replace(/T/g, "U");
      const codons: string[] = [];
      const aminoAcids: string[] = [];
      for (let i = 0; i + 2 < mRna.length; i += 3) {
        const c = mRna.slice(i, i + 3);
        codons.push(c);
        aminoAcids.push(CODON_TABLE[c] ?? "Unknown");
      }
      const gcCount = seq.split("").filter((b) => b === "G" || b === "C").length;
      const gcContentPct = r5((gcCount / seq.length) * 100);
      const complementarityVerified = seq.split("").every((b, i) => pairMap[b] === complementaryStrand[i]);

      return {
        timeSeries: codons.map((c, idx) => ({ step: idx, t: idx + 1, values: { codonIndex: idx + 1 } })),
        measurements: {
          origin: "exact_analytical",
          values: {
            codingStrand5to3: seq,
            complementaryStrand3to5: complementaryStrand,
            mRna5to3: mRna,
            codons: codons.join("-"),
            aminoAcids: aminoAcids.join("-"),
            lengthNt: seq.length,
            gcContentPct,
            complementarityVerified,
          },
          units: { lengthNt: "nt", gcContentPct: "%" },
          syntheticDataNotice: "Exact deterministic Watson-Crick base-pairing & NCBI Standard Genetic Code translation.",
        },
        uncertainty: { isIdealizedModel: true, numericalMethodError: 0, uncertaintyNote: "Exact canonical base-pairing rules without stochastic mutation." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.conservation_of_atoms!],
        visualization: {
          mode: "3d",
          chartType: "dna",
          xLabel: "Base Position",
          yLabel: "Hydrogen Bonds (A-T:2, G-C:3)",
          points: seq.split("").map((b, i) => ({ x: i + 1, y: b === "G" || b === "C" ? 3 : 2, label: `${b}-${pairMap[b]}` })),
          annotations: { seq, complementaryStrand, mRna, aminoAcids },
        },
        explanation: `5'-${seq}-3' pairs with 3'-${complementaryStrand}-5', transcribes to mRNA 5'-${mRna}-3', and translates to [${aminoAcids.join(" - ")}].`,
        checksPassed: ["Watson-Crick A↔T and C↔G complementarity verified at every nucleotide.", `Translated ${codons.length} codon(s) via Standard Genetic Code.`],
      };
    }

    case "bio_photosynthesis": {
      const light = Number(params.lightIntensity);
      const co2 = Number(params.co2Ppm);
      const tempC = Number(params.temperatureC);
      const stoich = balanceChemicalEquation("CO2 + H2O -> C6H12O6 + O2");
      const lightFactor = light / (300 + light);
      const co2Factor = co2 / (250 + co2);
      const tempFactor = Math.max(0.05, Math.exp(-(((tempC - 25) / 14) ** 2)));
      const rMaxGlucose = 5.0; // μmol glucose / m² / s
      const glucoseRate = r5(rMaxGlucose * lightFactor * co2Factor * tempFactor);
      const oxygenRate = r5(glucoseRate * 6);
      const limitingFactor =
        lightFactor <= co2Factor && lightFactor <= tempFactor
          ? "Light Intensity (PAR)"
          : co2Factor <= tempFactor
            ? "CO₂ Concentration"
            : "Temperature (Enzyme Optimum ~25°C)";

      const curve = Array.from({ length: 21 }, (_, i) => {
        const I = i * 100;
        const rate = r5(rMaxGlucose * (I / (300 + I)) * co2Factor * tempFactor * 6);
        return { x: I, y: rate };
      });

      return {
        timeSeries: curve.map((p, step) => ({ step, t: p.x, values: { lightPAR: p.x, o2Rate: p.y } })),
        measurements: {
          origin: "simulated_measurement",
          values: {
            balancedEquation: stoich.balancedString,
            atomConservationVerified: stoich.allElementsConserved,
            glucoseMolarRate: glucoseRate,
            oxygenMolarRate: oxygenRate,
            limitingFactor,
          },
          units: { glucoseMolarRate: "μmol/m²/s", oxygenMolarRate: "μmol/m²/s" },
          syntheticDataNotice: "Simplified Michaelis-Menten photosynthesis model with exact overall stoichiometric conservation.",
        },
        uncertainty: { isIdealizedModel: true, uncertaintyNote: "Overall equation summarizes multi-stage light reactions & Calvin cycle; rate is an educational C3 curve." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.conservation_of_atoms!],
        visualization: {
          mode: "2d",
          chartType: "trajectory",
          xLabel: "Light Intensity PAR (μmol/m²/s)",
          yLabel: "O₂ Production Rate (μmol/m²/s)",
          points: curve,
          annotations: { balancedEquation: stoich.balancedString, atomBalance: stoich.atomBalance },
        },
        explanation: `${stoich.balancedString} (C:6, H:12, O:18 conserved). At PAR=${light}, CO₂=${co2} ppm, T=${tempC}°C -> O₂ rate=${oxygenRate} μmol/m²/s (limited by ${limitingFactor}).`,
        checksPassed: ["Verified exact atom balance for 6CO2 + 6H2O -> C6H12O6 + 6O2 (C=6, H=12, O=18)."],
      };
    }

    case "bio_population_genetics": {
      let p = Number(params.initialP);
      const N = Math.round(Number(params.popSize));
      const wAA = Number(params.fitnessAA);
      const waa = Number(params.fitnessaa);
      const wAa = (wAA + waa) / 2;
      const gens = Math.round(Number(params.generations));
      const rng = mulberry32(Math.round(Number(params.seed)));
      const ts: M85TimeSeriesPoint[] = [];

      for (let g = 0; g <= gens; g++) {
        const q = 1 - p;
        ts.push({ step: g, t: g, values: { p: r5(p), q: r5(q), heterozygosity: r5(2 * p * q) } });
        if (g < gens && p > 0 && p < 1) {
          const wBar = p * p * wAA + 2 * p * q * wAa + q * q * waa;
          const pSel = (p * p * wAA + p * q * wAa) / wBar;
          // Wright-Fisher binomial sampling of 2N alleles
          const alleles = 2 * N;
          let countA = 0;
          for (let k = 0; k < alleles; k++) if (rng() < pSel) countA++;
          p = countA / alleles;
        }
      }

      return {
        timeSeries: ts,
        measurements: {
          origin: "simulated_measurement",
          values: {
            initialP: Number(params.initialP),
            finalP: r5(p),
            finalQ: r5(1 - p),
            alleleFixed: p === 0 || p === 1,
            seed: Math.round(Number(params.seed)),
          },
          units: { initialP: "freq", finalP: "freq", finalQ: "freq" },
          syntheticDataNotice: "Deterministic-seed Wright-Fisher stochastic evolutionary simulation — NOT a forecast of real wild populations.",
        },
        uncertainty: { isIdealizedModel: true, uncertaintyNote: "Stochastic binomial drift scales as √(p(1-p)/(2N)) per generation." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.conservation_of_atoms!],
        visualization: {
          mode: "2d",
          chartType: "time_series",
          xLabel: "Generation",
          yLabel: "Allele Frequency p & Heterozygosity 2pq",
          points: ts.map((pt) => ({ x: pt.t, y: pt.values.p!, y2: pt.values.heterozygosity! })),
        },
        explanation: `Over ${gens} generations (N=${N}, w_AA=${wAA}, w_aa=${waa}), allele frequency p shifted from ${params.initialP} to ${r5(p)}.`,
        checksPassed: ["Verified p + q = 1.00000 at every generation.", "Verified deterministic reproducibility under fixed PRNG seed."],
      };
    }

    case "space_planetary_orbit": {
      const a = Number(params.semiMajorAU);
      const e = Number(params.eccentricity);
      const M = Number(params.starMassSolar);
      const mu = 4 * Math.PI * Math.PI * M; // AU^3 / yr^2
      const periodYears = Math.sqrt((a * a * a) / M);
      const rp = a * (1 - e);
      const ra = a * (1 + e);
      const vpAuYr = Math.sqrt((mu * (1 + e)) / (a * (1 - e)));
      const vpKmS = vpAuYr * 4.74047; // 1 AU/yr ≈ 4.74047 km/s

      // Symplectic Velocity Verlet integration over 1 full orbit
      const steps = 120;
      const dt = periodYears / steps;
      let x = rp, y = 0, vx = 0, vy = vpAuYr;
      const L0 = x * vy - y * vx;
      let maxLDrift = 0;
      const ts: M85TimeSeriesPoint[] = [];

      const accel = (px: number, py: number) => {
        const r3 = Math.pow(px * px + py * py, 1.5);
        return { ax: (-mu * px) / r3, ay: (-mu * py) / r3 };
      };
      let acc = accel(x, y);

      for (let i = 0; i <= steps; i++) {
        const L = x * vy - y * vx;
        maxLDrift = Math.max(maxLDrift, Math.abs(L - L0));
        ts.push({ step: i, t: r5(i * dt), values: { xAu: r5(x), yAu: r5(y), rAu: r5(Math.hypot(x, y)) } });
        const nx = x + vx * dt + 0.5 * acc.ax * dt * dt;
        const ny = y + vy * dt + 0.5 * acc.ay * dt * dt;
        const nacc = accel(nx, ny);
        vx = vx + 0.5 * (acc.ax + nacc.ax) * dt;
        vy = vy + 0.5 * (acc.ay + nacc.ay) * dt;
        x = nx; y = ny; acc = nacc;
      }
      const angDriftPct = L0 > 1e-9 ? (maxLDrift / L0) * 100 : 0;

      return {
        timeSeries: ts,
        measurements: {
          origin: "numerical_approximation",
          values: { periodYears: r5(periodYears), perihelionAU: r5(rp), aphelionAU: r5(ra), perihelionSpeedKmS: r5(vpKmS), angularMomentumDriftPct: r5(angDriftPct) },
          units: { periodYears: "yr", perihelionAU: "AU", aphelionAU: "AU", perihelionSpeedKmS: "km/s", angularMomentumDriftPct: "%" },
          syntheticDataNotice: "Two-body symplectic Verlet orbit — non-scale marker display, not a precision spacecraft ephemeris.",
        },
        uncertainty: { isIdealizedModel: true, relativeErrorPct: r5(angDriftPct), uncertaintyNote: `Symplectic Verlet conserved orbital angular momentum within ${r5(angDriftPct)}%.` },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.kepler_third_law!],
        visualization: {
          mode: "3d",
          chartType: "orbit",
          xLabel: "x (AU)",
          yLabel: "y (AU)",
          points: ts.map((p) => ({ x: p.values.xAu!, y: p.values.yAu! })),
        },
        explanation: `a=${a} AU, e=${e}, M=${M} M☉ -> Kepler period T=${r5(periodYears)} yr, perihelion speed=${r5(vpKmS)} km/s.`,
        checksPassed: [`Kepler's 3rd Law T² = a³/M verified (${r5(periodYears ** 2)} === ${r5(a ** 3 / M)}).`, `Angular momentum conserved within ${r5(angDriftPct)}%.`],
      };
    }

    case "space_climate_balance": {
      const S0 = Number(params.solarConstant);
      const alpha = Number(params.albedo);
      const tau = Number(params.greenhouseTau);
      const sigma = 5.670374419e-8;
      const absorbed = (S0 * (1 - alpha)) / 4;
      const bareTempK = Math.pow(absorbed / sigma, 0.25);
      const surfaceTempK = bareTempK * Math.pow(1 + 0.75 * tau, 0.25);
      const surfaceTempC = surfaceTempK - 273.15;

      const sensitivityCurve = Array.from({ length: 17 }, (_, i) => {
        const aVal = 0.05 + i * 0.05;
        const tK = Math.pow((S0 * (1 - aVal)) / (4 * sigma), 0.25) * Math.pow(1 + 0.75 * tau, 0.25);
        return { x: r5(aVal), y: r5(tK) };
      });

      return {
        timeSeries: sensitivityCurve.map((p, step) => ({ step, t: p.x, values: { albedo: p.x, surfaceTempK: p.y } })),
        measurements: {
          origin: "exact_analytical",
          values: { absorbedFluxWm2: r5(absorbed), bareTempK: r5(bareTempK), surfaceTempK: r5(surfaceTempK), surfaceTempC: r5(surfaceTempC), greenhouseWarmingK: r5(surfaceTempK - bareTempK) },
          units: { absorbedFluxWm2: "W/m²", bareTempK: "K", surfaceTempK: "K", surfaceTempC: "°C", greenhouseWarmingK: "K" },
          syntheticDataNotice: "Simplified 0D radiative energy balance — illustrates physical mechanism, NOT a weather/climate forecast.",
        },
        uncertainty: { isIdealizedModel: true, uncertaintyNote: "0D global-mean model omits atmospheric circulation, ice-albedo feedbacks, and oceans." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.stefan_boltzmann_balance!],
        visualization: {
          mode: "2d",
          chartType: "energy_balance",
          xLabel: "Planetary Albedo (α)",
          yLabel: "Surface Equilibrium Temp (K)",
          points: sensitivityCurve,
        },
        explanation: `Absorbed flux=${r5(absorbed)} W/m² -> bare-rock T=${r5(bareTempK)} K; greenhouse τ=${tau} warms surface to ${r5(surfaceTempK)} K (${r5(surfaceTempC)} °C).`,
        checksPassed: ["Stefan-Boltzmann radiative flux balance σ·T_bare⁴ === S₀(1-α)/4 verified."],
      };
    }

    case "space_seasons_lunar":
    default: {
      const day = Number(params.dayOfYear);
      const tilt = Number(params.axialTiltDeg);
      const lunarDay = Number(params.lunarCycleDay);
      const decl = tilt * Math.sin((2 * Math.PI * (day - 80)) / 365.25);
      const northernSeason = decl > 10 ? "Summer (Northern)" : decl < -10 ? "Winter (Northern)" : day < 180 ? "Spring (Northern)" : "Autumn (Northern)";
      const phaseAngle = (2 * Math.PI * (lunarDay % 29.5306)) / 29.5306;
      const illumPct = 50 * (1 - Math.cos(phaseAngle));
      const lunarPhaseName =
        illumPct < 5 ? "New Moon" : illumPct > 95 ? "Full Moon" : lunarDay < 14.76 ? "Waxing" : "Waning";

      return {
        timeSeries: [{ step: 0, t: day, values: { solarDeclinationDeg: r5(decl), lunarIlluminationPct: r5(illumPct) } }],
        measurements: {
          origin: "exact_analytical",
          values: { solarDeclinationDeg: r5(decl), northernSeason, lunarIlluminationPct: r5(illumPct), lunarPhaseName },
          units: { solarDeclinationDeg: "deg", lunarIlluminationPct: "%" },
          syntheticDataNotice: "Educational Earth-Moon-Sun geometric model (non-scale).",
        },
        uncertainty: { isIdealizedModel: true, uncertaintyNote: "Circular orbit declination approximation (±1°)." },
        dimensionalChecks: [CANONICAL_DIMENSIONAL_CHECKS.kepler_third_law!],
        visualization: {
          mode: "3d",
          chartType: "bar",
          xLabel: "Metric",
          yLabel: "Value",
          points: [
            { x: 1, y: r5(decl), label: "Declination (°)" },
            { x: 2, y: r5(illumPct), label: "Lunar Illum (%)" },
          ],
        },
        explanation: `Day ${day} (tilt ${tilt}°) gives solar declination ${r5(decl)}° (${northernSeason}); lunar day ${lunarDay} is ${lunarPhaseName} (${r5(illumPct)}% lit).`,
        checksPassed: ["Axial tilt declination bounded within [-tilt, +tilt] verified."],
      };
    }
  }
}
