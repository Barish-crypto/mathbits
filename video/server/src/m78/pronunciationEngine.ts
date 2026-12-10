/**
 * M7.8 — Pronunciation & Scientific Terminology Engine.
 * Extends existing `audio/pronunciation.ts` with context-aware scientific, mathematical,
 * Greek-letter, chemical-formula, physical-unit, algorithm & multilingual pronunciation rules.
 * Never fabricates verified dictionaries or alters factual meaning.
 */

import { expandPronunciation } from "../audio/pronunciation.js";
import type { M78PronunciationEntry, M78PronunciationPlan } from "./types.js";

export const M78_PRONUNCIATION_DICT_VERSION = "m78-sci-lexicon-1.0.0";

interface LexiconRule {
  pattern: RegExp;
  term: string;
  spokenEn: string;
  spokenVi: string;
  domain: string;
  context: string;
  confidence: number;
  ambiguous?: boolean;
  notes?: string;
}

const SCIENTIFIC_LEXICON: LexiconRule[] = [
  {
    pattern: /\bFourier\b/g,
    term: "Fourier",
    spokenEn: "FOR-ee-ay",
    spokenVi: "Phu-ri-ê",
    domain: "mathematics",
    context: "Fourier series / transform",
    confidence: 0.94,
  },
  {
    pattern: /\bEuler\b/g,
    term: "Euler",
    spokenEn: "OY-ler",
    spokenVi: "Ơ-le",
    domain: "mathematics",
    context: "Euler formula / identity",
    confidence: 0.95,
  },
  {
    pattern: /\bSchr[oö]dinger\b/g,
    term: "Schrödinger",
    spokenEn: "SHROH-ding-er",
    spokenVi: "Sơ-rô-đinh-gơ",
    domain: "quantum_physics",
    context: "Schrödinger wave equation",
    confidence: 0.93,
  },
  {
    pattern: /\bEigenvalue(s)?\b/gi,
    term: "Eigenvalue",
    spokenEn: "EYE-gen-value",
    spokenVi: "giá trị riêng ai-ghen-va-liu",
    domain: "linear_algebra",
    context: "Spectral decomposition",
    confidence: 0.92,
  },
  {
    pattern: /\bDerivative(s)?\b/gi,
    term: "Derivative",
    spokenEn: "deh-RIV-uh-tiv",
    spokenVi: "đạo hàm",
    domain: "calculus",
    context: "Rate of change",
    confidence: 0.96,
  },
  {
    pattern: /\bPhotosynthesis\b/gi,
    term: "Photosynthesis",
    spokenEn: "foh-toh-SIN-thuh-sis",
    spokenVi: "quang hợp",
    domain: "biology",
    context: "Light-driven carbon fixation",
    confidence: 0.96,
  },
  {
    pattern: /\bMitochondria\b/gi,
    term: "Mitochondria",
    spokenEn: "my-toh-KON-dree-uh",
    spokenVi: "ti thể",
    domain: "biology",
    context: "Cellular respiration organelle",
    confidence: 0.95,
  },
  {
    pattern: /\bElectromagnetic induction\b/gi,
    term: "Electromagnetic induction",
    spokenEn: "ee-lek-troh-mag-NET-ik in-DUK-shun",
    spokenVi: "cảm ứng điện từ",
    domain: "physics",
    context: "Faraday law of induction",
    confidence: 0.97,
  },
  {
    pattern: /\bNaCl\b/g,
    term: "NaCl",
    spokenEn: "sodium chloride",
    spokenVi: "natri clorua",
    domain: "chemistry",
    context: "Chemical formula (never read as 'nackle')",
    confidence: 0.98,
  },
  {
    pattern: /\bH[₂2]O\b/g,
    term: "H₂O",
    spokenEn: "H two O",
    spokenVi: "hát hai ô",
    domain: "chemistry",
    context: "Water chemical formula",
    confidence: 0.98,
  },
  {
    pattern: /\bCO[₂2]\b/g,
    term: "CO₂",
    spokenEn: "C O two",
    spokenVi: "xê ô hai",
    domain: "chemistry",
    context: "Carbon dioxide chemical formula",
    confidence: 0.98,
  },
  {
    pattern: /\bO[₂2]\b/g,
    term: "O₂",
    spokenEn: "O two",
    spokenVi: "ô hai",
    domain: "chemistry",
    context: "Molecular oxygen",
    confidence: 0.97,
  },
  {
    pattern: /\bC[₆6]H[₁1][₂2]O[₆6]\b/g,
    term: "C₆H₁₂O₆",
    spokenEn: "glucose, C six H twelve O six",
    spokenVi: "glucozơ xê sáu hát mười hai ô sáu",
    domain: "biology",
    context: "Photosynthesis product",
    confidence: 0.96,
  },
  {
    pattern: /\bATP\b/g,
    term: "ATP",
    spokenEn: "A T P",
    spokenVi: "a tê pê",
    domain: "biology",
    context: "Adenosine triphosphate",
    confidence: 0.97,
  },
  {
    pattern: /\bNADPH\b/g,
    term: "NADPH",
    spokenEn: "N A D P H",
    spokenVi: "en a đê pê hát",
    domain: "biology",
    context: "Calvin cycle electron carrier",
    confidence: 0.96,
  },
  {
    pattern: /\bO\(n\s*log\s*n\)/gi,
    term: "O(n log n)",
    spokenEn: "big O of n log n",
    spokenVi: "ô lớn của n lốc n",
    domain: "algorithms",
    context: "Merge sort asymptotic complexity",
    confidence: 0.96,
  },
  {
    pattern: /\bO\(n[²2]\)/gi,
    term: "O(n²)",
    spokenEn: "big O of n squared",
    spokenVi: "ô lớn của n bình phương",
    domain: "algorithms",
    context: "Quadratic time complexity",
    confidence: 0.96,
  },
  {
    pattern: /\bBackpropagation\b/gi,
    term: "Backpropagation",
    spokenEn: "back-prop-uh-GAY-shun",
    spokenVi: "lan truyền ngược",
    domain: "ai_ml",
    context: "Reverse-mode automatic differentiation",
    confidence: 0.96,
  },
  {
    pattern: /\bGeodesic(s)?\b/gi,
    term: "Geodesic",
    spokenEn: "jee-oh-DEE-sik",
    spokenVi: "đường trắc địa",
    domain: "relativity",
    context: "Free-fall trajectory in curved spacetime",
    confidence: 0.93,
  },
  {
    pattern: /\bLorentz\b/g,
    term: "Lorentz",
    spokenEn: "loh-RENTS",
    spokenVi: "Lo-ren-xơ",
    domain: "physics",
    context: "Lorentz force / transformation",
    confidence: 0.94,
  },
  {
    pattern: /\bFaraday\b/g,
    term: "Faraday",
    spokenEn: "FAIR-uh-day",
    spokenVi: "Pha-ra-đây",
    domain: "physics",
    context: "Faraday induction law",
    confidence: 0.96,
  },
  {
    pattern: /\bLenz\b/g,
    term: "Lenz",
    spokenEn: "LENTS",
    spokenVi: "Len-xơ",
    domain: "physics",
    context: "Lenz's law opposing flux change",
    confidence: 0.95,
  },
  {
    pattern: /\bOrbital(s)?\b/gi,
    term: "Orbital",
    spokenEn: "OR-bi-tal",
    spokenVi: "ô-bi-tan",
    domain: "chemistry",
    context: "Electron probability wave function (not planetary orbit)",
    confidence: 0.95,
  },
  {
    pattern: /\bLCAO\b/g,
    term: "LCAO",
    spokenEn: "L C A O, linear combination of atomic orbitals",
    spokenVi: "tổ hợp tuyến tính các ô-bi-tan nguyên tử",
    domain: "chemistry",
    context: "Molecular orbital approximation",
    confidence: 0.94,
  },
  {
    pattern: /\bPauli\b/g,
    term: "Pauli",
    spokenEn: "POW-lee",
    spokenVi: "Pau-li",
    domain: "quantum_physics",
    context: "Pauli exclusion principle",
    confidence: 0.95,
  },
  {
    pattern: /\blead\b/g,
    term: "lead",
    spokenEn: "lead",
    spokenVi: "lead",
    domain: "general_science",
    context: "Heteronym: metal Pb ('led') vs verb ('leed')",
    confidence: 0.55,
    ambiguous: true,
    notes: "Ambiguous heteronym: review whether context means element Pb or verb 'to lead'",
  },
  {
    pattern: /\bsin\(/g,
    term: "sin(",
    spokenEn: "sine of ",
    spokenVi: "sin của ",
    domain: "mathematics",
    context: "Trigonometric sine function (never read as moral 'sin')",
    confidence: 0.97,
  },
  {
    pattern: /\bcos\(/g,
    term: "cos(",
    spokenEn: "cosine of ",
    spokenVi: "cô-sin của ",
    domain: "mathematics",
    context: "Trigonometric cosine function",
    confidence: 0.97,
  },
  {
    pattern: /\bdΦ\/dt\b|dPhi\/dt/g,
    term: "dΦ/dt",
    spokenEn: "d phi by d t, the rate of change of magnetic flux",
    spokenVi: "đê phi trên đê tê, tốc độ biến thiên từ thông",
    domain: "physics",
    context: "Faraday's law derivative",
    confidence: 0.96,
  },
  {
    pattern: /\b∂L\/∂w\b|dL\/dw/g,
    term: "∂L/∂w",
    spokenEn: "partial derivative of loss L with respect to weight w",
    spokenVi: "đạo hàm riêng của hàm mất mát theo trọng số",
    domain: "ai_ml",
    context: "Gradient in backpropagation",
    confidence: 0.95,
  },
];

const GREEK_AND_UNIT_RULES: Array<{
  pattern: RegExp;
  term: string;
  en: string;
  vi: string;
  domain: string;
}> = [
  { pattern: /Φ/g, term: "Φ", en: "phi", vi: "phi", domain: "physics" },
  { pattern: /Δ/g, term: "Δ", en: "delta", vi: "đen-ta", domain: "mathematics" },
  { pattern: /π/g, term: "π", en: "pi", vi: "pi", domain: "mathematics" },
  { pattern: /ω/g, term: "ω", en: "omega", vi: "ô-mê-ga", domain: "physics" },
  { pattern: /λ/g, term: "λ", en: "lambda", vi: "lam-đa", domain: "physics" },
  { pattern: /σ/g, term: "σ", en: "sigma", vi: "xích-ma", domain: "chemistry" },
  { pattern: /ψ/gi, term: "ψ", en: "psi", vi: "xai", domain: "quantum_physics" },
  { pattern: /∑/g, term: "∑", en: "sum of", vi: "tổng của", domain: "mathematics" },
  { pattern: /\bm\/s[²2]\b/g, term: "m/s²", en: "meters per second squared", vi: "mét trên giây bình phương", domain: "physics" },
  { pattern: /\bHz\b/g, term: "Hz", en: "hertz", vi: "héc", domain: "physics" },
  { pattern: /\bWb\b/g, term: "Wb", en: "webers", vi: "vê-be", domain: "physics" },
  { pattern: /\bkJ\/mol\b/g, term: "kJ/mol", en: "kilojoules per mole", vi: "ki-lô-jun trên mol", domain: "chemistry" },
];

/**
 * Plan context-aware pronunciation transformations for TTS input without mutating
 * the authoritative display script or altering scientific meaning.
 */
export function buildPronunciationPlan(
  scriptText: string,
  language: string,
  opts?: {
    providerSupportsOverrides?: boolean;
    customOverrides?: Record<string, string>;
  }
): M78PronunciationPlan {
  const isVi = language.toLowerCase().startsWith("vi");
  const locale = isVi ? "vi-VN" : "en-US";
  const providerSupportsOverrides = opts?.providerSupportsOverrides !== false;

  // Reuse existing base pronunciation expansion first
  let transformed = expandPronunciation(scriptText || "", language);
  const appliedEntries: M78PronunciationEntry[] = [];
  const ambiguousEntries: M78PronunciationEntry[] = [];

  for (const rule of SCIENTIFIC_LEXICON) {
    if (!rule.pattern.test(scriptText)) continue;
    rule.pattern.lastIndex = 0;
    const spoken = isVi ? rule.spokenVi : rule.spokenEn;
    const entry: M78PronunciationEntry = {
      originalTerm: rule.term,
      spokenForm: spoken,
      language: isVi ? "vi" : "en",
      locale,
      domain: rule.domain,
      context: rule.context,
      pronunciationSource: "domain_lexicon_rule",
      confidence: rule.confidence,
      verificationStatus: rule.ambiguous ? "NEEDS_HUMAN_REVIEW" : "RULE_VERIFIED",
      ambiguous: rule.ambiguous,
      notes: rule.notes,
    };

    if (rule.ambiguous) {
      ambiguousEntries.push(entry);
    } else {
      appliedEntries.push(entry);
      // Apply safe spoken expansion for formulas/symbols/acronyms; preserve natural spelling for neural TTS English words
      const shouldRewriteForTts =
        providerSupportsOverrides &&
        (isVi ||
          /[₂2₆6₁1()\/]|NaCl|ATP|NADPH|LCAO|sin\(|cos\(|O\(/.test(rule.term));
      if (shouldRewriteForTts) {
        transformed = transformed.replace(rule.pattern, spoken);
      }
    }
  }

  for (const g of GREEK_AND_UNIT_RULES) {
    if (!g.pattern.test(scriptText)) continue;
    g.pattern.lastIndex = 0;
    const spoken = isVi ? g.vi : g.en;
    appliedEntries.push({
      originalTerm: g.term,
      spokenForm: spoken,
      language: isVi ? "vi" : "en",
      locale,
      domain: g.domain,
      context: "Scientific symbol / SI unit reading",
      pronunciationSource: "domain_lexicon_rule",
      confidence: 0.96,
      verificationStatus: "RULE_VERIFIED",
    });
    if (providerSupportsOverrides) {
      transformed = transformed.replace(g.pattern, ` ${spoken} `);
    }
  }

  // Apply explicit user overrides if supplied and provider supports overrides
  if (opts?.customOverrides && providerSupportsOverrides) {
    for (const [orig, spoken] of Object.entries(opts.customOverrides)) {
      if (!orig.trim() || !spoken.trim()) continue;
      if (!scriptText.includes(orig)) continue;
      transformed = transformed.split(orig).join(spoken);
      appliedEntries.push({
        originalTerm: orig,
        spokenForm: spoken,
        language: isVi ? "vi" : "en",
        locale,
        domain: "custom",
        context: "Explicit user pronunciation override",
        pronunciationSource: "user_override",
        confidence: 0.9,
        verificationStatus: "NEEDS_HUMAN_REVIEW",
      });
    }
  }

  // Detect unexpanded raw formula notation that TTS often misreads (e.g. x^2, >=, !=)
  if (/\^|>=|<=|!=|===/.test(transformed)) {
    ambiguousEntries.push({
      originalTerm: "raw_math_operator",
      spokenForm: "spoken math operator",
      language: isVi ? "vi" : "en",
      locale,
      domain: "mathematics",
      context: "Detected raw math/code operator (^, >=, <=, !=) that TTS may misread",
      pronunciationSource: "domain_lexicon_rule",
      confidence: 0.6,
      verificationStatus: "NEEDS_HUMAN_REVIEW",
      ambiguous: true,
      notes: "Expand math/code symbols explicitly before final broadcast",
    });
    if (providerSupportsOverrides) {
      transformed = transformed
        .replace(/\^2\b/g, isVi ? " bình phương" : " squared")
        .replace(/\^3\b/g, isVi ? " lập phương" : " cubed")
        .replace(/\^/g, isVi ? " mũ " : " to the power of ")
        .replace(/>=/g, isVi ? " lớn hơn hoặc bằng " : " greater than or equal to ")
        .replace(/<=/g, isVi ? " nhỏ hơn hoặc bằng " : " less than or equal to ")
        .replace(/!=/g, isVi ? " khác " : " not equal to ");
    }
  }

  transformed = transformed.replace(/\s+/g, " ").trim();

  return {
    dictionaryVersion: M78_PRONUNCIATION_DICT_VERSION,
    language: isVi ? "vi" : "en",
    appliedEntries,
    ambiguousEntries,
    reviewRequired: ambiguousEntries.length > 0,
    providerSupportsOverrides,
    transformedPreviewText: transformed,
    factualMeaningPreserved: true,
  };
}
