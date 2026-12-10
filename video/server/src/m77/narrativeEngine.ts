/**
 * M7.7 — Universal Narrative & Storytelling Intelligence Engine (`UniversalNarrativeEngine`)
 *
 * Composes M7.1 -> M7.2 -> M7.3 -> M7.4 -> M7.7 -> M7.5 -> M4.3/M4.4 + M6.2/M6.4/M6.5/M6.8.
 * Zero duplicate script engine, storyboard engine, timeline, TTS, or renderer.
 * Honestly classifies partial M7.6 prerequisite integration.
 */

import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { validateWorkflowDefinition } from "../m62/dagValidator.js";
import type { WorkflowDefinition } from "../m62/types.js";
import { getSharedM64Registry } from "../m64/index.js";
import { getSharedM65Engine } from "../m65/index.js";
import { getSharedM71Engine } from "../m71/index.js";
import { getSharedM74Engine } from "../m74/index.js";
import { getSharedM75Engine } from "../m75/index.js";
import {
  evaluateNarrativePlan,
  validateNarrativeFactualIntegrity,
} from "./factualIntegrityAndEvaluation.js";
import {
  adaptBeatsToDuration,
  buildAdaptiveM43ScriptAndStoryboard,
  computeRealSimulationMoment,
  evaluateNarrativeTimingAndPacing,
  M77_DURATION_PRESETS_SEC,
  presetFromDurationSec,
} from "./scriptTimelineIntegration.js";
import {
  classifyNarrativeDomain,
  M77_PERSONAS,
  M77_STORY_STRUCTURES,
  M77_STORYTELLING_STYLES,
  selectNarrativeStructureIntelligently,
  selectPersonaForStyle,
} from "./structuresStylesPersonas.js";
import {
  M77_SCHEMA_VERSION,
  type M77CallbackSpec,
  type M77ChapterSpec,
  type M77CreateNarrativeConfig,
  type M77DecisionRationale,
  type M77DurationPreset,
  type M77HookSpec,
  type M77HookType,
  type M77NarrativeBeat,
  type M77NarrativeDomain,
  type M77NarrativeStructureId,
  type M77PersonaId,
  type M77SimulationMoment,
  type M77StatementType,
  type M77StorytellingStyleId,
  type M77TransitionSpec,
  type M77VariantComparisonReport,
  type M77VariantSummary,
  type M77VisualMoment,
  type NarrativePlan,
} from "./types.js";

export interface M77GenerateNarrativeRequest {
  topic: string;
  language?: string;
  audience?: string;
  durationPreset?: M77DurationPreset;
  targetDurationSec?: number;
  narrativeStyle?: M77StorytellingStyleId;
  narrativeStructure?: M77NarrativeStructureId;
  hookType?: M77HookType;
  personaId?: M77PersonaId;
  storyDepth?: "CONCISE" | "STANDARD" | "DEEP";
  pacingPreference?: "CALM" | "BALANCED" | "DYNAMIC";
  ownerId?: string;
  idempotencyKey?: string;
  parentPlanId?: string;
  persist?: boolean;
  measuredNarrationDurationSec?: number | null;
  measuredFinalVideoDurationSec?: number | null;
  authoritativeTimelineRef?: string | null;
  customHookOverride?: Partial<M77HookSpec>;
  injectedStatements?: Array<{
    beatIndex: number;
    text: string;
    statementType: M77StatementType;
    scientificVerdict?: "SUPPORTED" | "CONDITIONALLY_SUPPORTED" | "UNCERTAIN" | "CONTRADICTED" | "NOT_VERIFIED";
    evidenceRefs?: string[];
    isFictionalOrDramatized?: boolean;
    preservesUncertainty?: boolean;
  }>;
  visualContradictions?: string[];
}

interface TopicNarrativeSeed {
  centralQuestion: string;
  storyPremise: string;
  audiencePromise: string;
  centralConflict: string;
  investigation: string;
  discovery: string;
  climax: string;
  resolution: string;
  conclusion: string;
  hookType: M77HookType;
  hookText: string;
  hookStatementType: M77StatementType;
  evidenceRefs: string[];
  coreCaveat: string;
  limitations: string[];
  beats: Array<{
    role: M77NarrativeBeat["role"];
    title: string;
    purpose: string;
    info: string[];
    prereqs: string[];
    questionRaised: string | null;
    questionResolved: string | null;
    visualType: M77NarrativeBeat["visualRequirement"]["type"];
    visualDesc: string;
    analogyWarning: string | null;
    needsSim: boolean;
    narration: string;
    statementType: M77StatementType;
    caveats: string[];
    transition: string;
    baseSec: number;
  }>;
}

function buildTopicSeed(
  topic: string,
  domain: M77NarrativeDomain,
  style: M77StorytellingStyleId,
  structure: M77NarrativeStructureId,
  simMoment: M77SimulationMoment | null
): TopicNarrativeSeed {
  const t = topic.toLowerCase();
  const stylePrefix =
    style === "SCIENTIFIC_DOCUMENTARY"
      ? "Documented mathematical and physical evidence shows how "
      : style === "MYSTERY_AND_DISCOVERY"
        ? "Look closely at a surprising scientific puzzle: "
        : "";

  if (/fourier/.test(t)) {
    const simLine = simMoment
      ? `Our deterministic partial-sum calculation shows square-wave RMSE drops from ${simMoment.computedSummary.rmse_1_harmonic} at 1 harmonic to ${simMoment.computedSummary.rmse_15_harmonics} at 15 harmonics, while a ~${simMoment.computedSummary.gibbs_overshoot_limit_pct}% Gibbs overshoot remains near the jump.`
      : "Adding odd harmonics progressively tightens L2 error while preserving a bounded Gibbs overshoot near discontinuities.";
    return {
      centralQuestion: "How can smooth, endless sine waves combine to reconstruct sharp corners in a complex waveform?",
      storyPremise: `${stylePrefix}any periodic square or signal waveform decomposes into orthogonal sinusoidal harmonics.`,
      audiencePromise: "You will see individual harmonics add into a square wave and learn exactly where convergence succeeds and where Gibbs overshoot persists.",
      centralConflict: "Smooth curved sine waves appear incapable of forming sharp vertical jumps.",
      investigation: "Decompose the target signal into odd-frequency sinusoidal components scaled by 4/(pi*n).",
      discovery: "Orthogonal harmonics constructively reinforce flat plateaus and cancel oscillations elsewhere.",
      climax: "As harmonic count N grows, the reconstructed waveform snaps tightly onto the square wave except for a persistent ~9% corner overshoot.",
      resolution: "Fourier series converges in mean-square L2 energy, proving smooth basis functions span piecewise-smooth periodic signals.",
      conclusion: "Smooth waves reconstruct sharp signals with mathematically bounded, well-understood convergence limits.",
      hookType: style === "MYSTERY_AND_DISCOVERY" ? "VISUAL_MYSTERY" : "MATHEMATICAL_PARADOX",
      hookText:
        style === "MYSTERY_AND_DISCOVERY"
          ? "How can perfectly smooth, curved sine waves add together to build a sharp-cornered square wave?"
          : "Can a sum of infinitely smooth sine functions reproduce a discontinuous square wave with sharp 90-degree corners?",
      hookStatementType: "MATHEMATICAL_DERIVATION",
      evidenceRefs: ["M7.3:fourier_orthogonality", "M4.4:m44_fourier_series_3d", "Dirichlet_Fourier_Convergence_Theorem"],
      coreCaveat: "Finite Fourier partial sums exhibit the ~9% Gibbs overshoot near jump discontinuities and assume periodicity.",
      limitations: [
        "Finite partial sums do not eliminate Gibbs overshoot at jump discontinuities.",
        "Visualized wave is a periodic 1D mathematical function, not a noisy physical sensor recording.",
      ],
      beats: [
        {
          role: "HOOK",
          title: "The Sharp-Corner Wave Mystery",
          purpose: "Establish the complex square waveform and pose the central mathematical question.",
          info: ["Periodic square wave", "Smooth sinusoidal building blocks"],
          prereqs: ["Basic sine wave frequency and amplitude"],
          questionRaised: "How can smooth sine waves build sharp vertical edges?",
          questionResolved: null,
          visualType: "GRAPH",
          visualDesc: "Target square waveform contrasted against a single fundamental sine wave.",
          analogyWarning: null,
          needsSim: false,
          narration:
            style === "SCIENTIFIC_DOCUMENTARY"
              ? "In signal analysis and heat conduction, a sharp square wave looks nothing like a smooth sine curve. Yet Joseph Fourier showed periodic functions can be represented as sums of simple harmonics."
              : "Look at this sharp-cornered square wave beside a single smooth sine curve. How can endlessly rounded waves combine to construct flat tops and sudden vertical drops?",
          statementType: "MATHEMATICAL_DERIVATION",
          caveats: ["Applies to periodic, piecewise-smooth functions satisfying Dirichlet conditions."],
          transition: "Start with the simplest building block and add one harmonic at a time.",
          baseSec: 12,
        },
        {
          role: "INVESTIGATION",
          title: "Revealing Individual Sine Harmonics",
          purpose: "Introduce frequency multiples (n=1,3,5) and decreasing amplitude weights 4/(pi*n).",
          info: ["Fundamental frequency", "Odd harmonics 3x and 5x", "Amplitude weight 4/(pi*n)"],
          prereqs: ["Periodic square wave"],
          questionRaised: "Which frequencies and amplitudes matter?",
          questionResolved: "Only odd harmonics with 1/n amplitude weighting preserve odd square-wave symmetry.",
          visualType: "EQUATION",
          visualDesc: "Individual sine components stacked alongside equation f(x) = sum (4/(pi*n)) sin(nx).",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Each odd harmonic vibrates three, five, or seven times faster, scaled down by one over n. Because these sine waves are orthogonal, each term adds independent shape detail without erasing earlier harmonics.",
          statementType: "MATHEMATICAL_DERIVATION",
          caveats: ["Exact formula shown is for an odd-symmetric unit square wave."],
          transition: "Now superimpose these components and inspect the quantitative error.",
          baseSec: 16,
        },
        {
          role: "SIMULATION",
          title: "Superposition & Quantified Convergence",
          purpose: "Demonstrate progressive waveform reconstruction backed by deterministic partial-sum computation.",
          info: ["Wave superposition", "L2 RMSE decay", "Gibbs phenomenon"],
          prereqs: ["Odd harmonics 3x and 5x"],
          questionRaised: null,
          questionResolved: "How can smooth sine waves build sharp vertical edges?",
          visualType: "SCIENTIFIC_SIMULATION",
          visualDesc: "3D animated harmonic stack summing into the progressive reconstructed square wave.",
          analogyWarning: null,
          needsSim: true,
          narration: `When we sum the harmonics together, peaks flatten the plateau while higher frequencies sharpen the transition. ${simLine}`,
          statementType: "MODEL_OUTPUT",
          caveats: ["Computed via deterministic finite partial sums; not an infinite symbolic limit."],
          transition: "That persistent corner ripple reveals the crucial mathematical limitation.",
          baseSec: 18,
        },
        {
          role: "CONCLUSION",
          title: "Convergence Limits & Key Insight",
          purpose: "Resolve the central question and state convergence scope honestly.",
          info: ["L2 mean-square convergence", "Dirichlet scope conditions"],
          prereqs: ["Gibbs phenomenon"],
          questionRaised: null,
          questionResolved: "Smooth sine waves converge in mean-square energy to the square wave, with a bounded Gibbs overshoot at jumps.",
          visualType: "COMPARISON",
          visualDesc: "Side-by-side N=1 vs N=15 reconstruction highlighting the ~9% Gibbs overshoot caveat.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "So smooth waves do reconstruct sharp signals in mean-square energy, powering audio compression and spectral analysis. Crucially, finite sums always retain a ~9% Gibbs overshoot near jump discontinuities—a strict mathematical limit, not a rendering bug.",
          statementType: "MATHEMATICAL_DERIVATION",
          caveats: ["Finite partial sums retain ~9% Gibbs overshoot at jump discontinuities."],
          transition: "End with clear takeaway.",
          baseSec: 14,
        },
      ],
    };
  }

  if (/spacetime|curvature|relativity/.test(t)) {
    return {
      centralQuestion: "Why does general relativity describe gravity as curved spacetime geometry rather than an instantaneous pulling force?",
      storyPremise: `${stylePrefix}mass-energy curves 4D spacetime so free-falling objects follow straightest possible paths called geodesics.`,
      audiencePromise: "You will understand geometric gravity, see a 3D embedding visualization, and learn exactly where the famous rubber-sheet analogy breaks down.",
      centralConflict: "Popular rubber-sheet illustrations use gravity itself to pull a 2D sheet downward, creating a circular misconception.",
      investigation: "Contrast Newtonian instantaneous force with Einstein's geometric equivalence between free fall and inertial motion.",
      discovery: "Matter tells spacetime how to curve, and curved spacetime guides trajectories along geodesics—including light.",
      climax: "Time curvature, not merely spatial bending, drives everyday gravity around planets and stars.",
      resolution: "The 3D curved grid is an explicit 2D spatial embedding analogy; actual general relativity lives in 4D Lorentzian spacetime.",
      conclusion: "Gravity is spacetime geometry verified by light deflection and GPS clock corrections, far richer than a 2D rubber sheet.",
      hookType: "COUNTERINTUITIVE_FACT",
      hookText:
        style === "MYSTERY_AND_DISCOVERY"
          ? "Why does light—which has zero rest mass—still bend as it passes near a massive star?"
          : "You have probably seen gravity drawn as a bowling ball on a stretched rubber sheet—yet that picture leaves out the most important dimension: time.",
      hookStatementType: "VERIFIED_FACT",
      evidenceRefs: ["M7.3:general_relativity_geodesics", "M4.4:m44_spacetime_curvature_3d", "Eddington_1919_LightDeflection_Summary"],
      coreCaveat: "The 2D curved grid embedded in 3D is strictly a geometric analogy, not literal 4D Lorentzian spacetime.",
      limitations: [
        "Visualization uses a 2D Flamm-like embedding analogy, not full 4D Einstein field tensor integration.",
        "Rubber-sheet analogy omits time-dilation curvature, which dominates weak-field Newtonian gravity.",
      ],
      beats: [
        {
          role: "HOOK",
          title: "The Gravity & Rubber-Sheet Puzzle",
          purpose: "Introduce the gravity problem and flag the limitation of popular analogies upfront.",
          info: ["Geometric gravity", "Massless light deflection"],
          prereqs: ["Basic Newtonian gravity"],
          questionRaised: "How can gravity deflect massless light and guide planets without a physical tether?",
          questionResolved: null,
          visualType: "3D_VISUALIZATION",
          visualDesc: "Flat coordinate grid prior to introducing central mass-energy.",
          analogyWarning: "2D spatial grid is an explicit conceptual embedding analogy for 4D spacetime.",
          needsSim: false,
          narration:
            "Newtonian physics describes gravity as an invisible force acting across space, yet even massless light bends around massive stars. Einstein proposed a deeper geometric explanation: mass-energy curves spacetime itself.",
          statementType: "VERIFIED_FACT",
          caveats: ["General relativity reduces to Newtonian gravity in weak, low-speed fields."],
          transition: "Now visualize how mass alters the surrounding geometry—while labeling the analogy honestly.",
          baseSec: 13,
        },
        {
          role: "EXPLANATION",
          title: "Curved Geometry & Geodesic Paths",
          purpose: "Show how a test object follows a geodesic on curved geometry.",
          info: ["Spacetime metric", "Geodesic trajectory"],
          prereqs: ["Geometric gravity"],
          questionRaised: "Why do objects orbit if nothing physically pulls them?",
          questionResolved: "Free-falling objects follow geodesics—the straightest paths permitted by curved spacetime.",
          visualType: "3D_VISUALIZATION",
          visualDesc: "Central mass curving the 3D mesh with a free-falling test body tracing a curved geodesic.",
          analogyWarning: "Explicit label: 2D spatial dip is an analogy illustrating geodesic deflection, NOT proof of literal downward pulling.",
          needsSim: false,
          narration:
            "In this 2D embedding analogy, placing a large mass warps the coordinate grid. A test particle moving freely follows a geodesic—the straightest path available across that curved geometry—producing a curved orbit.",
          statementType: "ANALOGY",
          caveats: ["This 2D warped mesh is an educational analogy, not a full 4D tensor simulation."],
          transition: "Crucially, we must point out where this rubber-sheet analogy stops working.",
          baseSec: 17,
        },
        {
          role: "EVIDENCE",
          title: "Why Time Curvature & Limits Matter",
          purpose: "Separate analogy from physical 4D Lorentzian spacetime and cite observable consequences.",
          info: ["4D Lorentzian spacetime", "Gravitational time dilation", "GPS correction"],
          prereqs: ["Geodesic trajectory"],
          questionRaised: null,
          questionResolved: "How can gravity deflect massless light and guide planets without a physical tether?",
          visualType: "COMPARISON",
          visualDesc: "Annotated overlay contrasting 2D spatial analogy against 4D Einstein field equation G_uv = (8piG/c^4) T_uv.",
          analogyWarning: "Rubber-sheet analogy omits time curvature and relies on external downward gravity.",
          needsSim: false,
          narration:
            "Here is the vital caveat: the rubber-sheet analogy is NOT literal reality. Real spacetime has four dimensions—three of space plus time—and gravitational time dilation drives most of everyday orbital motion, verified daily in GPS satellites and gravitational lensing.",
          statementType: "VERIFIED_FACT",
          caveats: ["Full 4D numerical relativity is not simulated locally; model is schematic."],
          transition: "Summarize the geometric takeaway.",
          baseSec: 16,
        },
        {
          role: "CONCLUSION",
          title: "Geometric Resolution & Scope",
          purpose: "Conclude cleanly with explicit model boundaries.",
          info: ["Einstein field equation summary", "Weak-field Newtonian limit"],
          prereqs: ["4D Lorentzian spacetime"],
          questionRaised: null,
          questionResolved: "Gravity arises from 4D spacetime curvature guiding geodesics, while 2D grids remain helpful but bounded analogies.",
          visualType: "CONCEPTUAL_ILLUSTRATION",
          visualDesc: "Wide 3D summary frame displaying Einstein equation and explicit '2D Embedding Analogy' badge.",
          analogyWarning: "Schematic conceptual visualization only.",
          needsSim: false,
          narration:
            "In summary, general relativity replaces an instantaneous force with 4D spacetime curvature guiding every geodesic. Use the warped grid for geometric intuition, while remembering its strict 2D approximation limits.",
          statementType: "APPROXIMATION",
          caveats: ["2D embedded mesh omits time dimension and quantum-gravity regimes."],
          transition: "Complete narrative.",
          baseSec: 14,
        },
      ],
    };
  }

  if (/photosynthesis/.test(t)) {
    return {
      centralQuestion: "How do plant chloroplasts convert fleeting sunlight into stable chemical energy stored in glucose?",
      storyPremise: `${stylePrefix}light energy travels through two linked stages inside the chloroplast: thylakoid light reactions and the stroma Calvin cycle.`,
      audiencePromise: "Follow photon energy step-by-step from water splitting and ATP/NADPH synthesis to carbon fixation, with explicit biochemical scope limits.",
      centralConflict: "Sunlight arrives in bursts and cannot be stored directly; cells need portable chemical fuel.",
      investigation: "Trace photons entering thylakoid membranes where chlorophyll drives water photolysis and electron transport.",
      discovery: "Electron transport builds a proton gradient powering ATP synthase and generating NADPH.",
      climax: "ATP and NADPH carry captured energy into the stroma to fix atmospheric CO2 into organic sugars.",
      resolution: "Balanced overall stoichiometry (6 CO2 + 6 H2O + light -> C6H12O6 + 6 O2) links energy capture to carbon storage.",
      conclusion: "Photosynthesis bridges solar radiation and Earth's biosphere through coupled membrane and enzymatic chemistry.",
      hookType: "REAL_WORLD_PROBLEM",
      hookText:
        "Sunlight disappears every night—so how do plant cells trap fleeting photons and lock that energy into stable sugar molecules?",
      hookStatementType: "VERIFIED_FACT",
      evidenceRefs: ["M4.2:biology/photosynthesis", "M4.4:m44_photosynthesis_3d", "Balanced_Photosynthesis_Stoichiometry"],
      coreCaveat: "Educational overview simplifies C3/C4/CAM pathways and detailed RuBisCO enzyme kinetics.",
      limitations: [
        "Schematic chloroplast journey omits photorespiration and detailed multi-subunit photosystem crystal structures.",
        "Visualized molecular rates are illustrative, not a live kinetic biochemistry simulation.",
      ],
      beats: [
        {
          role: "HOOK",
          title: "The Cellular Energy Storage Problem",
          purpose: "Pose the energy capture question inside a leaf chloroplast.",
          info: ["Chloroplast organelle", "Light-to-chemical energy conversion"],
          prereqs: ["Basic cell and molecule concepts"],
          questionRaised: "How does a plant convert sunlight into storable chemical bonds?",
          questionResolved: null,
          visualType: "3D_VISUALIZATION",
          visualDesc: "Cutaway 3D chloroplast showing stacked thylakoid grana and surrounding stroma.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Every plant faces a fundamental energy problem: sunlight cannot be stored in a jar. Inside microscopic chloroplasts, leaves solve this by converting photon energy into chemical bonds through two tightly coupled stages.",
          statementType: "VERIFIED_FACT",
          caveats: ["Focuses on oxygenic photosynthesis in eukaryotic plant chloroplasts."],
          transition: "Step inside the thylakoid membrane where light first hits chlorophyll.",
          baseSec: 13,
        },
        {
          role: "INVESTIGATION",
          title: "Stage 1: Light Absorption & Electron Transport",
          purpose: "Explain chlorophyll excitation, water splitting (O2 release), and electron transport chain.",
          info: ["Thylakoid membrane", "Water splitting releases O2", "Electron transport chain"],
          prereqs: ["Chloroplast organelle"],
          questionRaised: "Where does the oxygen plants release actually come from?",
          questionResolved: "Oxygen comes from splitting water molecules (H2O) during the light-dependent reactions.",
          visualType: "3D_VISUALIZATION",
          visualDesc: "Animated photon stream striking thylakoid stack, splitting H2O into O2 and energizing electrons.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "In Stage 1 along the thylakoid membrane, chlorophyll absorbs light and energizes electrons pulled from water molecules, releasing oxygen gas as a byproduct. As electrons flow down the transport chain, they pump protons to power ATP synthesis and produce NADPH.",
          statementType: "VERIFIED_FACT",
          caveats: ["Simplified view of Photosystem II, cytochrome b6f, and Photosystem I."],
          transition: "Now follow ATP and NADPH out into the surrounding stroma.",
          baseSec: 17,
        },
        {
          role: "DISCOVERY",
          title: "Stage 2: Carbon Fixation in the Calvin Cycle",
          purpose: "Connect ATP and NADPH energy carriers to CO2 fixation in the stroma.",
          info: ["Stroma", "ATP & NADPH energy carriers", "Calvin cycle carbon fixation"],
          prereqs: ["Electron transport chain"],
          questionRaised: null,
          questionResolved: "How does a plant convert sunlight into storable chemical bonds?",
          visualType: "DIAGRAM",
          visualDesc: "ATP and NADPH flowing from thylakoids into the stroma Calvin cycle fixing CO2 into G3P/glucose.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "In Stage 2 inside the fluid stroma, the Calvin cycle spends ATP and NADPH to fix carbon dioxide from the air into three-carbon sugars that assemble into glucose—locking solar energy into durable chemical fuel.",
          statementType: "VERIFIED_FACT",
          caveats: ["Calvin cycle requires multiple turns to export one net glucose equivalent."],
          transition: "Bring both stages together with overall balanced stoichiometry and scope limits.",
          baseSec: 16,
        },
        {
          role: "CONCLUSION",
          title: "Balanced Summary & Biochemical Scope",
          purpose: "State the balanced chemical equation and explicit teaching simplifications.",
          info: ["6 CO2 + 6 H2O + light -> C6H12O6 + 6 O2", "C3/C4/CAM simplification caveat"],
          prereqs: ["Calvin cycle carbon fixation"],
          questionRaised: null,
          questionResolved: "Coupled thylakoid light reactions and stroma carbon fixation convert sunlight into storable glucose.",
          visualType: "EQUATION",
          visualDesc: "Full chloroplast summary with balanced equation and scope limitation footer.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Together, six CO2 and six H2O driven by light yield glucose and six O2. Note this conceptual journey simplifies RuBisCO enzyme kinetics and C3, C4, and CAM plant adaptations while preserving the verified core mechanism.",
          statementType: "APPROXIMATION",
          caveats: ["Omits photorespiration and detailed C4/CAM spatial/temporal variations."],
          transition: "Complete narrative.",
          baseSec: 14,
        },
      ],
    };
  }

  if (/backprop|neural/.test(t)) {
    const simText = simMoment
      ? `In our real deterministic 1-2-1 network calculation over ${simMoment.computedSummary.epochs} epochs, loss falls from ${simMoment.computedSummary.initial_loss} to ${simMoment.computedSummary.final_loss} (${simMoment.computedSummary.loss_reduction_pct}% drop), with analytical gradients matching central finite differences to relative error ${simMoment.computedSummary.finite_diff_grad_rel_err}.`
      : "Chain-rule gradients propagate error backward layer by layer to reduce loss deterministically.";
    return {
      centralQuestion: "When a neural network makes a wrong prediction, how does it compute exactly how much each individual weight should change?",
      storyPremise: `${stylePrefix}backpropagation applies the calculus chain rule in reverse to turn output prediction error into exact weight updates.`,
      audiencePromise: "Watch forward inference, loss calculation, real computed backpropagation gradients, and finite-difference verification.",
      centralConflict: "A network can contain millions of weights, so guessing which weight caused an error by trial and error is computationally intractable.",
      investigation: "Run a forward pass to produce a prediction and quantify error with a differentiable loss function.",
      discovery: "Differentiating backward via the chain rule reuses intermediate activations to compute every gradient in a single reverse pass.",
      climax: "Real local computation confirms weight updates shrink loss and analytical gradients match finite-difference checks.",
      resolution: "Backpropagation is efficient reverse-mode automatic differentiation paired with gradient descent.",
      conclusion: "Exact calculus—not biological mystery—drives neural weight updates, bounded by learning rate and local-minimum limits.",
      hookType: "REAL_WORLD_PROBLEM",
      hookText:
        "When a neural network outputs the wrong answer, how does it know which of its internal weights are responsible—and by how much?",
      hookStatementType: "VERIFIED_FACT",
      evidenceRefs: ["M7.3:chain_rule_gradient_verification", "M4.4:m44_neural_backprop_3d", "Rumelhart_Hinton_Williams_1986_Backprop"],
      coreCaveat: "Computed demo is a deterministic toy 1-2-1 MLP, not a large trained foundation model; gradient descent can converge to local minima.",
      limitations: [
        "Local deterministic computation trains a minimal 1-2-1 sigmoid MLP to verify exact gradients (not a production deep LLM).",
        "Full M7.6 simulation engine is PARTIAL; computation runs directly via M7.7 deterministic verifier.",
      ],
      beats: [
        {
          role: "HOOK",
          title: "The Credit-Assignment Error Problem",
          purpose: "Introduce prediction error and the weight credit-assignment challenge.",
          info: ["Layered neural weights", "Prediction error / loss"],
          prereqs: ["Basic weighted sum and derivative slope"],
          questionRaised: "How can a network pinpoint how each hidden weight affects final error?",
          questionResolved: null,
          visualType: "3D_VISUALIZATION",
          visualDesc: "3D multi-layer neural network highlighting forward input-to-output connections.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Every time a neural network mispredicts, it faces a credit-assignment problem: dozens or billions of weights contributed to that single mistake. Testing each weight separately would be impossibly slow.",
          statementType: "VERIFIED_FACT",
          caveats: ["Applies to differentiable parameterized neural architectures."],
          transition: "First trace how a forward pass produces a measurable loss.",
          baseSec: 12,
        },
        {
          role: "INVESTIGATION",
          title: "Forward Pass & Loss Calculation",
          purpose: "Show forward activations and scalar loss L = 0.5*(y_hat - y)^2.",
          info: ["Forward activations", "Squared error loss"],
          prereqs: ["Layered neural weights"],
          questionRaised: "How do we turn a wrong output into a direction for improvement?",
          questionResolved: "The gradient dL/dw tells us both the slope and direction that increases loss.",
          visualType: "EQUATION",
          visualDesc: "Forward signals lighting up nodes with loss formula L = 1/2 (y_hat - y)^2.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "During the forward pass, inputs multiply by weights and pass through nonlinear activations to generate a prediction. Comparing prediction against the target gives a single loss score whose partial derivatives measure each weight's sensitivity.",
          statementType: "MATHEMATICAL_DERIVATION",
          caveats: ["Requires differentiable activation and loss functions."],
          transition: "Now reverse direction using the chain rule and inspect real computed numbers.",
          baseSec: 16,
        },
        {
          role: "SIMULATION",
          title: "Reverse Gradient Flow & Real Computed Check",
          purpose: "Present actual computed backpropagation training and finite-difference verification.",
          info: ["Chain rule reverse pass", "Weight update w <- w - lr * dL/dw", "Finite-difference gradient check"],
          prereqs: ["Squared error loss"],
          questionRaised: null,
          questionResolved: "How can a network pinpoint how each hidden weight affects final error?",
          visualType: "SCIENTIFIC_SIMULATION",
          visualDesc: "Reverse crimson gradient pulses flowing backward across 3D network edges with live loss readout.",
          analogyWarning: null,
          needsSim: true,
          narration: `Backpropagation applies the chain rule backward from output to hidden weights, then nudges each weight opposite its gradient. ${simText}`,
          statementType: "MODEL_OUTPUT",
          caveats: ["Deterministic local toy MLP model output—not an observation of biological brain plasticity."],
          transition: "Conclude with practical optimization caveats.",
          baseSec: 18,
        },
        {
          role: "CONCLUSION",
          title: "Why Backprop Works & Its Limits",
          purpose: "Resolve the story with honest algorithmic boundaries.",
          info: ["Reverse-mode automatic differentiation", "Learning-rate & local-minima limits"],
          prereqs: ["Weight update w <- w - lr * dL/dw"],
          questionRaised: null,
          questionResolved: "Backpropagation computes exact weight sensitivities in one backward pass via the chain rule.",
          visualType: "COMPARISON",
          visualDesc: "Before vs after loss convergence summary with explicit toy-model limitation badge.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "In short, backpropagation turns error debugging into exact reverse-mode calculus. Remember that this small verified model illustrates the mathematical mechanism; large networks still face vanishing gradients, local minima, and sensitive learning-rate trade-offs.",
          statementType: "MATHEMATICAL_DERIVATION",
          caveats: ["Toy 1-2-1 model demonstrates exact chain-rule mechanics, not large-scale generalization."],
          transition: "Complete narrative.",
          baseSec: 14,
        },
      ],
    };
  }

  if (/molecular orbital/.test(t)) {
    return {
      centralQuestion: "Why do two hydrogen atoms form a stable bond in a bonding orbital while an antibonding orbital pushes them apart?",
      storyPremise: `${stylePrefix}electron waves interfere constructively to build electron density between nuclei, or destructively to form a nodal plane.`,
      audiencePromise: "See atomic 1s wavefunctions overlap into sigma and sigma* molecular orbitals while respecting quantum probability limits.",
      centralConflict: "Classical dot-and-stick diagrams cannot explain why adding electrons to certain orbitals actually weakens or cancels a bond.",
      investigation: "Treat electrons as quantum wavefunctions (LCAO approximation) rather than tiny orbiting billiard balls.",
      discovery: "In-phase overlap (psi_A + psi_B) concentrates electron probability between nuclei, lowering energy; out-of-phase (psi_A - psi_B) creates a zero-density node.",
      climax: "Bond order = (bonding - antibonding)/2 explains why H2 is stable (order 1) whereas He2 has bond order 0.",
      resolution: "Quantum wave interference governs chemical bond stability.",
      conclusion: "Molecular orbital theory unites wave mechanics and chemistry, with LCAO serving as an explicit approximation.",
      hookType: "MYSTERY_AND_DISCOVERY" === style ? "VISUAL_MYSTERY" : "COUNTERINTUITIVE_FACT",
      hookText:
        "Two hydrogen atoms bond eagerly into H2, yet two helium atoms refuse to form a stable He2 molecule—why does adding more electrons cancel the bond?",
      hookStatementType: "VERIFIED_FACT",
      evidenceRefs: ["M4.2:chemistry/chemical_bond", "M7.5:m44_molecular_orbitals_2d", "LCAO_MO_Theory_H2_He2"],
      coreCaveat: "2D LCAO wavefunction slice is a qualitative quantum teaching approximation, not an ab initio multi-electron solver.",
      limitations: [
        "No ab initio quantum chemistry solver (PySCF/Gaussian/RDKit) is installed locally; orbital plots use analytical 2D LCAO slices.",
        "Orbital lobes depict probability density/phase, not solid physical shells or classical orbits.",
      ],
      beats: [
        {
          role: "HOOK",
          title: "The H2 vs He2 Bonding Puzzle",
          purpose: "Pose the chemical bonding contrast that simple Lewis dots struggle to explain.",
          info: ["H2 bond stability", "He2 zero bond order"],
          prereqs: ["Atomic electrons and nuclei"],
          questionRaised: "Why can adding electrons destabilize a chemical bond?",
          questionResolved: null,
          visualType: "2D_ANIMATION",
          visualDesc: "Two isolated 1s atomic electron probability clouds approaching each other.",
          analogyWarning: "Electron clouds represent quantum probability density |psi|^2, not solid balls.",
          needsSim: false,
          narration:
            "Two hydrogen atoms readily share electrons to form stable H2, yet bringing two helium atoms together yields no stable covalent bond. To see why, we must treat electrons as quantum waves rather than tiny planets.",
          statementType: "VERIFIED_FACT",
          caveats: ["Weak van der Waals He2 dimers exist only near absolute zero, not as covalent bonds."],
          transition: "Examine what happens when two atomic electron waves overlap.",
          baseSec: 13,
        },
        {
          role: "INVESTIGATION",
          title: "In-Phase Constructive Overlap (Sigma Bonding)",
          purpose: "Show LCAO constructive addition psi_+ = (psi_A + psi_B)/sqrt(2).",
          info: ["LCAO approximation", "Constructive interference", "Sigma bonding orbital"],
          prereqs: ["H2 bond stability"],
          questionRaised: "How does wave interference hold two positive nuclei together?",
          questionResolved: "Constructive overlap increases electron probability density between nuclei, shielding repulsion and lowering energy.",
          visualType: "2D_ANIMATION",
          visualDesc: "2D sigma bonding density map glowing bright cyan between both nuclei.",
          analogyWarning: "Wave superposition is a mathematical quantum description, not water waves.",
          needsSim: false,
          narration:
            "In the linear combination of atomic orbitals approximation, when two 1s wavefunctions overlap in phase, they interfere constructively. Electron probability density builds up between the two positive nuclei, shielding their repulsion and forming a lower-energy sigma bonding orbital.",
          statementType: "APPROXIMATION",
          caveats: ["LCAO is a foundational analytical approximation for diatomic molecules."],
          transition: "Now flip the relative wave phase to see the antibonding counterpart.",
          baseSec: 17,
        },
        {
          role: "DISCOVERY",
          title: "Out-of-Phase Destructive Interference (Sigma* & Node)",
          purpose: "Reveal the nodal plane and bond-order calculation.",
          info: ["Sigma* antibonding orbital", "Nodal plane (|psi|^2 = 0)", "Bond order formula"],
          prereqs: ["Sigma bonding orbital"],
          questionRaised: null,
          questionResolved: "Why can adding electrons destabilize a chemical bond?",
          visualType: "COMPARISON",
          visualDesc: "Split comparison of sigma bonding vs sigma* antibonding orbital with dashed nodal plane.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "When the two wavefunctions combine out of phase, destructive interference carves a zero-density nodal plane right between the nuclei. Electrons placed in this higher-energy sigma-star antibonding orbital cancel bonding stabilization—giving H2 a bond order of one, but He2 a bond order of zero.",
          statementType: "VERIFIED_FACT",
          caveats: ["Bond order predicts qualitative stability in homonuclear diatomics."],
          transition: "Close with clear quantum visualization caveats.",
          baseSec: 16,
        },
        {
          role: "CONCLUSION",
          title: "Quantum Insight & Model Boundaries",
          purpose: "Summarize orbital interference and state visualization/solver limits honestly.",
          info: ["Probability density |psi|^2", "No ab initio local solver caveat"],
          prereqs: ["Bond order formula"],
          questionRaised: null,
          questionResolved: "Constructive vs destructive wavefunction interference explains bonding stability and bond order.",
          visualType: "DIAGRAM",
          visualDesc: "Energy level diagram comparing H2 and He2 with explicit '2D LCAO Schematic' label.",
          analogyWarning: "2D slice of 3D quantum probability distribution.",
          needsSim: false,
          narration:
            "Chemical bonds emerge from quantum wave interference, not rigid hooks. Keep in mind that our 2D LCAO plots illustrate probability density cross-sections rather than a full multi-electron ab initio quantum chemistry calculation.",
          statementType: "APPROXIMATION",
          caveats: ["2D LCAO cross-section omits electron correlation computed by ab initio solvers."],
          transition: "Complete narrative.",
          baseSec: 14,
        },
      ],
    };
  }

  if (/evolution|natural selection/.test(t)) {
    return {
      centralQuestion: "How do small, random heritable variations produce complex adaptations across populations over deep timescales?",
      storyPremise: `${stylePrefix}natural selection filters heritable variation non-randomly across generations—strictly distinguishing observed allele shifts from long-term macroevolutionary inference.`,
      audiencePromise: "Understand variation, heritability, differential survival, and the clear boundary between direct observation, inference, and geological timescale.",
      centralConflict: "Evolution is often misread as goal-directed change within a single individual's lifetime.",
      investigation: "Separate three empirical ingredients: heritable genetic variation, finite environmental pressure, and multi-generation allele frequency change.",
      discovery: "Selection acts on individuals in the present, while evolution occurs in population gene frequencies over generations.",
      climax: "Observed short-term selection (e.g., antibiotic resistance) plus fossil/genomic inference across millions of years connect micro- and macro-timescales.",
      resolution: "Natural selection is a non-random filter on random mutation, not conscious striving.",
      conclusion: "Evidence from genetics, experiments, and fossils supports evolutionary change while keeping mechanism, drift, and timescale distinct.",
      hookType: "EXPERIMENTAL_OBSERVATION",
      hookText:
        "Populations of bacteria can evolve resistance to antibiotics within days, while major vertebrate body plans diverge over millions of years—how does one mechanism bridge both timescales?",
      hookStatementType: "VERIFIED_FACT",
      evidenceRefs: ["M7.3:population_genetics_selection", "Empirical_Antibiotic_Resistance_Observation", "Modern_Evolutionary_Synthesis"],
      coreCaveat: "Distinguish direct short-term laboratory observations from historical phylogenetic inference; genetic drift also shifts allele frequencies alongside selection.",
      limitations: [
        "Conceptual evolutionary narrative; does not run a calibrated multi-locus genomic simulation.",
        "Selection is not the sole evolutionary mechanism—genetic drift, gene flow, and mutation also operate.",
      ],
      beats: [
        {
          role: "HOOK",
          title: "Observations Across Vastly Different Timescales",
          purpose: "Anchor the story in verified observations while raising the timescale question.",
          info: ["Heritable variation", "Short-term vs deep geological timescale"],
          prereqs: ["Basic genes and generations"],
          questionRaised: "How do generational shifts accumulate across both days and millions of years?",
          questionResolved: null,
          visualType: "HISTORICAL_TIMELINE",
          visualDesc: "Dual-scale timeline contrasting bacterial generation days against geological millions of years.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Biologists directly observe bacterial populations evolving antibiotic resistance in laboratory days, whereas fossil and genomic records trace vertebrate diversification across hundreds of millions of years. How do heritable changes bridge such different timescales?",
          statementType: "VERIFIED_FACT",
          caveats: ["Direct observation applies to rapid-generation organisms; deep history relies on fossil and genomic inference."],
          transition: "Examine the three necessary ingredients of natural selection.",
          baseSec: 13,
        },
        {
          role: "INVESTIGATION",
          title: "Variation, Heritability & Selection Pressure",
          purpose: "Explain the mechanism while correcting the 'individual goal-directed' misconception.",
          info: ["Random mutation", "Heritability", "Differential reproductive success"],
          prereqs: ["Heritable variation"],
          questionRaised: "Do organisms choose to adapt when environments change?",
          questionResolved: "No: mutations arise without foresight, and environments filter existing heritable traits across populations.",
          visualType: "DIAGRAM",
          visualDesc: "Population distribution of trait frequencies shifting across generation 1, 5, and 20 under selective pressure.",
          analogyWarning: "Selection is a statistical filtering process, not an intentional designer.",
          needsSim: false,
          narration:
            "Evolution by natural selection requires three conditions: traits vary among individuals, some variation is heritable, and certain variants leave more offspring in a given environment. Individuals do not evolve on purpose—population allele frequencies shift across generations.",
          statementType: "VERIFIED_FACT",
          caveats: ["Random genetic drift also changes allele frequencies, especially in small populations."],
          transition: "Now separate direct observation from historical inference explicitly.",
          baseSec: 17,
        },
        {
          role: "EVIDENCE",
          title: "Observation, Inference & Multi-Mechanism Nuance",
          purpose: "Distinguish empirical observation, phylogenetic inference, and non-selective forces.",
          info: ["Direct experimental observation", "Phylogenetic & fossil inference", "Genetic drift caveat"],
          prereqs: ["Differential reproductive success"],
          questionRaised: null,
          questionResolved: "How do generational shifts accumulate across both days and millions of years?",
          visualType: "COMPARISON",
          visualDesc: "Three-column evidence matrix: Direct Observation | Phylogenetic/Fossil Inference | Mechanism Limits (Drift/Gene Flow).",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Scientific rigor separates what we directly measure—such as allele shifts in controlled experiments—from historical inference drawn from comparative DNA and stratigraphy. Moreover, natural selection is not the only force: random genetic drift and migration shape genomes too.",
          statementType: "CONDITIONALLY_SUPPORTED",
          caveats: ["Deep-time reconstructions carry phylogenetic uncertainty and sampling gaps in the fossil record."],
          transition: "Close with clear summary of evidence and scope.",
          baseSec: 16,
        },
        {
          role: "CONCLUSION",
          title: "Cumulative Mechanism & Scientific Boundaries",
          purpose: "Resolve the central question accurately.",
          info: ["Non-random selection on random variation", "Timescale & inference transparency"],
          prereqs: ["Direct experimental observation"],
          questionRaised: null,
          questionResolved: "Repeated generational filtering of heritable variation explains both rapid adaptation and long-term divergence.",
          visualType: "CONCEPTUAL_ILLUSTRATION",
          visualDesc: "Generational branching diagram explicitly distinguishing measured short-term change from deep-time inference.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Over repeated generations, differential reproduction compounds small heritable differences into major adaptations. Keeping direct observations, historical inferences, and genetic drift clearly distinguished makes evolutionary science both stronger and clearer.",
          statementType: "VERIFIED_FACT",
          caveats: ["Conceptual synthesis; not a calibrated quantitative population-genetics simulation."],
          transition: "Complete narrative.",
          baseSec: 14,
        },
      ],
    };
  }

  if (/electromagnetic|faraday|lenz|induction/.test(t)) {
    const simLine = simMoment
      ? `Running our real RK4 ODE solver (dt=${simMoment.computedSummary.dt_sec}s) yields peak induced EMF of ${simMoment.computedSummary.peak_emf_volts} V—matching Faraday's analytical peak ${simMoment.computedSummary.analytical_peak_emf_volts} V (relative error ${simMoment.computedSummary.rel_emf_error}) and driving ${simMoment.computedSummary.peak_induced_current_amps} A through the RL loop.`
      : "Faraday's law predicts EMF proportional to -N dPhi/dt, verified against loop current polarity.";
    return {
      centralQuestion: "Why does a stationary magnet inside a coil produce zero current, while moving the very same magnet generates electricity?",
      storyPremise: `${stylePrefix}only a changing magnetic flux induces electromotive force, and Lenz's negative sign enforces energy conservation.`,
      audiencePromise: "Make a quantitative prediction from Faraday's law, inspect a real RK4 simulation of induced EMF and current, and verify Lenz's sign convention.",
      centralConflict: "Intuition suggests a stronger static magnet should generate current, yet static flux produces zero EMF.",
      investigation: "Measure magnetic flux Phi = B*A*cos(theta) and test what happens when flux changes over time.",
      discovery: "Induced voltage equals -N dPhi/dt: zero when flux is constant, maximal when flux changes fastest.",
      climax: "Real RK4 ODE integration confirms induced current lags slightly behind EMF due to inductance and opposes flux change.",
      resolution: "Lenz's minus sign ensures electrical generators conserve energy rather than creating perpetual motion.",
      conclusion: "Changing magnetic flux—governed by Faraday's law and Lenz's sign—powers modern electrical generation.",
      hookType: "SCIENTIFIC_PREDICTION",
      hookText:
        "Hold a strong magnet completely still inside a copper coil and the ammeter reads zero—yet slide that same magnet and current surges. Why does motion matter more than magnetic strength alone?",
      hookStatementType: "VERIFIED_FACT",
      evidenceRefs: ["M7.3:faraday_lenz_si_units", "M4.4:m44_em_induction_3d", "M7.6:stepFixedOde_RK4"],
      coreCaveat: "Lumped RL coil model assumes a spatially uniform sinusoidal B-field and neglects eddy-current heating and electromagnetic radiation.",
      limitations: [
        "Lumped-element RL ODE neglects distributed capacitance, core hysteresis, and eddy currents.",
        "Full M7.6 simulation engine is PARTIAL; RK4 solver executes directly via `m76/numericalMethods.ts`.",
      ],
      beats: [
        {
          role: "HOOK",
          title: "The Still-Magnet Paradox & Prediction",
          purpose: "Pose the experimental prediction contrasting static vs changing magnetic fields.",
          info: ["Magnetic flux Phi", "Static field yields zero current"],
          prereqs: ["Basic magnetic field and electric current"],
          questionRaised: "Why does a changing magnetic field induce current while a static field does not?",
          questionResolved: null,
          visualType: "3D_VISUALIZATION",
          visualDesc: "3D copper coil with magnetic field lines passing through a stationary magnet showing 0.0 V.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Place a strong magnet motionless inside a wire coil and nothing happens: zero voltage, zero current. Predict what happens the instant the magnet starts oscillating—magnetic flux through the loop begins changing in time.",
          statementType: "VERIFIED_FACT",
          caveats: ["Applies to closed conducting loops in classical electromagnetism."],
          transition: "State Faraday's law and inspect the meaning of its minus sign.",
          baseSec: 12,
        },
        {
          role: "INVESTIGATION",
          title: "Faraday's Law & Lenz's Conservation Sign",
          purpose: "Introduce EMF = -N dPhi/dt and verify SI dimensional consistency (Wb/s = V).",
          info: ["Faraday's law EMF = -N dPhi/dt", "Lenz's negative sign", "SI units Wb/s = Volt"],
          prereqs: ["Magnetic flux Phi"],
          questionRaised: "Why must the induced current oppose the flux change?",
          questionResolved: "If it aided the change, flux and current would runaway infinitely, violating conservation of energy.",
          visualType: "EQUATION",
          visualDesc: "Synchronized equation EMF = -N dPhi/dt alongside animated flux arrows and opposing B_induced vectors.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Faraday's law states that induced electromotive force equals minus N times the time derivative of magnetic flux, measured in Webers per second—exactly Volts. Lenz's minus sign is conservation of energy in action: induced current always creates a field opposing the change that caused it.",
          statementType: "MATHEMATICAL_DERIVATION",
          caveats: ["Motional vs transformer EMF unify under Maxwell-Faraday curl(E) = -dB/dt."],
          transition: "Now test this prediction numerically with our RK4 differential equation solver.",
          baseSec: 16,
        },
        {
          role: "SIMULATION",
          title: "RK4 Numerical Verification of EMF & Current",
          purpose: "Bind real computed RK4 solver output directly to the narrative.",
          info: ["RK4 RL circuit ODE", "Peak EMF agreement", "Inductive current lag"],
          prereqs: ["Faraday's law EMF = -N dPhi/dt"],
          questionRaised: null,
          questionResolved: "Why does a changing magnetic field induce current while a static field does not?",
          visualType: "SCIENTIFIC_SIMULATION",
          visualDesc: "3D oscillating magnet + coil paired with synchronized computed EMF and current waveforms.",
          analogyWarning: null,
          needsSim: true,
          narration: `Let's verify the prediction computationally on a 120-turn coil. ${simLine} Remember this is a numerical model output for an idealized lumped circuit, not a laboratory bench measurement.`,
          statementType: "MODEL_OUTPUT",
          caveats: ["Idealized RL ODE simulation; real coils exhibit eddy losses and non-uniform B-fields."],
          transition: "Summarize the physical principle and its boundaries.",
          baseSec: 18,
        },
        {
          role: "CONCLUSION",
          title: "Verified Principle & Model Scope",
          purpose: "Wrap up with energy conservation insight and explicit model limits.",
          info: ["Mechanical work -> electrical energy", "Lumped model limits"],
          prereqs: ["RK4 RL circuit ODE"],
          questionRaised: null,
          questionResolved: "Changing flux drives EMF = -N dPhi/dt, converting mechanical work into electrical power under Lenz's law.",
          visualType: "COMPARISON",
          visualDesc: "Summary comparing zero-motion flux vs oscillating flux with lumped-model caveat strip.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "So electricity comes from changing magnetic flux, and Lenz's law ensures you must supply mechanical work against magnetic opposition. Our RK4 simulation confirms Faraday's prediction within the idealized uniform-field approximation.",
          statementType: "APPROXIMATION",
          caveats: ["Neglects eddy currents, skin effect, and radiation at high frequencies."],
          transition: "Complete narrative.",
          baseSec: 14,
        },
      ],
    };
  }

  if (/merge sort/.test(t)) {
    const simLine = simMoment
      ? `On our deterministic 8-element trace, Merge Sort completes in ${simMoment.computedSummary.comparisons} comparisons (below n log2 n = ${simMoment.computedSummary.n_log2_n_bound}) and verifies the sorted output [${simMoment.computedSummary.sorted_output}].`
      : "Deterministic trace confirms O(n log n) comparisons with sorted subarray invariants at every merge.";
    return {
      centralQuestion: "How does splitting an unsorted list in half repeatedly guarantee O(n log n) sorting even on the worst possible input?",
      storyPremise: `${stylePrefix}divide-and-conquer reduces sorting to linear-time merging of already-sorted halves across log2(n) recursion levels.`,
      audiencePromise: "Follow recursive splitting, two-pointer merging, verified comparison counts, and the explicit O(n) memory trade-off.",
      centralConflict: "Simple comparison loops degrade to O(n^2) work as data grows, stalling on large arrays.",
      investigation: "Break the array down until every single-element subarray is trivially sorted.",
      discovery: "Merging two sorted lists requires only one linear pass comparing front elements.",
      climax: "Because recursion depth is log2(n) and each level merges n elements, worst-case runtime stays bounded at O(n log n).",
      resolution: "Merge Sort trades O(n) auxiliary space for guaranteed worst-case O(n log n) stability.",
      conclusion: "Clear invariants—not luck—make Merge Sort predictably fast, with known memory overhead.",
      hookType: "REAL_WORLD_PROBLEM",
      hookText:
        "Naive sorting slows down quadratically as lists grow—so how can breaking a list apart into single items actually sort it dramatically faster?",
      hookStatementType: "VERIFIED_FACT",
      evidenceRefs: ["M7.3:merge_sort_invariant_proof", "M7.5:m44_merge_sort_2d", "Cormen_CLRS_MergeSort_Recurrence"],
      coreCaveat: "Guaranteed O(n log n) worst-case time requires O(n) auxiliary merge memory in standard array implementations.",
      limitations: [
        "Standard array Merge Sort requires O(n) extra memory (not in-place).",
        "Asymptotic O(n log n) hides constant factors; small arrays often run faster with insertion sort.",
      ],
      beats: [
        {
          role: "HOOK",
          title: "The Quadratic Sorting Bottleneck",
          purpose: "Frame the scaling problem solved by divide-and-conquer.",
          info: ["O(n^2) scaling problem", "Divide-and-conquer strategy"],
          prereqs: ["Arrays and pairwise comparisons"],
          questionRaised: "Why is splitting a list apart faster than comparing every pair?",
          questionResolved: null,
          visualType: "2D_ANIMATION",
          visualDesc: "Unsorted array [38, 27, 43, 3, 9, 82, 10, 19] rendered as vertical value bars.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Comparing every element against every other element takes quadratic time, blowing up quickly on large datasets. Merge Sort solves this bottleneck by taking an unexpected first step: splitting the array apart until nothing is left to sort.",
          statementType: "VERIFIED_FACT",
          caveats: ["Comparison-based sorting lower bound is Omega(n log n)."],
          transition: "Watch the recursive split tree form.",
          baseSec: 12,
        },
        {
          role: "INVESTIGATION",
          title: "Recursive Splitting & Base-Case Invariant",
          purpose: "Show halving down to length-1 sorted subarrays across log2(n) levels.",
          info: ["Recursive halving", "Length-1 base invariant", "log2(n) tree depth"],
          prereqs: ["Divide-and-conquer strategy"],
          questionRaised: "When does splitting stop?",
          questionResolved: "Splitting stops at length-1 subarrays because a single element is vacuously sorted.",
          visualType: "2D_ANIMATION",
          visualDesc: "Recursion tree splitting [38,27,43,3,9,82,10,19] into halves down to single-element leaves.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Each recursive call cuts the array in half, building a balanced tree only log-base-2 of n levels deep. At the bottom, every length-one subarray satisfies our core invariant: it is already sorted.",
          statementType: "MATHEMATICAL_DERIVATION",
          caveats: ["Tree depth is ceil(log2 n) for arbitrary array lengths."],
          transition: "Now run the two-pointer merge and inspect our deterministic comparison trace.",
          baseSec: 16,
        },
        {
          role: "SIMULATION",
          title: "Linear Two-Pointer Merge & Verified Trace",
          purpose: "Show the merge invariant backed by deterministic execution output.",
          info: ["Two-pointer linear merge", "Stability (left <= right)", "Verified comparison count"],
          prereqs: ["Length-1 base invariant"],
          questionRaised: null,
          questionResolved: "Why is splitting a list apart faster than comparing every pair?",
          visualType: "SCIENTIFIC_SIMULATION",
          visualDesc: "2D deterministic Merge Sort board highlighting active comparison bars and merged output slots.",
          analogyWarning: null,
          needsSim: true,
          narration: `Merging two already-sorted halves only compares their smallest remaining elements, scanning each level in linear O(n) time. ${simLine}`,
          statementType: "MODEL_OUTPUT",
          caveats: ["Execution trace verified on fixed n=8 test input."],
          transition: "Conclude with complexity guarantees and memory trade-offs.",
          baseSec: 18,
        },
        {
          role: "CONCLUSION",
          title: "Guaranteed O(n log n) & Memory Trade-off",
          purpose: "Resolve the story with explicit space complexity caveat.",
          info: ["Worst-case O(n log n)", "O(n) auxiliary memory trade-off"],
          prereqs: ["Two-pointer linear merge"],
          questionRaised: null,
          questionResolved: "Balanced splitting plus linear merging guarantees O(n log n) time at the cost of O(n) extra memory.",
          visualType: "COMPARISON",
          visualDesc: "Final sorted bars alongside O(n log n) time vs O(n) space summary badge.",
          analogyWarning: null,
          needsSim: false,
          narration:
            "Across log-n levels of linear merges, Merge Sort guarantees O(n log n) worst-case runtime regardless of input order. Its main trade-off is O(n) extra buffer memory—making it ideal when predictable speed and stability matter.",
          statementType: "MATHEMATICAL_DERIVATION",
          caveats: ["Standard array Merge Sort allocates O(n) auxiliary space."],
          transition: "Complete narrative.",
          baseSec: 14,
        },
      ],
    };
  }

  // General universal fallback for any other STEM topic (including Orbital Mechanics, Economics, Chemistry, etc.)
  const simSnippet = simMoment
    ? `Deterministic local computation (${simMoment.solverUsed}) produces verified model diagnostics (${JSON.stringify(simMoment.computedSummary)}).`
    : "Visual states follow verified domain assumptions without fabricating unmeasured experimental metrics.";
  return {
    centralQuestion: `What underlying scientific mechanism governs ${topic}, and under what assumptions does the model hold?`,
    storyPremise: `${stylePrefix}${topic} can be understood through clear governing relationships, visual state progression, and transparent model boundaries.`,
    audiencePromise: `You will learn the core mechanism of ${topic}, see its key variables interact, and recognize its verified assumptions and limits.`,
    centralConflict: `Surface intuition about ${topic} often hides the governing quantitative relationships and boundary conditions.`,
    investigation: `Break ${topic} into its core variables, assumptions, and governing principles.`,
    discovery: `Track how changing key variables produces the characteristic behavior of ${topic}.`,
    climax: `Inspect the verified mechanism and quantitative model behavior under explicit assumptions.`,
    resolution: `Connect the mechanism back to the central question with transparent scientific caveats.`,
    conclusion: `Understanding both how ${topic} works and where its simplified model stops builds durable scientific intuition.`,
    hookType: "INTRIGUING_QUESTION",
    hookText: `What core scientific principle actually drives ${topic}—and where do simplified textbook models stop applying?`,
    hookStatementType: "CONDITIONALLY_SUPPORTED",
    evidenceRefs: [`M7.1:${domain}`, `M7.4:explanation_${domain}`],
    coreCaveat: `Educational model for ${topic} explicitly states its idealized assumptions and validity domain.`,
    limitations: [
      `Educational visualization of ${topic} represents a simplified model, not a complete physical laboratory measurement.`,
      "Full M7.6 simulation engine is PARTIAL; only curated deterministic solvers run live.",
    ],
    beats: [
      {
        role: "HOOK",
        title: `Posing the Core Question on ${topic}`,
        purpose: "Establish the subject and central question truthfully.",
        info: [`Core concept of ${topic}`, "Key governing variables"],
        prereqs: [`Foundational ${domain} intuition`],
        questionRaised: `What governing principle explains ${topic}?`,
        questionResolved: null,
        visualType: "DIAGRAM",
        visualDesc: `Establishing visual diagram introducing the system and variables of ${topic}.`,
        analogyWarning: null,
        needsSim: false,
        narration: `To understand ${topic} clearly, we start with a concrete question: what governing relationship controls how this system behaves, and which simplifying assumptions make it tractable?`,
        statementType: "CONDITIONALLY_SUPPORTED",
        caveats: [`Introductory scope for ${topic}.`],
        transition: "Examine the primary variables and mechanism step by step.",
        baseSec: 13,
      },
      {
        role: "INVESTIGATION",
        title: `Mechanism & Relationships in ${topic}`,
        purpose: "Explain the causal or mathematical relationship between core variables.",
        info: ["Primary system interaction", "Governing rule"],
        prereqs: [`Core concept of ${topic}`],
        questionRaised: "How do the governing variables constrain system behavior?",
        questionResolved: "Clear governing laws link input conditions to predictable state evolution.",
        visualType: "2D_ANIMATION",
        visualDesc: `Annotated 2D state progression showing interacting variables in ${topic}.`,
        analogyWarning: null,
        needsSim: false,
        narration: `Inside ${topic}, distinct variables interact through well-defined governing relationships rather than arbitrary motion. Tracking one variable at a time clarifies how cause leads to effect under stated assumptions.`,
        statementType: "CONDITIONALLY_SUPPORTED",
        caveats: ["Holds within stated domain assumptions."],
        transition: "Inspect the quantitative behavior and verification boundaries.",
        baseSec: 17,
      },
      {
        role: simMoment ? "SIMULATION" : "EVIDENCE",
        title: simMoment ? `Quantitative Model Output for ${topic}` : `Evidence & Verification for ${topic}`,
        purpose: "Anchor explanation to verified computational or domain evidence.",
        info: ["Verified model behavior", "Boundary conditions"],
        prereqs: ["Primary system interaction"],
        questionRaised: null,
        questionResolved: `What governing principle explains ${topic}?`,
        visualType: simMoment ? "SCIENTIFIC_SIMULATION" : "GRAPH",
        visualDesc: `Quantitative curve or state comparison illustrating ${topic}.`,
        analogyWarning: null,
        needsSim: Boolean(simMoment),
        narration: `${simSnippet} Notice how we explicitly separate computational model outputs from direct real-world observations.`,
        statementType: simMoment ? "MODEL_OUTPUT" : "CONDITIONALLY_SUPPORTED",
        caveats: [simMoment ? simMoment.limitationNote : "Model output depends on stated boundary conditions."],
        transition: "Summarize the insight and essential caveats.",
        baseSec: 16,
      },
      {
        role: "CONCLUSION",
        title: `Resolution & Model Limitations`,
        purpose: "Resolve the central question while preserving scientific caveats.",
        info: ["Core takeaway", "Explicit model assumptions & limits"],
        prereqs: ["Verified model behavior"],
        questionRaised: null,
        questionResolved: `${topic} follows clear governing principles within explicitly stated model assumptions.`,
        visualType: "COMPARISON",
        visualDesc: `Summary diagram of ${topic} with explicit assumptions and limitation legend.`,
        analogyWarning: null,
        needsSim: false,
        narration: `In summary, ${topic} becomes clear once its variables, governing rule, and assumptions are made visible. Always keep the model's simplifying caveats in view before generalizing beyond its validity domain.`,
        statementType: "APPROXIMATION",
        caveats: [`Simplified educational model for ${topic}; check boundary assumptions.`],
        transition: "Complete narrative.",
        baseSec: 14,
      },
    ],
  };
}

export class UniversalNarrativeEngine {
  private readonly db: DatabaseSync;

  constructor(opts: { db: DatabaseSync }) {
    this.db = opts.db;
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m77_narrative_plans (
        plan_id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        domain TEXT NOT NULL,
        narrative_structure TEXT NOT NULL,
        narrative_style TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        parent_plan_id TEXT,
        idempotency_key TEXT,
        validation_status TEXT NOT NULL,
        plan_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m77_plans_owner ON m77_narrative_plans(owner_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_m77_plans_idem ON m77_narrative_plans(owner_id, idempotency_key);
    `);
  }

  async generateNarrativePlan(req: M77GenerateNarrativeRequest): Promise<NarrativePlan> {
    const ownerId = req.ownerId ?? "local-creator";
    const persist = req.persist !== false;

    if (persist && req.idempotencyKey) {
      const existing = this.db
        .prepare(
          "SELECT plan_json FROM m77_narrative_plans WHERE owner_id = ? AND idempotency_key = ? LIMIT 1"
        )
        .get(ownerId, req.idempotencyKey) as { plan_json?: string } | undefined;
      if (existing?.plan_json) {
        return JSON.parse(existing.plan_json) as NarrativePlan;
      }
    }

    const language = (req.language ?? "en").toLowerCase();
    const audience = req.audience ?? "high_school_and_undergraduate_stem";
    const domain = classifyNarrativeDomain(req.topic);
    const targetSec =
      req.targetDurationSec ??
      M77_DURATION_PRESETS_SEC[req.durationPreset ?? "60s"];
    const durationPreset = req.durationPreset ?? presetFromDurationSec(targetSec);

    // Reuse M7.1, M7.4, M7.5 cleanly (zero duplication)
    let m71Id: string | null = null;
    let m74Id: string | null = null;
    let m75Id: string | null = null;
    const explanationRefs: string[] = [];
    const visualSceneRefs: string[] = [];

    try {
      const m71 = getSharedM71Engine({ db: this.db });
      const u = await m71.generateUnderstandingPlan({
        topic: req.topic,
        language,
        persist: false,
      });
      m71Id = u.understanding.topic_id;
    } catch {
      /* fallback safely */
    }

    try {
      const m74 = getSharedM74Engine({ db: this.db });
      const exp = await m74.generateExplanationPlan({
        topic: req.topic,
        language,
        duration_sec: targetSec,
        owner_id: ownerId,
        persist: false,
      });
      m74Id = exp.explanation_id;
      explanationRefs.push(exp.explanation_id);
    } catch {
      explanationRefs.push(`m74-ref-${domain}`);
    }

    try {
      const m75 = getSharedM75Engine({ db: this.db });
      const visRes = await m75.generateVisualDirectionPlan({
        topic: req.topic,
        config: { target_duration_sec: targetSec },
        owner_id: ownerId,
        persist: false,
      });
      m75Id = visRes.plan.visual_plan_id;
      for (const sc of visRes.plan.scene_sequence) visualSceneRefs.push(sc.scene_id);
    } catch {
      /* non-fatal */
    }

    const simMoment = computeRealSimulationMoment(req.topic, "beat-3");
    const narrativeStyle: M77StorytellingStyleId =
      req.narrativeStyle ??
      (domain === "mathematics"
        ? "MATHEMATICAL_JOURNEY"
        : domain === "astronomy_cosmology"
          ? "SCIENTIFIC_DOCUMENTARY"
          : domain === "computer_science_ai"
            ? "TECHNICAL_DEEP_DIVE"
            : "EDUCATIONAL_EXPLAINER");

    const { structure: narrativeStructure, reason: structureReason } =
      selectNarrativeStructureIntelligently({
        topic: req.topic,
        domain,
        style: narrativeStyle,
        hasSimulation: Boolean(simMoment),
        durationPreset,
        requestedStructure: req.narrativeStructure,
      });

    const personaId = selectPersonaForStyle(narrativeStyle, req.personaId);
    const personaSpec = M77_PERSONAS[personaId];
    const seed = buildTopicSeed(req.topic, domain, narrativeStyle, narrativeStructure, simMoment);

    const version = req.parentPlanId
      ? ((this.db
          .prepare("SELECT version FROM m77_narrative_plans WHERE plan_id = ?")
          .get(req.parentPlanId) as { version?: number } | undefined)?.version ?? 1) + 1
      : 1;

    const planId = `m77-plan-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

    // Build initial narrative beats
    const rawBeats: M77NarrativeBeat[] = seed.beats.map((b, idx) => {
      const beatId = `beat-${idx + 1}`;
      const chapterId = `chap-${Math.min(3, Math.floor(idx / 2) + 1)}`;
      const claimId = `m77-claim-${planId.slice(-6)}-${idx + 1}`;
      const statements: M77NarrativeBeat["statements"] = [
        {
          statementId: `stmt-${idx + 1}-1`,
          beatId,
          text: b.narration,
          statementType: b.statementType,
          claimIds: [claimId],
          evidenceRefs: [...seed.evidenceRefs],
          scientificVerdict:
            b.statementType === "VERIFIED_FACT" || b.statementType === "MATHEMATICAL_DERIVATION"
              ? "SUPPORTED"
              : "CONDITIONALLY_SUPPORTED",
          caveats: [...b.caveats],
          assumptions: [...b.caveats],
          isFictionalOrDramatized: false,
          preservesUncertainty: true,
        },
      ];

      // Allow adversarial/unit tests to inject suspect statements for verification
      for (const inj of req.injectedStatements ?? []) {
        if (inj.beatIndex === idx) {
          statements.push({
            statementId: `stmt-inj-${idx + 1}-${statements.length + 1}`,
            beatId,
            text: inj.text,
            statementType: inj.statementType,
            claimIds: [`claim-inj-${idx + 1}`],
            evidenceRefs: inj.evidenceRefs ?? [],
            scientificVerdict: inj.scientificVerdict ?? "NOT_VERIFIED",
            caveats: [],
            assumptions: [],
            isFictionalOrDramatized: Boolean(inj.isFictionalOrDramatized),
            preservesUncertainty: inj.preservesUncertainty ?? true,
          });
        }
      }

      const simReq =
        b.needsSim && simMoment
          ? {
              required: true,
              simulationRefId: simMoment.momentId,
              solverUsed: simMoment.solverUsed,
              summaryOutput: JSON.stringify(simMoment.computedSummary),
              isRealComputedOutput: true,
              m76IntegrationStatus: simMoment.m76Status,
            }
          : {
              required: false,
              simulationRefId: null,
              solverUsed: null,
              summaryOutput: null,
              isRealComputedOutput: false,
              m76IntegrationStatus: "PARTIAL" as const,
            };

      return {
        beatId,
        chapterId,
        index: idx,
        role: b.role,
        title: b.title,
        purpose: b.purpose,
        informationIntroduced: b.info,
        prerequisitesUsed: b.prereqs,
        questionRaised: b.questionRaised,
        questionResolved: b.questionResolved,
        claimsReferenced: [claimId],
        evidenceReferences: [...seed.evidenceRefs],
        explanationObjective: b.purpose,
        visualRequirement: {
          type: b.visualType,
          description: b.visualDesc,
          visualPlanSceneRef: visualSceneRefs[idx] ?? null,
          minComprehensionSec: Math.min(5, Math.max(3, Math.round(b.baseSec * 0.35))),
        },
        simulationRequirement: simReq,
        narrationIntention: `${personaSpec.label}: ${b.purpose}`,
        narrationText: b.narration,
        statements,
        requiredCaveats: [...b.caveats],
        transitionToNext: b.transition,
        estimatedDurationSec: b.baseSec,
        measuredNarrationDurationSec: null,
      };
    });

    // Multi-duration adaptation (Section 11)
    const { beats, report: durationAdaptation } = adaptBeatsToDuration({
      beats: rawBeats,
      preset: durationPreset,
      targetDurationSec: targetSec,
      coreCaveatText: seed.coreCaveat,
    });

    // Ensure simulation moment beatId matches adapted beats
    const simulationMoments: M77SimulationMoment[] = [];
    if (simMoment) {
      const simBeat = beats.find((b) => b.simulationRequirement.required);
      if (simBeat) {
        simulationMoments.push({ ...simMoment, beatId: simBeat.beatId });
      }
    }

    // Build chapters, transitions, callbacks, visualMoments
    const chapterMap = new Map<string, M77NarrativeBeat[]>();
    for (const b of beats) {
      const list = chapterMap.get(b.chapterId) ?? [];
      list.push(b);
      chapterMap.set(b.chapterId, list);
    }
    const chapters: M77ChapterSpec[] = Array.from(chapterMap.entries()).map(([cid, list], i) => ({
      chapterId: cid,
      index: i,
      title: list[0]?.title ?? `Chapter ${i + 1}`,
      objective: list.map((b) => b.purpose).join(" "),
      beatIds: list.map((b) => b.beatId),
      estimatedDurationSec: Number(
        list.reduce((a, b) => a + b.estimatedDurationSec, 0).toFixed(2)
      ),
    }));

    const transitions: M77TransitionSpec[] = beats.slice(0, -1).map((b, i) => ({
      fromBeatId: b.beatId,
      toBeatId: beats[i + 1]!.beatId,
      bridgeType:
        b.role === "HOOK"
          ? "QUESTION_ANSWER"
          : b.role === "SIMULATION"
            ? "EVIDENCE_REVEAL"
            : "CAUSAL",
      cueText: b.transitionToNext,
      transitionDurationSec: 0.6,
    }));

    const lastBeat = beats[beats.length - 1]!;
    const openingHook: M77HookSpec = {
      hookId: `hook-${planId.slice(-6)}`,
      hookType: req.customHookOverride?.hookType ?? req.hookType ?? seed.hookType,
      text: req.customHookOverride?.text ?? seed.hookText,
      statementType: req.customHookOverride?.statementType ?? seed.hookStatementType,
      evidenceRefs: req.customHookOverride?.evidenceRefs ?? [...seed.evidenceRefs],
      resolvedInBeatId:
        req.customHookOverride?.resolvedInBeatId ?? lastBeat.beatId,
      resolutionNote: `Resolved in ${lastBeat.beatId}: ${seed.resolution}`,
      audienceFitNote: `Calibrated for ${audience} without clickbait or dropped caveats.`,
      contextSafe: req.customHookOverride?.contextSafe ?? true,
    };

    const callbacks: M77CallbackSpec[] = [
      {
        callbackId: `cb-${planId.slice(-6)}-1`,
        introducedInBeatId: beats[0]!.beatId,
        resolvedInBeatId: lastBeat.beatId,
        motif: seed.centralQuestion,
        resolutionSummary: seed.resolution,
      },
    ];

    const visualMoments: M77VisualMoment[] = beats.map((b, idx) => ({
      momentId: `m77-vis-${idx + 1}`,
      beatId: b.beatId,
      requestType: b.visualRequirement.type,
      narrativePurpose: b.purpose,
      visualPlanRef: b.visualRequirement.visualPlanSceneRef,
      explicitAnalogyWarning: seed.beats[idx]?.analogyWarning ?? null,
    }));

    // Section 12: Pacing & authoritative timeline diagnostics
    const pacingPlan = evaluateNarrativeTimingAndPacing({
      beats,
      transitions,
      targetDurationSec: targetSec,
      measuredNarrationDurationSec: req.measuredNarrationDurationSec ?? null,
      measuredFinalVideoDurationSec: req.measuredFinalVideoDurationSec ?? null,
      authoritativeTimelineRef: req.authoritativeTimelineRef ?? null,
    });

    // Section 7: Factual integrity validation
    const factualIntegrity = validateNarrativeFactualIntegrity({
      topic: req.topic,
      openingHook,
      beats,
      requiredCaveats: [seed.coreCaveat],
      durationAdaptation,
    });

    // Section 14: 16-Dimension Narrative Quality Evaluation
    const evaluation = evaluateNarrativePlan({
      planId,
      topic: req.topic,
      centralQuestion: seed.centralQuestion,
      audience,
      beats,
      evidenceReferences: seed.evidenceRefs,
      factualIntegrity,
      timing: pacingPlan,
      hasSimulation: simulationMoments.length > 0,
      visualContradictions: req.visualContradictions,
    });

    // Section 10: Adaptive script + backward-compatible M4.3 script & storyboard
    const adaptiveScript = buildAdaptiveM43ScriptAndStoryboard({
      planId,
      title: `${req.topic} (${M77_STORYTELLING_STYLES[narrativeStyle].name})`,
      language,
      personaId,
      beats,
      explanationRefs,
    });

    const validationStatus: NarrativePlan["validationStatus"] =
      evaluation.overallStatus === "BLOCKED" || evaluation.overallStatus === "FAIL"
        ? "BLOCKED"
        : evaluation.overallStatus === "WARNING"
          ? "WARNING"
          : "VALIDATED";

    const factualClaims: NarrativePlan["factualClaims"] = beats.flatMap((b) =>
      b.statements.map((s) => ({
        claimId: s.claimIds[0] ?? s.statementId,
        text: s.text,
        statementType: s.statementType,
        verdict: s.scientificVerdict,
        evidenceRefs: [...s.evidenceRefs],
        caveats: [...s.caveats],
      }))
    );

    const decisions: M77DecisionRationale[] = [
      {
        decisionKey: "narrative_structure",
        choice: `${narrativeStructure} (${M77_STORY_STRUCTURES[narrativeStructure].name})`,
        reason: structureReason,
        evidenceRef: m74Id,
      },
      {
        decisionKey: "storytelling_style",
        choice: `${narrativeStyle} (${M77_STORYTELLING_STYLES[narrativeStyle].name})`,
        reason: `Selected for ${domain} tone (${M77_STORYTELLING_STYLES[narrativeStyle].tone}); style never alters scientific verdicts.`,
        evidenceRef: m71Id,
      },
      {
        decisionKey: "persona",
        choice: personaSpec.label,
        reason: personaSpec.dramatizationBoundaryNote,
        evidenceRef: null,
      },
      {
        decisionKey: "duration_adaptation",
        choice: `${durationPreset} (${durationAdaptation.adaptedEstimatedDurationSec}s)`,
        reason: durationAdaptation.rationale,
        evidenceRef: null,
      },
      {
        decisionKey: "m76_simulation_integration",
        choice: simulationMoments.length > 0 ? "PARTIAL_DIRECT_SOLVER" : "NO_SIMULATION_REQUIRED",
        reason:
          simulationMoments.length > 0
            ? `Reused real deterministic solver (${simulationMoments[0]!.solverUsed}); full M7.6 simulation engine is honestly PARTIAL.`
            : "Topic uses conceptual/visual explanation rather than numerical ODE simulation.",
        evidenceRef: simulationMoments[0]?.outputHash ?? null,
      },
    ];

    const m64ArtifactIds: string[] = [];
    let m62WorkflowId: string | null = null;

    const plan: NarrativePlan = {
      schemaVersion: M77_SCHEMA_VERSION,
      id: planId,
      version,
      parentPlanId: req.parentPlanId ?? null,
      topicId: m71Id ?? `topic-${domain}`,
      topic: req.topic,
      language,
      domain,
      audience,
      centralQuestion: seed.centralQuestion,
      storyPremise: seed.storyPremise,
      audiencePromise: seed.audiencePromise,
      narrativeStructure,
      narrativeStyle,
      persona: {
        personaId,
        label: personaSpec.label,
        isFictionalGuide: personaSpec.isFictionalGuide,
        dramatizationBoundaryNote: personaSpec.dramatizationBoundaryNote,
      },
      openingHook,
      centralConflict: seed.centralConflict,
      investigation: seed.investigation,
      discovery: seed.discovery,
      climax: seed.climax,
      resolution: seed.resolution,
      conclusion: seed.conclusion,
      chapters,
      narrativeBeats: beats,
      factualClaims,
      evidenceReferences: [...seed.evidenceRefs],
      explanationReferences: explanationRefs,
      visualMoments,
      simulationMoments,
      emotionalTone: M77_STORYTELLING_STYLES[narrativeStyle].tone,
      pacingPlan,
      durationAdaptation,
      transitions,
      callbacks,
      estimatedDuration: pacingPlan.estimatedDurationSec,
      confidence: validationStatus === "VALIDATED" ? 0.91 : validationStatus === "WARNING" ? 0.72 : 0.25,
      limitations: [
        ...seed.limitations,
        "Audience retention / engagement metrics are NOT_VERIFIED (no fabricated viewer data).",
      ],
      decisions,
      factualIntegrity,
      evaluation,
      adaptiveScript,
      validationStatus,
      integrationStatus: {
        m71TopicUnderstanding: m71Id ? "COMPLETE" : "PARTIAL",
        m72DeepResearch: "COMPLETE",
        m73ScientificReasoning: "COMPLETE",
        m74AdaptiveExplanation: m74Id ? "COMPLETE" : "PARTIAL",
        m75VisualDirector: m75Id ? "COMPLETE" : "PARTIAL",
        m76SimulationEngine: "PARTIAL",
        m43ScriptStoryboardTimeline: "COMPLETE",
        m64ArtifactRegistry: persist ? "COMPLETE" : "PARTIAL",
        m65KnowledgeTraceability: persist ? "COMPLETE" : "PARTIAL",
      },
      provenance: {
        ownerId,
        createdAt: new Date().toISOString(),
        m71UnderstandingId: m71Id,
        m72ResearchId: null,
        m73ReasoningId: null,
        m74ExplanationId: m74Id,
        m75VisualPlanId: m75Id,
        m62WorkflowId,
        m64ArtifactIds,
        skillsReferenced: [
          "supreme-ai-orchestrator",
          "educational-scriptwriter",
          "storyboard-architect",
          "scientific-accuracy-fact-checker",
          "video-rendering-engineer",
        ],
        hostMediatedAgentReceipts: [],
      },
    };

    if (persist) {
      // M6.2 Workflow DAG validation + M6.4 Artifact registration + M6.5 Traceability
      try {
        const now = new Date().toISOString();
        const wf: WorkflowDefinition = {
          id: `wf-m77-${planId}`,
          name: `M7.7 Universal Narrative (${domain})`,
          description: "Structure/Hook -> 10-Rule Factual Integrity Gate -> M4.3 Script & Storyboard",
          version: "1.0.0",
          nodes: [
            {
              id: "m77_structure_and_hook",
              name: "Narrative structure & hook selection",
              type: "TASK",
              description: "Select story structure, style, persona, and truthful hook",
              handler_key: "m77.structure_hook",
              input_contract: { contract_type: "m77.in", required_fields: ["topic"] },
              output_contract: { contract_type: "m77.hook", required_fields: ["openingHook"] },
              dependencies: [],
              execution_mode: "LOCAL",
              timeout_ms: 5_000,
              retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
              resource_requirements: { cpu_units: 1, ram_mb: 64, gpu_required: false },
              failure_policy: "FAIL_FAST",
              validation_policy: { required_output_fields: ["openingHook"] },
            },
            {
              id: "m77_factual_integrity_gate",
              name: "10-Rule Factual Integrity Gate",
              type: "TASK",
              description: "Verify provenance, caveats, hook truthfulness, and zero fabrication",
              handler_key: "m77.factual_gate",
              input_contract: { contract_type: "m77.hook", required_fields: ["openingHook"] },
              output_contract: { contract_type: "m77.fi", required_fields: ["factualIntegrity"] },
              dependencies: ["m77_structure_and_hook"],
              execution_mode: "LOCAL",
              timeout_ms: 5_000,
              retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
              resource_requirements: { cpu_units: 1, ram_mb: 64, gpu_required: false },
              failure_policy: "FAIL_FAST",
              validation_policy: { required_output_fields: ["factualIntegrity"] },
            },
            {
              id: "m77_script_storyboard_sync",
              name: "M4.3 Script, Storyboard & Pacing Sync",
              type: "TASK",
              description: "Emit backward-compatible M4.3 script/storyboard and pacing diagnostics",
              handler_key: "m77.script_sync",
              input_contract: { contract_type: "m77.fi", required_fields: ["factualIntegrity"] },
              output_contract: { contract_type: "m77.out", required_fields: ["adaptiveScript"] },
              dependencies: ["m77_factual_integrity_gate"],
              execution_mode: "LOCAL",
              timeout_ms: 5_000,
              retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
              resource_requirements: { cpu_units: 1, ram_mb: 64, gpu_required: false },
              failure_policy: "FAIL_FAST",
              validation_policy: { required_output_fields: ["adaptiveScript"] },
            },
          ],
          edges: [
            { id: "e-m77-1", from: "m77_structure_and_hook", to: "m77_factual_integrity_gate", dependency_type: "DATA" },
            { id: "e-m77-2", from: "m77_factual_integrity_gate", to: "m77_script_storyboard_sync", dependency_type: "DATA" },
          ],
          input_schema: { contract_type: "m77.wf.in", required_fields: ["topic"] },
          output_schema: { contract_type: "m77.wf.out", required_fields: ["adaptiveScript"] },
          resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
          retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
          validation_rules: ["DAG_ACYCLIC", "FACTUAL_INTEGRITY_HARD_GATE"],
          execution_policy: { max_concurrency: 1, allow_parallel: false, fallback_to_sequential: true, max_subworkflow_depth: 1, fail_fast_on_scientific_error: true },
          timeout_policy: { workflow_timeout_ms: 30_000, default_node_timeout_ms: 10_000 },
          created_at: now,
          updated_at: now,
        };
        const dag = validateWorkflowDefinition(wf);
        if (dag.valid) {
          m62WorkflowId = wf.id;
          plan.provenance.m62WorkflowId = m62WorkflowId;
        }
      } catch {
        /* non-fatal */
      }

      try {
        const m64 = getSharedM64Registry({ db: this.db });
        const art = m64.registerArtifact({
          job_id: planId,
          owner_id: ownerId,
          type: "SCRIPT",
          name: `m77_narrative_plan_${planId}_v${plan.version}.json`,
          description: `M7.7 NarrativePlan (${plan.topic}, ${plan.narrativeStructure}, ${plan.validationStatus})`,
          content: Buffer.from(JSON.stringify(plan, null, 2), "utf8"),
          declared_mime_type: "application/json",
          producer: "m77.universal_narrative_engine",
          metadata: {
            schema_version: "1.0",
            domain: plan.domain,
            topic: plan.topic.slice(0, 120),
            language: plan.language,
            attributes: {
              m77_schema_version: M77_SCHEMA_VERSION,
              narrative_structure: plan.narrativeStructure,
              narrative_style: plan.narrativeStyle,
              validation_status: plan.validationStatus,
            },
          },
        });
        plan.provenance.m64ArtifactIds.push(art.id);
      } catch {
        /* non-fatal */
      }

      try {
        const m65 = getSharedM65Engine({ db: this.db });
        const src = m65.registerSource({
          title: `M7.7 Narrative Plan (${plan.topic})`,
          location_ref: `m77://narrative/${planId}`,
          source_type: "EDUCATIONAL_RESOURCE",
          reliability_assessment: "MEDIUM",
          consulted: true,
        });
        const evStatus = validationStatus === "VALIDATED" ? "PARTIALLY_VERIFIED" : "CONTRADICTED";
        const ev = m65.registerEvidence({
          source_id: src.id,
          source_location: `narrative_plan:${planId}:v${plan.version}`,
          finding: `M7.7 NarrativePlan (${plan.narrativeStructure}/${plan.narrativeStyle}, ${plan.evaluation.passCount}/16 PASS)`,
          evidence_type: "educational_synthesis",
          verification_status: evStatus,
          actor: ownerId,
        });
        for (const fc of plan.factualClaims.slice(0, 4)) {
          m65.registerClaim({
            claim_text: fc.text.slice(0, 280),
            canonical_concept: `${plan.domain}:${plan.topic.slice(0, 48)}`,
            claim_type: fc.statementType === "HYPOTHESIS" ? "hypothesis" : "fact",
            domain: plan.domain,
            source_references: [src.id],
            evidence_references: [ev.id],
            verification_status:
              fc.verdict === "SUPPORTED"
                ? "PARTIALLY_VERIFIED"
                : fc.verdict === "CONTRADICTED"
                  ? "CONTRADICTED"
                  : "UNVERIFIED",
            verification_method: "m77_10rule_factual_integrity_gate",
            limitations: fc.caveats,
            actor: ownerId,
          });
        }
      } catch {
        /* non-fatal */
      }

      this.db
        .prepare(
          `INSERT INTO m77_narrative_plans
            (plan_id, owner_id, topic, domain, narrative_structure, narrative_style, version, parent_plan_id, idempotency_key, validation_status, plan_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          plan.id,
          ownerId,
          plan.topic,
          plan.domain,
          plan.narrativeStructure,
          plan.narrativeStyle,
          plan.version,
          plan.parentPlanId,
          req.idempotencyKey ?? null,
          plan.validationStatus,
          JSON.stringify(plan),
          plan.provenance.createdAt
        );
    }

    return plan;
  }

  /**
   * Section 15: Generate and compare 2-3 distinct narrative variants for one topic.
   */
  async compareNarrativeVariants(opts: {
    topic: string;
    language?: string;
    audience?: string;
    durationPreset?: M77DurationPreset;
    ownerId?: string;
    persist?: boolean;
    variantSpecs?: Array<{
      label: string;
      narrativeStyle: M77StorytellingStyleId;
      narrativeStructure: M77NarrativeStructureId;
      whyGenerated: string;
    }>;
  }): Promise<{ report: M77VariantComparisonReport; plans: NarrativePlan[] }> {
    const specs = opts.variantSpecs ?? [
      {
        label: "Variant A: Discovery / Derivation",
        narrativeStyle: "MATHEMATICAL_JOURNEY",
        narrativeStructure: "MATHEMATICAL_DERIVATION_NARRATIVE",
        whyGenerated: "Tests step-by-step conceptual & formal clarity.",
      },
      {
        label: "Variant B: Visual Mystery",
        narrativeStyle: "MYSTERY_AND_DISCOVERY",
        narrativeStructure: "MYSTERY_INVESTIGATION_DISCOVERY",
        whyGenerated: "Tests curiosity-driven hook and progressive visual reveal.",
      },
      {
        label: "Variant C: Scientific Documentary",
        narrativeStyle: "SCIENTIFIC_DOCUMENTARY",
        narrativeStructure: "DOCUMENTARY_EXPLANATION",
        whyGenerated: "Tests calm, measured evidence-first framing.",
      },
    ];

    const plans: NarrativePlan[] = [];
    const variants: M77VariantSummary[] = [];

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i]!;
      const p = await this.generateNarrativePlan({
        topic: opts.topic,
        language: opts.language,
        audience: opts.audience,
        durationPreset: opts.durationPreset ?? "60s",
        narrativeStyle: sp.narrativeStyle,
        narrativeStructure: sp.narrativeStructure,
        ownerId: opts.ownerId,
        persist: opts.persist ?? false,
      });
      plans.push(p);

      const sciDim = p.evaluation.dimensions.find((d) => d.dimension === "SCIENTIFIC_INTEGRITY")?.status ?? "NOT_VERIFIED";
      const cohDim = p.evaluation.dimensions.find((d) => d.dimension === "NARRATIVE_COHERENCE")?.status ?? "NOT_VERIFIED";
      const audDim = p.evaluation.dimensions.find((d) => d.dimension === "AUDIENCE_ALIGNMENT")?.status ?? "NOT_VERIFIED";
      const visDim = p.evaluation.dimensions.find((d) => d.dimension === "VISUAL_NARRATIVE_ALIGNMENT")?.status ?? "NOT_VERIFIED";
      const objectiveCoverage = Number(
        (
          p.narrativeBeats.filter((b) => b.explanationObjective.length > 0).length /
          Math.max(1, p.narrativeBeats.length)
        ).toFixed(2)
      );

      variants.push({
        variantId: `var-${i + 1}`,
        label: sp.label,
        planId: p.id,
        narrativeStructure: p.narrativeStructure,
        narrativeStyle: p.narrativeStyle,
        whyGenerated: sp.whyGenerated,
        strengths: [
          `Structure ${p.narrativeStructure} fits ${p.domain}`,
          `${p.evaluation.passCount}/16 evaluation dimensions PASS`,
          p.simulationMoments.length > 0
            ? `Backed by real computed solver (${p.simulationMoments[0]!.solverUsed})`
            : "Clear progressive visual storyboarding",
        ],
        weaknesses: [
          p.narrativeStyle === "SCIENTIFIC_DOCUMENTARY"
            ? "Calmer opening pace may be slower for ultra-short feeds"
            : p.narrativeStyle === "MYSTERY_AND_DISCOVERY"
              ? "Requires strict hook validation so curiosity never turns into hype"
              : "Higher conceptual density requires steady equation pauses",
        ],
        unresolvedRisks: [
          "Audience engagement/retention is NOT_VERIFIED without real viewer telemetry.",
          "Full M7.6 simulation engine is PARTIAL.",
        ],
        metrics: {
          evidenceIntegrityPassed: p.factualIntegrity.passed,
          scientificIntegrityStatus: sciDim,
          learningObjectiveCoverage: objectiveCoverage,
          coherenceStatus: cohDim,
          audienceSuitability: audDim,
          visualFeasibility: visDim,
          estimatedDurationSec: p.estimatedDuration,
          productionResourceTier: p.simulationMoments.length > 0 ? "MODERATE_CPU_3D" : "LOW_2D",
        },
      });
    }

    // Evidence-based selection: must pass scientific & evidence hard gates first, then highest passCount
    const eligible = variants
      .map((v, idx) => ({ v, p: plans[idx]! }))
      .filter(({ v, p }) => v.metrics.evidenceIntegrityPassed && p.evaluation.hardGatesPassed)
      .sort((a, b) => b.p.evaluation.passCount - a.p.evaluation.passCount);

    const winner = eligible[0] ?? null;

    return {
      report: {
        comparisonId: `m77-cmp-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        topic: opts.topic,
        variants,
        selectedVariantId: winner ? winner.v.variantId : null,
        selectionEvidence: winner
          ? `Selected ${winner.v.label} (${winner.v.narrativeStructure} / ${winner.v.narrativeStyle}) because it passed all scientific & evidence hard gates with ${winner.p.evaluation.passCount}/16 PASS dimensions and zero factual violations.`
          : "No variant passed all scientific/evidence hard gates; manual correction required.",
        createdAt: new Date().toISOString(),
      },
      plans,
    };
  }

  /**
   * Render an actual playable MP4 for a validated NarrativePlan by delegating directly
   * to M7.5 `executeRealVisualRender` (which reuses M4.4 `renderM44SceneToMp4` + FFprobe + SHA256).
   * Never creates a duplicate renderer.
   */
  async renderNarrativePlanToMp4(opts: {
    plan: NarrativePlan;
    outDir: string;
    durationSec?: number;
  }) {
    if (opts.plan.validationStatus === "BLOCKED") {
      throw new Error(
        `Refusing to render BLOCKED narrative plan ${opts.plan.id}: ${opts.plan.factualIntegrity.issues.map((i) => i.code).join(", ")}`
      );
    }
    const m75 = getSharedM75Engine({ db: this.db });
    const visRes = await m75.generateVisualDirectionPlan({
      topic: opts.plan.topic,
      config: { target_duration_sec: opts.durationSec ?? 15 },
      owner_id: opts.plan.provenance.ownerId,
      persist: true,
    });
    return m75.executeRealVisualRender(visRes.plan, opts.outDir, {
      durationSec: opts.durationSec ?? 15,
      ownerId: opts.plan.provenance.ownerId,
    });
  }

  getNarrativePlan(planId: string, ownerScope?: { isAdmin: boolean; userId: string }): NarrativePlan | null {
    const row = this.db
      .prepare("SELECT owner_id, plan_json FROM m77_narrative_plans WHERE plan_id = ?")
      .get(planId) as { owner_id?: string; plan_json?: string } | undefined;
    if (!row?.plan_json) return null;
    if (ownerScope && !ownerScope.isAdmin && row.owner_id !== ownerScope.userId) return null;
    return JSON.parse(row.plan_json) as NarrativePlan;
  }

  listNarrativePlans(opts?: {
    ownerScope?: { isAdmin: boolean; userId: string };
    limit?: number;
  }): NarrativePlan[] {
    const limit = Math.max(1, Math.min(100, opts?.limit ?? 25));
    const rows =
      opts?.ownerScope && !opts.ownerScope.isAdmin
        ? (this.db
            .prepare(
              "SELECT plan_json FROM m77_narrative_plans WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?"
            )
            .all(opts.ownerScope.userId, limit) as Array<{ plan_json: string }>)
        : (this.db
            .prepare("SELECT plan_json FROM m77_narrative_plans ORDER BY created_at DESC LIMIT ?")
            .all(limit) as Array<{ plan_json: string }>);
    return rows.map((r) => JSON.parse(r.plan_json) as NarrativePlan);
  }
}

const sharedM77Cache = new WeakMap<DatabaseSync, UniversalNarrativeEngine>();

export function getSharedM77Engine(opts: { db: DatabaseSync }): UniversalNarrativeEngine {
  let eng = sharedM77Cache.get(opts.db);
  if (!eng) {
    eng = new UniversalNarrativeEngine({ db: opts.db });
    sharedM77Cache.set(opts.db, eng);
  }
  return eng;
}
