"use client";

import React from "react";
import type { UiLang } from "@/lib/uiLocale";
import {
  statusTone,
  type M71UnderstandingPlanView,
  type M74PlanPreview,
  type M75PlanPreview,
  type M77PlanPreview,
  type M77VariantSummary,
  type M78PlanPreview,
  type M79QualityReportPreview,
  type M710PlanPreview,
  type PlanPreviewData,
} from "./types";

export interface M77ControlState {
  showControls: boolean;
  setShowControls: React.Dispatch<React.SetStateAction<boolean>>;
  mode: "AUTO" | "CUSTOM";
  setMode: (v: "AUTO" | "CUSTOM") => void;
  style: string;
  setStyle: (v: string) => void;
  structure: string;
  setStructure: (v: string) => void;
  durationPreset: "30s" | "60s" | "3m" | "5m" | "10m" | "long_form";
  setDurationPreset: (v: "30s" | "60s" | "3m" | "5m" | "10m" | "long_form") => void;
  hookType: string;
  setHookType: (v: string) => void;
  persona: string;
  setPersona: (v: string) => void;
  compareVariants: boolean;
  setCompareVariants: (v: boolean) => void;
}

export interface M78ControlState {
  showControls: boolean;
  setShowControls: React.Dispatch<React.SetStateAction<boolean>>;
  provider: "auto" | "edge_tts" | "sapi_tts";
  setProvider: (v: "auto" | "edge_tts" | "sapi_tts") => void;
  deliveryStyle: string;
  setDeliveryStyle: (v: string) => void;
  speechPace: "slow" | "normal" | "brisk";
  setSpeechPace: (v: "slow" | "normal" | "brisk") => void;
  musicStyle: string;
  setMusicStyle: (v: string) => void;
  qualityProfile: string;
  setQualityProfile: (v: string) => void;
  narrationEnabled: boolean;
  setNarrationEnabled: (v: boolean) => void;
  musicEnabled: boolean;
  setMusicEnabled: (v: boolean) => void;
  sfxEnabled: boolean;
  setSfxEnabled: (v: boolean) => void;
  voiceOnly: boolean;
  setVoiceOnly: (v: boolean) => void;
  audioDesc: boolean;
  setAudioDesc: (v: boolean) => void;
}

interface IntelligencePreviewsSectionProps {
  uiLang: UiLang;
  m74Plan: M74PlanPreview | null;
  m75Plan: M75PlanPreview | null;
  m77: M77ControlState;
  m77Plan: M77PlanPreview | null;
  m77VariantSummary: M77VariantSummary | null;
  m78: M78ControlState;
  m78Plan: M78PlanPreview | null;
  m79Report: M79QualityReportPreview | null;
  m710Plan: M710PlanPreview | null;
  understandingPlan: M71UnderstandingPlanView | null;
  editedNormalizedTopic: string;
  setEditedNormalizedTopic: (v: string) => void;
  onApplyNormalizedTopic: (trimmed: string) => void;
  planPreview: PlanPreviewData | null;
}

export function IntelligencePreviewsSection({
  uiLang,
  m74Plan,
  m75Plan,
  m77,
  m77Plan,
  m77VariantSummary,
  m78,
  m78Plan,
  m79Report,
  m710Plan,
  understandingPlan,
  editedNormalizedTopic,
  setEditedNormalizedTopic,
  onApplyNormalizedTopic,
  planPreview,
}: IntelligencePreviewsSectionProps) {
  return (
    <>
      {/* M7.4 Adaptive Explanation Concise Preview */}
      {m74Plan && (
        <div
          data-testid="m74-explanation-panel"
          className="rounded-lg border border-emerald-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/70 pb-2">
            <strong className="text-emerald-200">
              M7.4 Adaptive Explanation Preview ({m74Plan.audience_profile.audience_level} · {m74Plan.audience_profile.explanation_depth})
            </strong>
            <span className="rounded border border-emerald-600/60 bg-emerald-950/60 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
              {m74Plan.status} · Hard Gate: {m74Plan.quality_report.scientific_accuracy_hard_gate_passed ? "PASS" : "BLOCKED"}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-gray-300">
            <div>
              <strong>Strategy &amp; Style:</strong> {m74Plan.explanation_strategy.primary_strategy} ({m74Plan.explanation_strategy.selected_styles.join(", ")})
            </div>
            <div>
              <strong>Estimated Structural Complexity:</strong> {m74Plan.difficulty_profile.overall_band} ({Math.round(m74Plan.difficulty_profile.composite_estimate_0_to_1 * 100)}/100)
            </div>
          </div>
          <div className="text-gray-300">
            <strong>Main Concepts:</strong> {m74Plan.core_concepts.map((c) => c.name).join(" → ")}
          </div>
          <div className="text-gray-300">
            <strong>Explanation Sequence:</strong>
            <ol className="list-decimal pl-5 mt-1 space-y-0.5">
              {m74Plan.explanation_segments.map((s) => (
                <li key={s.segment_id}>
                  <span className="font-mono text-emerald-300">[{s.explanation_level} · {s.estimated_duration}s]</span> {s.key_message}
                </li>
              ))}
            </ol>
          </div>
          {m74Plan.limitations.length > 0 && (
            <div className="text-amber-300">
              <strong>Important Assumptions &amp; Limitations:</strong> {m74Plan.limitations.join(" | ")}
            </div>
          )}
        </div>
      )}

      {/* M7.5 Autonomous Visual Direction Concise Preview */}
      {m75Plan && (
        <div
          data-testid="m75-visual-panel"
          className="rounded-lg border border-violet-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-900/70 pb-2">
            <strong className="text-violet-200">
              M7.5 Autonomous Visual Direction ({m75Plan.visual_style} · {m75Plan.rendering_requirements.primary_3d_classification})
            </strong>
            <span className="rounded border border-violet-600/60 bg-violet-950/60 px-2 py-0.5 font-mono text-[10px] text-violet-200">
              {m75Plan.status} · Visual Gate: {m75Plan.quality_report.scientific_visual_hard_gate_passed ? "PASS" : "BLOCKED"} ({Math.round(m75Plan.quality_report.weighted_score_0_to_1 * 100)}/100)
            </span>
          </div>
          <div className="text-gray-300">
            <strong>Representation per Concept &amp; 2D/3D Decisions:</strong>
            <ul className="list-disc pl-5 mt-1 space-y-0.5">
              {m75Plan.representation_decisions.map((r) => (
                <li key={r.decision_id}>
                  <span className="font-mono text-violet-300">[{r.selected_representation} · {r.render_3d_classification}]</span> {r.concept_name}
                </li>
              ))}
            </ul>
          </div>
          <div className="text-gray-300">
            <strong>Major Animation Sequences:</strong>{" "}
            {m75Plan.motion_direction.events
              .slice(0, 4)
              .map((m) => `${m.motion_type} (${m.start_sec}s, ${m.duration_sec}s)`)
              .join(" → ")}
          </div>
          <div className="text-amber-300">
            <strong>Visual &amp; Renderer Limitations:</strong>{" "}
            {m75Plan.rendering_requirements.runtime_capabilities.honest_3d_note}
          </div>
        </div>
      )}

      {/* M7.7 Universal Narrative & Storytelling Controls */}
      <div className="border-t border-gray-800 pt-3 space-y-2" data-testid="m77-narrative-controls">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => m77.setShowControls((v) => !v)}
            className="text-xs text-amber-300 hover:underline"
          >
            {m77.showControls
              ? uiLang === "en"
                ? "▾ Hide M7.7 Narrative & Storytelling Controls"
                : "▾ Ẩn tùy chọn kể chuyện M7.7"
              : uiLang === "en"
                ? "▸ M7.7 Narrative & Storytelling Controls (Style, Structure, Hook, Persona, Duration, Variants)"
                : "▸ Tùy chọn Kể chuyện M7.7 (Phong cách, Cấu trúc, Hook, Thời lượng)"}
          </button>
          <div className="flex items-center gap-2 text-xs">
            <label className="text-gray-400">Narrative Mode:</label>
            <select
              value={m77.mode}
              onChange={(e) => m77.setMode(e.target.value as "AUTO" | "CUSTOM")}
              className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-white"
            >
              <option value="AUTO">AUTO (Domain-adaptive structure &amp; verified hooks)</option>
              <option value="CUSTOM">Custom Narrative Controls</option>
            </select>
          </div>
        </div>
        {m77.showControls && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
            <div>
              <label className="block text-gray-400 mb-1">Narrative Style</label>
              <select value={m77.style} onChange={(e) => m77.setStyle(e.target.value)} disabled={m77.mode === "AUTO"} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                <option value="EDUCATIONAL_EXPLAINER">Educational Explainer</option>
                <option value="SCIENTIFIC_DOCUMENTARY">Scientific Documentary</option>
                <option value="CINEMATIC_SCIENCE">Cinematic Science</option>
                <option value="MYSTERY_AND_DISCOVERY">Mystery and Discovery</option>
                <option value="INVESTIGATIVE">Investigative</option>
                <option value="HISTORICAL_SCIENCE">Historical Science</option>
                <option value="EXPERIMENTAL">Experimental</option>
                <option value="MATHEMATICAL_JOURNEY">Mathematical Journey</option>
                <option value="ENGINEERING_CASE_STUDY">Engineering Case Study</option>
                <option value="TECHNICAL_DEEP_DIVE">Technical Deep Dive</option>
                <option value="CONCEPTUAL_VISUALIZATION">Conceptual Visualization</option>
                <option value="NARRATIVE_SCIENCE">Narrative Science</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Story Structure</label>
              <select value={m77.structure} onChange={(e) => m77.setStructure(e.target.value)} disabled={m77.mode === "AUTO"} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                <option value="AUTO">Auto-select (15 Structures)</option>
                <option value="MYSTERY_INVESTIGATION_DISCOVERY">Mystery → Investigation → Discovery</option>
                <option value="QUESTION_EXPLORATION_ANSWER">Question → Exploration → Answer</option>
                <option value="PROBLEM_MECHANISM_SOLUTION">Problem → Mechanism → Solution</option>
                <option value="OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT">Observation → Hypothesis → Experiment → Result</option>
                <option value="HISTORICAL_DISCOVERY_JOURNEY">Historical Discovery Journey</option>
                <option value="MYTH_EVIDENCE_CORRECTION">Myth → Evidence → Correction</option>
                <option value="JOURNEY_THROUGH_SYSTEM">Journey Through a System</option>
                <option value="FAILURE_DEBUGGING_UNDERSTANDING">Failure → Debugging → Understanding</option>
                <option value="PREDICTION_SIMULATION_VERIFICATION">Prediction → Simulation → Verification</option>
                <option value="MATHEMATICAL_DERIVATION_NARRATIVE">Mathematical Derivation Narrative</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Duration Adaptation</label>
              <select value={m77.durationPreset} onChange={(e) => m77.setDurationPreset(e.target.value as M77ControlState["durationPreset"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="30s">30 seconds (Compact + Caveats Preserved)</option>
                <option value="60s">60 seconds (Short-Form Explainer)</option>
                <option value="3m">3 minutes</option>
                <option value="5m">5 minutes</option>
                <option value="10m">10 minutes</option>
                <option value="long_form">Long-form (15m+)</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Hook Style</label>
              <select value={m77.hookType} onChange={(e) => m77.setHookType(e.target.value)} disabled={m77.mode === "AUTO"} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                <option value="AUTO">Auto Truthful Hook</option>
                <option value="INTRIGUING_QUESTION">Intriguing Question</option>
                <option value="COUNTERINTUITIVE_FACT">Counterintuitive Fact</option>
                <option value="VISUAL_MYSTERY">Visual Mystery</option>
                <option value="REAL_WORLD_PROBLEM">Real-World Problem</option>
                <option value="SCIENTIFIC_PREDICTION">Scientific Prediction</option>
                <option value="MATHEMATICAL_PARADOX">Mathematical Paradox</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Narrator Persona</label>
              <select value={m77.persona} onChange={(e) => m77.setPersona(e.target.value)} disabled={m77.mode === "AUTO"} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                <option value="AUTO">Auto Persona</option>
                <option value="NEUTRAL_SCIENTIFIC_NARRATOR">Neutral Scientific Narrator</option>
                <option value="CURIOUS_INVESTIGATOR">Curious Investigator</option>
                <option value="DOCUMENTARY_NARRATOR">Documentary Narrator</option>
                <option value="EXPERIMENTAL_GUIDE">Experimental Guide</option>
                <option value="HISTORICAL_GUIDE">Historical Guide</option>
                <option value="TECHNICAL_INSTRUCTOR">Technical Instructor</option>
              </select>
            </div>
            <div className="flex items-end">
              <label className="inline-flex items-center gap-2 text-gray-300">
                <input type="checkbox" checked={m77.compareVariants} onChange={(e) => m77.setCompareVariants(e.target.checked)} />
                <span>Compare Narrative Variants</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* M7.7 Narrative Preview Panel */}
      {m77Plan && (
        <div
          data-testid="m77-narrative-panel"
          className="rounded-lg border border-amber-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-900/60 pb-2">
            <strong className="text-amber-200">
              M7.7 Universal Narrative Plan ({m77Plan.narrativeStructure} · {m77Plan.narrativeStyle})
            </strong>
            <span className="font-mono text-[11px] text-amber-300">
              {m77Plan.validationStatus} · Hard Gates: {m77Plan.evaluation.hardGatesPassed ? "PASS" : "BLOCKED"} ({m77Plan.evaluation.passCount}/16)
            </span>
          </div>
          <div className="text-gray-200">
            <strong>Central Question:</strong> {m77Plan.centralQuestion}
          </div>
          <div className="text-gray-300">
            <strong>Validated Hook ({m77Plan.openingHook.hookType}):</strong> {m77Plan.openingHook.text}
          </div>
          <div className="text-gray-300">
            <strong>Narrative Beats ({m77Plan.estimatedDuration}s · {m77Plan.persona.label}):</strong>{" "}
            {m77Plan.narrativeBeats.map((b) => `${b.role}: ${b.title} (${b.estimatedDurationSec}s)`).join(" → ")}
          </div>
          {m77VariantSummary && (
            <div className="text-emerald-300">
              <strong>Variant Comparison ({m77VariantSummary.variants.length} variants):</strong> {m77VariantSummary.selectionEvidence}
            </div>
          )}
          <div className="text-amber-300">
            <strong>Factual Integrity &amp; Limitations:</strong>{" "}
            {m77Plan.factualIntegrity.checkedStatementCount} statements verified · {m77Plan.limitations[0]}
          </div>
        </div>
      )}

      {/* M7.8 Universal Adaptive Audio Intelligence Controls */}
      <div className="border-t border-gray-800 pt-3 space-y-2" data-testid="m78-audio-controls">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => m78.setShowControls((v) => !v)}
            className="text-xs font-medium text-emerald-300 hover:text-emerald-200"
          >
            {m78.showControls
              ? "▾ M7.8 Adaptive Audio Controls (Voice · Pacing · Music · SFX · Quality)"
              : "▸ M7.8 Adaptive Audio Controls (Probed TTS · Speech-First Mixing · Accessibility)"}
          </button>
        </div>
        {m78.showControls && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-lg border border-emerald-900/60 bg-slate-950/70 p-3 text-xs">
            <div>
              <label className="block text-gray-300 mb-1">TTS Provider (Live Probed)</label>
              <select value={m78.provider} onChange={(e) => m78.setProvider(e.target.value as M78ControlState["provider"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="auto">Auto (edge_tts → local SAPI fallback)</option>
                <option value="edge_tts">edge_tts (Neural, online)</option>
                <option value="sapi_tts">sapi_tts (Windows SAPI offline en-US)</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-300 mb-1">Narration Style</label>
              <select value={m78.deliveryStyle} onChange={(e) => m78.setDeliveryStyle(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="neutral_educational">Neutral Educational</option>
                <option value="scientific_documentary">Scientific Documentary</option>
                <option value="mathematical_explanation">Mathematical Explanation</option>
                <option value="technical_lecture">Technical Lecture</option>
                <option value="experimental_guide">Experimental Guide</option>
                <option value="calm_instructional">Calm Instructional</option>
                <option value="conversational_explanation">Conversational Explanation</option>
                <option value="curious_discovery">Curious Discovery</option>
                <option value="childrens_educational">Children&apos;s Educational</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-300 mb-1">Speech Pace</label>
              <select value={m78.speechPace} onChange={(e) => m78.setSpeechPace(e.target.value as M78ControlState["speechPace"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="slow">Slow (125 WPM · high technical density)</option>
                <option value="normal">Normal (132–142 WPM)</option>
                <option value="brisk">Brisk (160 WPM)</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-300 mb-1">Background Music Style</label>
              <select value={m78.musicStyle} onChange={(e) => m78.setMusicStyle(e.target.value)} disabled={m78.voiceOnly || !m78.musicEnabled} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                <option value="calm_educational">Calm Educational (FFmpeg local)</option>
                <option value="minimal_ambient">Minimal Ambient</option>
                <option value="documentary">Documentary</option>
                <option value="scientific_technology">Scientific Technology</option>
                <option value="experimental">Experimental</option>
                <option value="curious_exploration">Curious Exploration</option>
                <option value="no_music">No Music (Deliberate NO_MUSIC)</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-300 mb-1">Audio Quality Profile</label>
              <select value={m78.qualityProfile} onChange={(e) => m78.setQualityProfile(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="educational_standard">Educational Standard (-16 LUFS)</option>
                <option value="documentary">Documentary (-16 LUFS)</option>
                <option value="technical_lecture">Technical Lecture (-16 LUFS, -22dB duck)</option>
                <option value="short_form">Short-form (-14 LUFS)</option>
                <option value="voice_only">Voice-Only (-16 LUFS)</option>
                <option value="accessibility_focused">Accessibility-Focused (-24dB duck)</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-4 text-gray-200">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78.narrationEnabled} onChange={(e) => m78.setNarrationEnabled(e.target.checked)} /> Narration</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78.musicEnabled} onChange={(e) => m78.setMusicEnabled(e.target.checked)} /> Music</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78.sfxEnabled} onChange={(e) => m78.setSfxEnabled(e.target.checked)} /> SFX</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78.voiceOnly} onChange={(e) => m78.setVoiceOnly(e.target.checked)} /> Voice-only</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78.audioDesc} onChange={(e) => m78.setAudioDesc(e.target.checked)} /> Audio Desc</label>
            </div>
          </div>
        )}
      </div>

      {/* M7.8 Adaptive Audio Preview Panel */}
      {m78Plan && (
        <div
          data-testid="m78-audio-panel"
          className="rounded-lg border border-emerald-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/60 pb-2">
            <strong className="text-emerald-200">
              M7.8 Adaptive Audio Direction Plan ({m78Plan.narrationStyle} · {m78Plan.language})
            </strong>
            <span className="font-mono text-[11px] text-emerald-300">
              {m78Plan.status} · Provider: {m78Plan.providerSelection.selectedProvider} ({m78Plan.providerSelection.selectedVoice?.voiceId || "none"})
            </span>
          </div>
          <div className="text-gray-200">
            <strong>Delivery &amp; Mixing:</strong> {m78Plan.deliveryStyle} · Mix {m78Plan.mixingProfile.profileId} ({m78Plan.mixingProfile.targetIntegratedLufs} LUFS, TP ≤ {m78Plan.mixingProfile.maxTruePeakDbtp} dBTP)
          </div>
          <div className="text-gray-300">
            <strong>Music &amp; Sound Design:</strong> {m78Plan.musicDirection.profile} ({m78Plan.musicDirection.licenseStatus}) · Sonification cues: {m78Plan.soundDesignDirection.sonificationCount} · Illustrative cues: {m78Plan.soundDesignDirection.illustrativeCount}
          </div>
          <div className="text-gray-300">
            <strong>Pronunciation Rules:</strong> {m78Plan.pronunciationProfile.appliedEntries.length} scientific rules matched · Human review required: {m78Plan.pronunciationProfile.reviewRequired ? "YES" : "NO"}
          </div>
          <div className="text-amber-300">
            <strong>Audio Limitations &amp; Fallback:</strong> Fallback chain [{m78Plan.providerSelection.fallbackChain.join(" → ") || "none"}] · {m78Plan.limitations[0]}
          </div>
        </div>
      )}

      {/* M7.9 Educational Quality Evaluation & Optimization Panel */}
      {m79Report && (
        <div
          data-testid="m79-quality-panel"
          className="rounded-lg border border-sky-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-900/60 pb-2">
            <strong className="text-sky-200">
              M7.9 Educational Quality Evaluation (v{m79Report.version} · 10 Dimensions)
            </strong>
            <span className="font-mono text-[11px] text-sky-300">
              Status: {m79Report.overallStatus} · Human Review: {m79Report.humanReview.status}
            </span>
          </div>
          <div className="text-gray-200">
            <strong>Verdict Rationale:</strong> {m79Report.statusRationale}
          </div>
          <div className="text-gray-300">
            <strong>Dimensions:</strong>{" "}
            {Object.entries(m79Report.evaluationDimensions)
              .map(([k, v]) => `${k}: ${v.status}${v.score !== null ? ` (${v.score})` : ""}`)
              .join(" · ")}
          </div>
          <div className="text-gray-300">
            <strong>Learning Objective Coverage:</strong>{" "}
            {m79Report.objectiveCoverageMatrix.map((o) => `${o.objectiveId}: ${o.status}`).join(" · ")}
          </div>
          {(m79Report.criticalFindings.length > 0 || m79Report.majorDefects.length > 0) && (
            <div className="text-rose-300">
              <strong>Blockers &amp; Major Defects:</strong>{" "}
              {[...m79Report.criticalFindings, ...m79Report.majorDefects]
                .map((f) => `[${f.code} @ ${f.affectedSegmentOrTimestamp}] ${f.description}`)
                .join(" | ")}
            </div>
          )}
          <div className="text-amber-300">
            <strong>Unresolved Risks &amp; Honesty:</strong> {m79Report.unresolvedRisks[0]}
          </div>
        </div>
      )}

      {/* M7.10 Universal Autonomous Production Intelligence Panel */}
      {m710Plan && (
        <div
          data-testid="m710-intelligence-panel"
          className="rounded-lg border border-violet-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-900/60 pb-2">
            <strong className="text-violet-200">
              M7.10 Universal Production Intelligence ({m710Plan.productionMode} · {m710Plan.domain})
            </strong>
            <span className="font-mono text-[11px] text-violet-300">
              Status: {m710Plan.status} · Template: {m710Plan.productionTemplate.templateId}
            </span>
          </div>
          <div className="text-gray-200">
            <strong>Rationale:</strong> {m710Plan.decisionRationale}
          </div>
          <div className="text-gray-300">
            <strong>Strategy:</strong> Research={m710Plan.researchPlan.depth} ({m710Plan.researchPlan.readiness}) · Explanation={m710Plan.explanationPlan.strategy} · Narrative={m710Plan.narrativePlan.structure} · Audio={m710Plan.audioDirectionPlan.providerSelected}/{m710Plan.audioDirectionPlan.musicProfile}
          </div>
          <div className="text-gray-300">
            <strong>Visual &amp; Simulation:</strong> {m710Plan.visualDirectionPlan.representations.join(", ")} ({m710Plan.visualDirectionPlan.resolution}) · Simulation Required={String(m710Plan.simulationPlan.required)} ({m710Plan.simulationPlan.status})
          </div>
          <div className="text-gray-300">
            <strong>Auditable Decisions:</strong>{" "}
            {m710Plan.decisions.map((d) => `${d.category}: ${d.selectedOption}`).join(" · ")}
          </div>
          <div className="text-amber-300">
            <strong>Capability Honesty:</strong> {m710Plan.simulationPlan.honestyNote}
          </div>
        </div>
      )}

      {/* M7.1 Universal Topic Understanding Panel (Optional Inspect & Edit Before Production) */}
      {understandingPlan && (
        <div
          data-testid="m71-understanding-panel"
          className="rounded-lg border border-indigo-700/80 bg-slate-950/90 p-4 text-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-900/70 pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-indigo-200">
                M7.1 Universal Topic Understanding
              </strong>
              <span className="rounded border border-indigo-600/60 bg-indigo-950/70 px-2 py-0.5 font-mono text-[10px] text-indigo-200">
                {understandingPlan.understanding.topic_type}
              </span>
              <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-gray-300">
                {understandingPlan.understanding.understanding_status}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusTone(
                  understandingPlan.domain_classification.primary_domain.capability_status
                )}`}
              >
                Primary: {understandingPlan.domain_classification.primary_domain.name} (
                {understandingPlan.domain_classification.primary_domain.capability_status})
              </span>
              {understandingPlan.domain_classification.supporting_domains.map((sd) => (
                <span
                  key={sd.domain_id}
                  className="rounded border border-gray-700 bg-gray-900 px-2 py-0.5 font-mono text-[10px] text-gray-300"
                >
                  +{sd.name} ({sd.capability_status})
                </span>
              ))}
            </div>
          </div>

          {/* Editable Interpreted Topic */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-gray-400 font-medium">
              {uiLang === "en" ? "Interpreted Topic:" : "Chủ đề đã chuẩn hóa:"}
            </label>
            <input
              type="text"
              value={editedNormalizedTopic}
              onChange={(e) => setEditedNormalizedTopic(e.target.value)}
              className="flex-1 min-w-[200px] rounded border border-gray-700 bg-gray-900 px-2.5 py-1 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                const trimmed = editedNormalizedTopic.trim();
                if (trimmed) onApplyNormalizedTopic(trimmed);
              }}
              className="rounded border border-indigo-500/70 bg-indigo-900/40 px-2.5 py-1 text-[11px] text-indigo-200 hover:bg-indigo-800/60"
            >
              {uiLang === "en" ? "Apply to Topic" : "Áp dụng vào Chủ đề"}
            </button>
          </div>

          {/* Intent, Complexity, Scope & Prerequisites Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-gray-300">
            <div className="rounded border border-gray-800 bg-gray-900/60 p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-indigo-300">Intent &amp; Scope</div>
              <div>
                <strong>Intent:</strong> {understandingPlan.understanding.user_intent.primary_intent}
              </div>
              <div>
                <strong>Scope:</strong> {understandingPlan.understanding.scope.level} ·{" "}
                <strong>Audience:</strong> {understandingPlan.understanding.target_audience}
              </div>
            </div>
            <div className="rounded border border-gray-800 bg-gray-900/60 p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-indigo-300">Complexity &amp; Abstraction</div>
              <div>
                <strong>Complexity:</strong> {understandingPlan.complexity_analysis.category} (
                {Math.round(understandingPlan.complexity_analysis.composite_structural_score * 100)}/100)
              </div>
              <div>
                <strong>Abstraction:</strong> {understandingPlan.complexity_analysis.abstraction_level}
              </div>
            </div>
            <div className="rounded border border-gray-800 bg-gray-900/60 p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-indigo-300">Prerequisite Graph</div>
              <div>
                <strong>Max Depth:</strong> {understandingPlan.prerequisite_graph.max_depth} ·{" "}
                <strong>Cycle:</strong> {understandingPlan.prerequisite_graph.has_cycle ? "DETECTED" : "None (DAG)"}
              </div>
              <div className="truncate" title={understandingPlan.prerequisite_graph.topological_order.join(" → ")}>
                <strong>Order:</strong>{" "}
                {understandingPlan.prerequisite_graph.topological_order.slice(0, 5).join(" → ") || "—"}
              </div>
            </div>
          </div>

          {/* Learning Objectives + Concepts + Recommended Visualizations */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-gray-300">
            <div className="rounded border border-gray-800 bg-gray-900/50 p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-cyan-300">
                Learning Objectives ({understandingPlan.understanding.learning_objectives.length})
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                {understandingPlan.understanding.learning_objectives.slice(0, 4).map((obj, idx) => (
                  <li key={idx}>{obj}</li>
                ))}
              </ul>
            </div>
            <div className="rounded border border-gray-800 bg-gray-900/50 p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-cyan-300">
                Core Concepts ({understandingPlan.concept_decomposition.concepts.length})
              </div>
              <div className="flex flex-wrap gap-1">
                {understandingPlan.concept_decomposition.concepts.slice(0, 8).map((c) => (
                  <span
                    key={c.concept_id}
                    className="rounded border border-gray-700 bg-gray-950 px-1.5 py-0.5 text-[10px] text-gray-200"
                  >
                    {c.canonical_name}
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded border border-gray-800 bg-gray-900/50 p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-cyan-300">
                Recommended Visuals ({understandingPlan.recommended_visualizations.length})
              </div>
              <div className="space-y-1">
                {understandingPlan.recommended_visualizations.slice(0, 4).map((v, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="text-gray-200">{v.representation_type}</span>
                    <span className={`rounded border px-1.5 py-0.2 font-mono ${statusTone(v.support_status)}`}>
                      {v.support_status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Unresolved Questions / Clarification / Gaps */}
          {(understandingPlan.understanding.ambiguity.clarification_required ||
            understandingPlan.understanding.unresolved_questions.length > 0 ||
            understandingPlan.production_constraints.blocking_reasons.length > 0) && (
            <div className="rounded border border-amber-700/70 bg-amber-950/30 p-2.5 text-[11px] text-amber-200 space-y-1">
              {understandingPlan.production_constraints.blocking_reasons.map((r, i) => (
                <div key={`blk-${i}`}>⚠ {r}</div>
              ))}
              {understandingPlan.understanding.ambiguity.clarification_questions.map((q, i) => (
                <div key={`clr-${i}`}>? Clarification suggested: {q}</div>
              ))}
              {understandingPlan.understanding.unresolved_questions.slice(0, 2).map((q, i) => (
                <div key={`unr-${i}`}>• Open question (M7.2 research): {q}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live Plan Preview Card */}
      {planPreview && (
        <div className="rounded-lg border border-cyan-800/80 bg-slate-950/80 p-4 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-cyan-200">
              Production Plan Preview — {planPreview.workflow.workflow_id} v{planPreview.workflow.version}
            </strong>
            <span className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusTone(planPreview.domain_capability_status)}`}>
              Domain: {planPreview.detected_domain ?? "none"} ({planPreview.domain_capability_status})
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-gray-300">
            <div>
              <strong>M6.7 Template:</strong>{" "}
              {planPreview.template
                ? `${planPreview.template.name} v${planPreview.template.version} [${planPreview.template.match_tier}]`
                : "None"}
            </div>
            <div>
              <strong>M4.5 Director:</strong>{" "}
              {planPreview.director_preview.available
                ? `${planPreview.director_preview.visual_method} (${planPreview.director_preview.uses_3d ? "3D+2D" : "2D"}) · ${planPreview.director_preview.scene_count} scenes`
                : "Not available for unsupported domain"}
            </div>
            <div>
              <strong>DAG Branches:</strong>{" "}
              {planPreview.workflow.conditional_branches.length > 0
                ? planPreview.workflow.conditional_branches.join(", ")
                : "Standard (no domain branch)"}
            </div>
          </div>
          {planPreview.warnings.length > 0 && (
            <ul className="list-disc pl-4 text-amber-200">
              {planPreview.warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
