/**
 * M8.3 — Universal 2D/3D Experience Engine Types
 *
 * Unifies M7.9 Semantic Context, M8.1 Visualization, M8.2 Executable Simulation,
 * and M4.4 2D/3D Geometry/Rasterization into a single renderer-independent Universal Scene Graph.
 */
import type { M81SemanticContext, M81ValidationIssue } from "../m81/types.js";

export const M83_SCHEMA_VERSION = "m8.3.v1" as const;

export type M83RenderMode = "2d" | "3d" | "hybrid_2d_3d";

export interface M83Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface M83Transform3D {
  position: M83Vec3;
  rotationRad: M83Vec3;
  scale: M83Vec3;
}

export interface M83Material {
  fill: string;
  stroke?: string;
  ambient: number;
  diffuse: number;
  specular: number;
  shininess: number;
  opacity: number;
  doubleSided?: boolean;
  wireframe?: boolean;
}

export interface M83Light {
  id: string;
  kind: "ambient" | "directional" | "point";
  color: string;
  intensity: number;
  direction?: M83Vec3;
  position?: M83Vec3;
}

export interface M83CameraPreset {
  id: string;
  label: string;
  description: string;
  orbitAzimuthDeg: number;
  orbitElevationDeg: number;
  orbitDistance: number;
  target: M83Vec3;
  projection: "perspective" | "orthographic";
}

export interface M83Camera {
  projection: "perspective" | "orthographic";
  position: M83Vec3;
  target: M83Vec3;
  up: M83Vec3;
  fovDeg: number;
  orthoScale: number;
  near: number;
  far: number;
  orbitAzimuthDeg: number;
  orbitElevationDeg: number;
  orbitDistance: number;
  sectionClipY: number | null;
  presets: M83CameraPreset[];
}

export type M83GeometryKind =
  | "sphere"
  | "cube"
  | "cylinder"
  | "plane"
  | "tube"
  | "vector_arrow"
  | "ring"
  | "planet_ringed"
  | "gear"
  | "card_2d";

export interface M83SpatialObjectTemplate {
  objectType: string;
  displayName: string;
  domain: "cryptography" | "neural_networks" | "biology" | "physics" | "astronomy" | "engineering" | "algorithms";
  associatedConcepts: string[];
  geometryKind: M83GeometryKind;
  defaultProperties: Record<string, string | number | boolean>;
  relationships: string[];
  allowedTransformations: Array<"translate" | "rotate" | "scale" | "orbit" | "explode" | "highlight">;
  educationalExplanation: string;
  accuracyConstraints: string[];
}

export interface M83SpatialObject {
  id: string;
  parentId?: string;
  groupId?: string;
  objectType: string;
  domain: M83SpatialObjectTemplate["domain"];
  conceptId: string;
  label: string;
  subtitle?: string;
  annotation?: string;
  geometryKind: M83GeometryKind;
  geometryParams: Record<string, number | string | boolean>;
  material: M83Material;
  transform: M83Transform3D;
  visible: boolean;
  castShadow: boolean;
  interactive: boolean;
  highlighted?: boolean;
  properties: Record<string, string | number | boolean>;
  educationalExplanation: string;
  accuracyConstraints: string[];
}

export interface M83SpatialConnection {
  id: string;
  fromObjectId: string;
  toObjectId: string;
  conceptId: string;
  label: string;
  mechanism: string;
  color: string;
  radius: number;
  animatedFlow?: boolean;
  active?: boolean;
}

export interface M83SpatialAnimationTrack {
  id: string;
  targetObjectId: string;
  kind: "translate" | "rotate" | "scale" | "orbit" | "data_flow" | "explode" | "assemble" | "state_transition";
  durationMs: number;
  params: Record<string, number | string | boolean>;
  description: string;
}

export interface M83ModeDecision {
  recommendedMode: M83RenderMode;
  defaultActiveRenderer: "2d" | "3d";
  fallbackMode: "2d";
  criteriaScores: {
    conceptComplexity: number;
    spatialCharacteristics: number;
    educationalObjective: number;
    depthRequirement: number;
    physicalMovement: number;
    structuralInspection: number;
    interactiveManipulation: number;
    renderingCost: number;
    semanticAccuracy: number;
  };
  rationale: string[];
  explicitScaleDisclaimer?: string;
  dataAvailabilityNotice?: string;
}

export interface M83ValidationReport {
  schemaVersion: typeof M83_SCHEMA_VERSION;
  passed: boolean;
  status: "VALID" | "VALID_WITH_WARNINGS" | "REJECTED";
  reusedM79AndM81Gates: boolean;
  checkedDimensions: string[];
  issues: M81ValidationIssue[];
  summary: string;
}

export interface M83PlaybackState {
  playing: boolean;
  currentTimeMs: number;
  durationMs: number;
  speed: number;
  explodedFactor: number; // 0 = assembled, 1 = fully exploded view
  reducedMotion: boolean;
}

export interface M83UniversalScene {
  schemaVersion: typeof M83_SCHEMA_VERSION;
  experienceId: string;
  sceneId: string;
  topic: string;
  conceptId: string;
  primaryDomain: string;
  modeDecision: M83ModeDecision;
  activeRenderer: "2d" | "3d";
  fallbackActive: boolean;
  fallbackReason?: string;
  semanticContext: M81SemanticContext;
  simulationSessionId?: string;
  simulationOutputs?: Record<string, string | number | boolean>;
  width: number;
  height: number;
  backgroundTop: string;
  backgroundBottom: string;
  camera: M83Camera;
  lights: M83Light[];
  objects: M83SpatialObject[];
  connections: M83SpatialConnection[];
  animations: M83SpatialAnimationTrack[];
  playback: M83PlaybackState;
  annotations: Array<{ id: string; text: string; conceptId: string; targetObjectId?: string }>;
  scaleDisclaimer?: string;
  videoCompatible: boolean;
  validation: M83ValidationReport;
  performance: {
    buildMs: number;
    objectCount: number;
    connectionCount: number;
    geometryCacheHits: number;
    disposedResources: number;
  };
  reusedModules: string[];
}

export interface M83ControlCommand {
  action:
    | "orbit"
    | "pan"
    | "zoom"
    | "focus_object"
    | "reset_camera"
    | "apply_preset"
    | "set_projection"
    | "set_section_clip"
    | "set_renderer"
    | "trigger_2d_fallback"
    | "play"
    | "pause"
    | "resume"
    | "step"
    | "reset"
    | "replay"
    | "set_speed"
    | "set_exploded"
    | "set_reduced_motion"
    | "sync_simulation_step"
    | "update_simulation_param";
  deltaAzimuthDeg?: number;
  deltaElevationDeg?: number;
  deltaX?: number;
  deltaY?: number;
  zoomFactor?: number;
  objectId?: string;
  presetId?: string;
  projection?: "perspective" | "orthographic";
  sectionClipY?: number | null;
  renderer?: "2d" | "3d";
  fallbackReason?: string;
  stepMs?: number;
  speed?: number;
  explodedFactor?: number;
  reducedMotion?: boolean;
  simSteps?: number;
  simParameters?: Record<string, number | string | boolean>;
}
