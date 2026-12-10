"use client";

import React from "react";
import type { UiLang } from "@/lib/uiLocale";

export interface M74ControlState {
  showControls: boolean;
  setShowControls: React.Dispatch<React.SetStateAction<boolean>>;
  mode: "auto" | "custom";
  setMode: (v: "auto" | "custom") => void;
  audienceLevel: string;
  setAudienceLevel: (v: string) => void;
  depth: string;
  setDepth: (v: string) => void;
  style: string;
  setStyle: (v: string) => void;
  mathDepth: "NONE" | "INTUITIVE" | "STANDARD" | "RIGOROUS";
  setMathDepth: (v: "NONE" | "INTUITIVE" | "STANDARD" | "RIGOROUS") => void;
  exampleIntensity: "LIGHT" | "BALANCED" | "RICH";
  setExampleIntensity: (v: "LIGHT" | "BALANCED" | "RICH") => void;
  analogyPref: "NONE" | "CAREFUL_BOUNDED" | "PROMINENT_BOUNDED";
  setAnalogyPref: (v: "NONE" | "CAREFUL_BOUNDED" | "PROMINENT_BOUNDED") => void;
  visualPref: "AUTO" | "DIAGRAM_FIRST" | "ANIMATION_FIRST" | "SIMULATION_FIRST";
  setVisualPref: (v: "AUTO" | "DIAGRAM_FIRST" | "ANIMATION_FIRST" | "SIMULATION_FIRST") => void;
  pacingPref: "RELAXED" | "BALANCED" | "DENSE";
  setPacingPref: (v: "RELAXED" | "BALANCED" | "DENSE") => void;
  misconceptionCov: "ESSENTIAL" | "COMPREHENSIVE";
  setMisconceptionCov: (v: "ESSENTIAL" | "COMPREHENSIVE") => void;
}

export interface M75ControlState {
  showControls: boolean;
  setShowControls: React.Dispatch<React.SetStateAction<boolean>>;
  mode: "AUTO" | "CUSTOM";
  setMode: (v: "AUTO" | "CUSTOM") => void;
  style: string;
  setStyle: (v: string) => void;
  dimPref: "AUTO" | "2D" | "3D";
  setDimPref: (v: "AUTO" | "2D" | "3D") => void;
  cameraMove: "MINIMAL" | "BALANCED" | "DYNAMIC";
  setCameraMove: (v: "MINIMAL" | "BALANCED" | "DYNAMIC") => void;
  diagramIntensity: "LOW" | "MEDIUM" | "HIGH";
  setDiagramIntensity: (v: "LOW" | "MEDIUM" | "HIGH") => void;
  animIntensity: "LOW" | "MEDIUM" | "HIGH";
  setAnimIntensity: (v: "LOW" | "MEDIUM" | "HIGH") => void;
  sciDetail: "CONCEPTUAL" | "STANDARD" | "RIGOROUS";
  setSciDetail: (v: "CONCEPTUAL" | "STANDARD" | "RIGOROUS") => void;
  complexity: "SIMPLE" | "BALANCED" | "RICH";
  setComplexity: (v: "SIMPLE" | "BALANCED" | "RICH") => void;
  cinematic: "LOW" | "MEDIUM" | "HIGH";
  setCinematic: (v: "LOW" | "MEDIUM" | "HIGH") => void;
  colorDir: "AUTO" | "DARK_HIGH_CONTRAST" | "CLEAN_BRIGHT" | "DOMAIN_NATIVE";
  setColorDir: (v: "AUTO" | "DARK_HIGH_CONTRAST" | "CLEAN_BRIGHT" | "DOMAIN_NATIVE") => void;
}

export interface AdvancedM6ControlState {
  showAdvanced: boolean;
  setShowAdvanced: React.Dispatch<React.SetStateAction<boolean>>;
  resolution: "720p" | "1080p";
  setResolution: (v: "720p" | "1080p") => void;
  priority: "low" | "normal" | "high" | "urgent";
  setPriority: (v: "low" | "normal" | "high" | "urgent") => void;
  productionMode: "full_video" | "plan_and_evidence_only";
  setProductionMode: (v: "full_video" | "plan_and_evidence_only") => void;
}

interface M74M75ControlsSectionProps {
  uiLang: UiLang;
  m74: M74ControlState;
  advanced: AdvancedM6ControlState;
  m75: M75ControlState;
}

export function M74M75ControlsSection({
  uiLang,
  m74,
  advanced,
  m75,
}: M74M75ControlsSectionProps) {
  return (
    <>
      {/* M7.4 Adaptive Explanation Intelligence Controls (Auto Default + Optional Custom) */}
      <div className="border-t border-gray-800 pt-3 space-y-2" data-testid="m74-explanation-controls">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => m74.setShowControls((v) => !v)}
            className="text-xs text-emerald-300 hover:underline"
          >
            {m74.showControls
              ? uiLang === "en"
                ? "▾ Hide M7.4 Adaptive Explanation Settings"
                : "▾ Ẩn tùy chọn giải thích M7.4"
              : uiLang === "en"
                ? "▸ M7.4 Adaptive Explanation Settings (Audience, Depth, Style, Analogies, Pacing)"
                : "▸ Tùy chọn Giải thích Thích ứng M7.4 (Đối tượng, Độ sâu, Phong cách)"}
          </button>
          <div className="flex items-center gap-2 text-xs">
            <label className="text-gray-400">Mode:</label>
            <select
              value={m74.mode}
              onChange={(e) => m74.setMode(e.target.value as "auto" | "custom")}
              className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-white"
            >
              <option value="auto">Automatic (M7.4 selects best depth &amp; strategy)</option>
              <option value="custom">Custom Explanation Controls</option>
            </select>
          </div>
        </div>
        {m74.showControls && m74.mode === "custom" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
            <div>
              <label className="block text-gray-400 mb-1">Audience Level</label>
              <select value={m74.audienceLevel} onChange={(e) => m74.setAudienceLevel(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="CHILD">Child</option>
                <option value="BEGINNER">Beginner</option>
                <option value="GENERAL_PUBLIC">General Public</option>
                <option value="HIGH_SCHOOL">High School</option>
                <option value="UNIVERSITY">University</option>
                <option value="PROFESSIONAL">Professional</option>
                <option value="RESEARCHER">Researcher</option>
                <option value="EXPERT">Expert</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Explanation Depth</label>
              <select value={m74.depth} onChange={(e) => m74.setDepth(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="VERY_SIMPLE">Very Simple</option>
                <option value="SIMPLE">Simple</option>
                <option value="STANDARD">Standard</option>
                <option value="DETAILED">Detailed</option>
                <option value="ADVANCED">Advanced</option>
                <option value="EXPERT_LEVEL">Expert-Level</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Explanation Style</label>
              <select value={m74.style} onChange={(e) => m74.setStyle(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="SIMPLE">Simple</option>
                <option value="VISUAL">Visual</option>
                <option value="INTUITIVE">Intuitive</option>
                <option value="MATHEMATICAL">Mathematical</option>
                <option value="SCIENTIFIC">Scientific</option>
                <option value="DOCUMENTARY">Documentary</option>
                <option value="EXPERIMENTAL">Experimental</option>
                <option value="CINEMATIC">Cinematic</option>
                <option value="TECHNICAL">Technical</option>
                <option value="DEEP_DIVE">Deep Dive</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Mathematical Depth</label>
              <select value={m74.mathDepth} onChange={(e) => m74.setMathDepth(e.target.value as M74ControlState["mathDepth"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="NONE">Conceptual Only (No Equations)</option>
                <option value="INTUITIVE">Intuitive (Qualified Formulas)</option>
                <option value="STANDARD">Standard Equations</option>
                <option value="RIGOROUS">Rigorous Formalism</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Example Intensity</label>
              <select value={m74.exampleIntensity} onChange={(e) => m74.setExampleIntensity(e.target.value as M74ControlState["exampleIntensity"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="LIGHT">Light</option>
                <option value="BALANCED">Balanced</option>
                <option value="RICH">Rich</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Analogy Preference</label>
              <select value={m74.analogyPref} onChange={(e) => m74.setAnalogyPref(e.target.value as M74ControlState["analogyPref"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="CAREFUL_BOUNDED">Careful (Explicit Limits)</option>
                <option value="PROMINENT_BOUNDED">Prominent (Explicit Limits)</option>
                <option value="NONE">No Analogies</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Visual Preference</label>
              <select value={m74.visualPref} onChange={(e) => m74.setVisualPref(e.target.value as M74ControlState["visualPref"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="AUTO">Auto (M4.2 Capability-Aware)</option>
                <option value="DIAGRAM_FIRST">Diagram First</option>
                <option value="ANIMATION_FIRST">Animation First</option>
                <option value="SIMULATION_FIRST">Simulation First</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Pacing Preference</label>
              <select value={m74.pacingPref} onChange={(e) => m74.setPacingPref(e.target.value as M74ControlState["pacingPref"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="RELAXED">Relaxed</option>
                <option value="BALANCED">Balanced</option>
                <option value="DENSE">Dense</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Misconception Coverage</label>
              <select value={m74.misconceptionCov} onChange={(e) => m74.setMisconceptionCov(e.target.value as M74ControlState["misconceptionCov"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="COMPREHENSIVE">Comprehensive</option>
                <option value="ESSENTIAL">Essential Only</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Optional Advanced Settings */}
      <div className="border-t border-gray-800 pt-3">
        <button
          type="button"
          onClick={() => advanced.setShowAdvanced((v) => !v)}
          className="text-xs text-cyan-300 hover:underline"
        >
          {advanced.showAdvanced
            ? uiLang === "en"
              ? "▾ Hide optional M6 scheduling & output settings"
              : "▾ Ẩn tùy chọn nâng cao M6"
            : uiLang === "en"
              ? "▸ Optional M6 scheduling, resolution & output mode"
              : "▸ Tùy chọn nâng cao (độ phân giải, độ ưu tiên M6, chế độ xuất)"}
        </button>
        {advanced.showAdvanced && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-gray-400 mb-1">Resolution (CPU verified)</label>
              <select
                value={advanced.resolution}
                onChange={(e) => advanced.setResolution(e.target.value as "720p" | "1080p")}
                className="w-full rounded border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
              >
                <option value="1080p">1080p (Full HD)</option>
                <option value="720p">720p (Faster CPU render)</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">M6.3 / M6.6 Priority</label>
              <select
                value={advanced.priority}
                onChange={(e) => advanced.setPriority(e.target.value as "low" | "normal" | "high" | "urgent")}
                className="w-full rounded border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Production Mode</label>
              <select
                value={advanced.productionMode}
                onChange={(e) => advanced.setProductionMode(e.target.value as "full_video" | "plan_and_evidence_only")}
                className="w-full rounded border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
              >
                <option value="full_video">Full Educational Video (MP4 + QC)</option>
                <option value="plan_and_evidence_only">Plan &amp; Scientific Evidence Only (No MP4)</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* M7.5 Autonomous Visual Director Controls (Default AUTO + Optional Custom) */}
      <div className="border-t border-gray-800 pt-3 space-y-2" data-testid="m75-visual-controls">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => m75.setShowControls((v) => !v)}
            className="text-xs text-violet-300 hover:underline"
          >
            {m75.showControls
              ? uiLang === "en"
                ? "▾ Hide M7.5 Visual Direction Controls"
                : "▾ Ẩn tùy chọn đạo diễn hình ảnh M7.5"
              : uiLang === "en"
                ? "▸ M7.5 Visual Direction Controls (Style, 2D/3D, Camera, Animation, Color)"
                : "▸ Tùy chọn Đạo diễn Hình ảnh M7.5 (Phong cách, 2D/3D, Camera, Chuyển động)"}
          </button>
          <div className="flex items-center gap-2 text-xs">
            <label className="text-gray-400">Visual Mode:</label>
            <select
              value={m75.mode}
              onChange={(e) => m75.setMode(e.target.value as "AUTO" | "CUSTOM")}
              className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-white"
            >
              <option value="AUTO">AUTO (M7.5 matches runtime capabilities &amp; domain)</option>
              <option value="CUSTOM">Custom Visual Direction</option>
            </select>
          </div>
        </div>
        {m75.showControls && m75.mode === "CUSTOM" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
            <div>
              <label className="block text-gray-400 mb-1">Visual Style</label>
              <select value={m75.style} onChange={(e) => m75.setStyle(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="SCIENTIFIC_MINIMALISM">Scientific Minimalism</option>
                <option value="CINEMATIC_DOCUMENTARY">Cinematic Documentary</option>
                <option value="TECHNICAL_VISUALIZATION">Technical Visualization</option>
                <option value="MATHEMATICAL_CLARITY">Mathematical Clarity</option>
                <option value="MOLECULAR_VISUALIZATION">Molecular Visualization</option>
                <option value="FUTURISTIC_EDUCATIONAL">Futuristic Educational</option>
                <option value="NATURALISTIC_SCIENTIFIC">Naturalistic Scientific</option>
                <option value="HIGH_CONTRAST_DARK">High-Contrast Dark</option>
                <option value="CLEAN_BRIGHT">Clean Bright</option>
                <option value="EDITORIAL_MOTION_GRAPHICS">Editorial Motion Graphics</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">2D / 3D / Auto</label>
              <select value={m75.dimPref} onChange={(e) => m75.setDimPref(e.target.value as M75ControlState["dimPref"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="AUTO">Automatic (Simplest Accurate Form)</option>
                <option value="2D">2D Diagrams &amp; Motion</option>
                <option value="3D">3D (M4.4 CPU Z-Buffer Where Supported)</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Camera Movement</label>
              <select value={m75.cameraMove} onChange={(e) => m75.setCameraMove(e.target.value as M75ControlState["cameraMove"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="MINIMAL">Minimal (Static Clarity)</option>
                <option value="BALANCED">Balanced (Purposeful Moves)</option>
                <option value="DYNAMIC">Dynamic (Bounded Zoom/Orbit)</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Diagram Intensity</label>
              <select value={m75.diagramIntensity} onChange={(e) => m75.setDiagramIntensity(e.target.value as M75ControlState["diagramIntensity"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Animation Intensity</label>
              <select value={m75.animIntensity} onChange={(e) => m75.setAnimIntensity(e.target.value as M75ControlState["animIntensity"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="LOW">Measured</option>
                <option value="MEDIUM">Balanced</option>
                <option value="HIGH">Dynamic</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Scientific Detail</label>
              <select value={m75.sciDetail} onChange={(e) => m75.setSciDetail(e.target.value as M75ControlState["sciDetail"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="CONCEPTUAL">Conceptual</option>
                <option value="STANDARD">Standard</option>
                <option value="RIGOROUS">Rigorous</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Visual Complexity</label>
              <select value={m75.complexity} onChange={(e) => m75.setComplexity(e.target.value as M75ControlState["complexity"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="SIMPLE">Simple</option>
                <option value="BALANCED">Balanced</option>
                <option value="RICH">Rich</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Cinematic Intensity</label>
              <select value={m75.cinematic} onChange={(e) => m75.setCinematic(e.target.value as M75ControlState["cinematic"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-400 mb-1">Color Direction</label>
              <select value={m75.colorDir} onChange={(e) => m75.setColorDir(e.target.value as M75ControlState["colorDir"])} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                <option value="AUTO">Auto (Domain-Native)</option>
                <option value="DARK_HIGH_CONTRAST">High-Contrast Dark</option>
                <option value="CLEAN_BRIGHT">Clean Bright</option>
                <option value="DOMAIN_NATIVE">Domain Native</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
