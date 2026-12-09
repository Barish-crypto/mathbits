/**
 * M4.2 Universal Domain Visualization — plugin contracts.
 * Additive; does not replace AlgorithmVizKind / free-produce.
 */

export type DomainId =
  | "algorithms"
  | "mathematics"
  | "physics"
  | "chemistry"
  | "biology"
  | "astronomy"
  | "computer_science"
  | "engineering"
  | "geography"
  | "economics";

/** Honest capability — never mark IMPLEMENTED without a verified producer. */
export type DomainCapabilityStatus =
  | "IMPLEMENTED"
  | "PARTIAL"
  | "EXPERIMENTAL"
  | "UNSUPPORTED";

export interface DomainPrimitive {
  id: string;
  kind:
    | "plane"
    | "curve"
    | "point"
    | "vector"
    | "particle"
    | "label"
    | "panel"
    | "molecule"
    | "bond"
    | "orbit"
    | "legend"
    | "timeline"
    | "flow";
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** Pixel polyline for curves / trajectories (board space). */
  points?: Array<{ x: number; y: number }>;
  text?: string;
  style?: Record<string, string | number | boolean | undefined>;
  /** Accessibility / readability hint. */
  a11y?: string;
}

export interface DomainState {
  /** Stable identifier within a run. */
  id: string;
  /** Time along the authoritative timeline (seconds). */
  tSec: number;
  label: string;
  /** Domain-specific payload (positions, scalars, flags). */
  data: Record<string, number | string | boolean | number[]>;
}

export interface DomainSceneFrame {
  index: number;
  stateId: string;
  title: string;
  caption?: string;
  status?: string;
  /** Shown when model is idealized / incomplete. */
  simplificationNote?: string;
  primitives: DomainPrimitive[];
  equationLines?: string[];
  highlightEquationLine?: number;
}

export interface DomainModel {
  domainId: DomainId;
  conceptId: string;
  title: string;
  assumptions: string[];
  units: Record<string, string>;
  parameters: Record<string, number | string>;
}

export interface DomainTimeline {
  durationSec: number;
  states: DomainState[];
  frames: DomainSceneFrame[];
}

export interface DomainValidationIssue {
  severity: "error" | "warning" | "info";
  code: string;
  message: string;
  stateId?: string;
}

export interface DomainValidationResult {
  ok: boolean;
  issues: DomainValidationIssue[];
}

export interface DomainPlugin {
  domainId: DomainId;
  domainName: string;
  supportedConcepts: string[];
  /** Declared overall status for this plugin package. */
  capability: DomainCapabilityStatus;
  /** Per-concept status (unsupported concepts must be listed). */
  conceptStatus: Record<string, DomainCapabilityStatus>;
  detectConcept(topic: string): string | null;
  validateInput(input: Record<string, unknown>): DomainValidationResult;
  buildModel(input: Record<string, unknown>): DomainModel;
  generateStates(model: DomainModel, opts?: { stepCount?: number }): DomainState[];
  buildVisualization(model: DomainModel, states: DomainState[]): DomainSceneFrame[];
  buildTimeline(model: DomainModel, frames: DomainSceneFrame[], durationSec: number): DomainTimeline;
  validateScientificConsistency(
    model: DomainModel,
    states: DomainState[],
    frames: DomainSceneFrame[]
  ): DomainValidationResult;
}
