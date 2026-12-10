/**
 * M8.3 — Universal 2D/3D Scene Builders (4 Flagship Real Demonstrations + Universal Fallback)
 *
 * A. Bitcoin Mining (2D computational flow + optional 3D block-chain & mining attempts, synced to M8.2 real SHA-256)
 * B. Neural Network (3D layered neurons + weighted synapses + 2D view, synced to M8.2 real forward propagation)
 * C. DNA Double Helix (3D right-handed antiparallel helix with sugar-phosphate rails & A-T / G-C base pairs)
 * D. Solar System (3D Sun + 6 planets orbiting with Kepler-ordered speeds & explicit non-to-scale disclaimer)
 */
import type { M81SemanticContext } from "../m81/types.js";
import type { BitcoinSimState, NeuralSimState } from "../m82/engines.js";
import type {
  M83Camera,
  M83CameraPreset,
  M83Light,
  M83ModeDecision,
  M83SpatialAnimationTrack,
  M83SpatialConnection,
  M83SpatialObject,
  M83Vec3,
} from "./types.js";

export function computeOrbitCameraPosition(
  target: M83Vec3,
  azimuthDeg: number,
  elevationDeg: number,
  distance: number
): M83Vec3 {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (Math.max(-80, Math.min(80, elevationDeg)) * Math.PI) / 180;
  const r = Math.max(2, Math.min(60, distance));
  return {
    x: Number((target.x + r * Math.cos(el) * Math.sin(az)).toFixed(4)),
    y: Number((target.y + r * Math.sin(el)).toFixed(4)),
    z: Number((target.z + r * Math.cos(el) * Math.cos(az)).toFixed(4)),
  };
}

function defaultLights(): M83Light[] {
  return [
    { id: "light-ambient", kind: "ambient", color: "#cbd5e1", intensity: 0.4 },
    {
      id: "light-key",
      kind: "directional",
      color: "#ffffff",
      intensity: 0.9,
      direction: { x: -0.45, y: -1.0, z: -0.35 },
    },
  ];
}

function makeCamera(
  azimuthDeg: number,
  elevationDeg: number,
  distance: number,
  target: M83Vec3,
  presets: M83CameraPreset[],
  projection: "perspective" | "orthographic" = "perspective"
): M83Camera {
  return {
    projection,
    position: computeOrbitCameraPosition(target, azimuthDeg, elevationDeg, distance),
    target,
    up: { x: 0, y: 1, z: 0 },
    fovDeg: 45,
    orthoScale: 6.5,
    near: 0.2,
    far: 120,
    orbitAzimuthDeg: azimuthDeg,
    orbitElevationDeg: elevationDeg,
    orbitDistance: distance,
    sectionClipY: null,
    presets,
  };
}

export interface BuiltSpatialPayload {
  backgroundTop: string;
  backgroundBottom: string;
  camera: M83Camera;
  lights: M83Light[];
  objects: M83SpatialObject[];
  connections: M83SpatialConnection[];
  animations: M83SpatialAnimationTrack[];
  annotations: Array<{ id: string; text: string; conceptId: string; targetObjectId?: string }>;
  scaleDisclaimer?: string;
}

// ── A. BITCOIN MINING (2D FLOW + OPTIONAL 3D SPATIAL CHAIN, SYNCED WITH M8.2 REAL SHA-256) ───

export function buildBitcoinSpatialScene(btc: BitcoinSimState): BuiltSpatialPayload {
  const presets: M83CameraPreset[] = [
    { id: "front", label: "Flow Front", description: "Clear frontal inspection of Block Header -> SHA-256 -> Target.", orbitAzimuthDeg: 0, orbitElevationDeg: 14, orbitDistance: 12.5, target: { x: 0, y: 0, z: 0 }, projection: "perspective" },
    { id: "chain_iso", label: "3D Chain Isometric", description: "Angled 3D view highlighting Prev Block -> Current Block linkage.", orbitAzimuthDeg: 35, orbitElevationDeg: 24, orbitDistance: 13.5, target: { x: 0, y: 0, z: 0 }, projection: "perspective" },
    { id: "ortho", label: "Orthographic Schematic", description: "Zero-perspective diagram view.", orbitAzimuthDeg: 0, orbitElevationDeg: 8, orbitDistance: 12, target: { x: 0, y: 0, z: 0 }, projection: "orthographic" },
  ];

  const objects: M83SpatialObject[] = [
    {
      id: "btc-prev-block",
      objectType: "crypto_data_block",
      domain: "cryptography",
      conceptId: "Blockchain",
      label: `Block #${btc.blockNumber - 1}`,
      subtitle: `Prev: ${btc.prevHash.slice(0, 10)}…`,
      geometryKind: "cube",
      geometryParams: { size: 1.7 },
      material: { fill: "#334155", stroke: "#94a3b8", ambient: 0.38, diffuse: 0.78, specular: 0.25, shininess: 18, opacity: 1 },
      transform: { position: { x: -4.2, y: 0, z: 0 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: true,
      interactive: true,
      properties: { blockNumber: btc.blockNumber - 1, prevHash: btc.prevHash.slice(0, 16) },
      educationalExplanation: "Confirmed previous block whose SHA-256 hash is embedded inside the new Block Header.",
      accuracyConstraints: ["Previous block hash must connect directly to Block Header"],
    },
    {
      id: "btc-header",
      objectType: "crypto_block_header",
      domain: "cryptography",
      conceptId: "Block Header",
      label: `Block #${btc.blockNumber} Header`,
      subtitle: `Merkle: ${btc.merkleRoot.slice(0, 10)}…`,
      geometryKind: "cube",
      geometryParams: { size: 1.9 },
      material: { fill: "#0284c7", stroke: "#38bdf8", ambient: 0.38, diffuse: 0.82, specular: 0.35, shininess: 22, opacity: 1 },
      transform: { position: { x: -1.4, y: 0, z: 0 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: true,
      interactive: true,
      highlighted: true,
      properties: { merkleRoot: btc.merkleRoot.slice(0, 16), blockData: btc.blockData },
      educationalExplanation: "Serializes prevHash, Merkle root of transactions, timestamp, target, and Nonce.",
      accuracyConstraints: ["Changing any bit in Block Header alters the double SHA-256 digest"],
    },
    {
      id: "btc-nonce",
      parentId: "btc-header",
      objectType: "crypto_nonce_counter",
      domain: "cryptography",
      conceptId: "Nonce",
      label: `Nonce = ${btc.nonce}`,
      subtitle: `Attempts: ${btc.attemptsChecked}`,
      geometryKind: "cylinder",
      geometryParams: { radiusTop: 0.55, radiusBottom: 0.55, height: 1.1 },
      material: { fill: "#f59e0b", stroke: "#fde68a", ambient: 0.4, diffuse: 0.85, specular: 0.4, shininess: 28, opacity: 1 },
      transform: { position: { x: 0, y: 1.9, z: 0 }, rotationRad: { x: 0, y: (btc.nonce % 12) * 0.5, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: true,
      interactive: true,
      properties: { nonce: btc.nonce, attemptsChecked: btc.attemptsChecked },
      educationalExplanation: "Adjustable counter iterated until SHA-256(SHA-256(header)) falls below Difficulty Target.",
      accuracyConstraints: ["Synchronized with live M8.2 Nonce state"],
    },
    {
      id: "btc-hash-output",
      objectType: "crypto_hash_output",
      domain: "cryptography",
      conceptId: "SHA-256",
      label: "Double SHA-256",
      subtitle: `${btc.doubleSha256.slice(0, 14)}…`,
      geometryKind: "cube",
      geometryParams: { size: 1.75 },
      material: { fill: "#7c3aed", stroke: "#c4b5fd", ambient: 0.4, diffuse: 0.8, specular: 0.45, shininess: 30, opacity: 1 },
      transform: { position: { x: 1.5, y: 0, z: 0 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: true,
      interactive: true,
      properties: {
        doubleSha256: btc.doubleSha256,
        leadingZeros: btc.leadingZeros,
        avalancheBitsChanged: btc.avalancheBitsChanged,
      },
      educationalExplanation: "Real NIST FIPS 180-4 double SHA-256 output exhibiting ~50% bit avalanche sensitivity.",
      accuracyConstraints: ["Must equal SHA256(SHA256(serializedHeader))"],
    },
    {
      id: "btc-target-gate",
      objectType: "crypto_target_threshold",
      domain: "cryptography",
      conceptId: "Block Validation",
      label: btc.isValidBlock ? "ACCEPTED (< Target)" : `REJECTED (need ${btc.targetPrefix}…)`,
      subtitle: `Leading zeros: ${btc.leadingZeros}/${btc.difficultyZeros}`,
      geometryKind: "cube",
      geometryParams: { size: 1.75 },
      material: {
        fill: btc.isValidBlock ? "#16a34a" : "#dc2626",
        stroke: btc.isValidBlock ? "#86efac" : "#fca5a5",
        ambient: 0.4,
        diffuse: 0.8,
        specular: 0.3,
        shininess: 22,
        opacity: 1,
      },
      transform: { position: { x: 4.3, y: 0, z: 0 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: true,
      interactive: true,
      highlighted: btc.isValidBlock,
      properties: { isValidBlock: btc.isValidBlock, targetPrefix: btc.targetPrefix, difficultyZeros: btc.difficultyZeros },
      educationalExplanation: "Compares double SHA-256 hash numerically against the Difficulty Target prefix.",
      accuracyConstraints: ["Accepts strictly when hash starts with required leading zeros"],
    },
  ];

  const connections: M83SpatialConnection[] = [
    {
      id: "btc-c1",
      fromObjectId: "btc-prev-block",
      toObjectId: "btc-header",
      conceptId: "Blockchain",
      label: "Previous Block Hash",
      mechanism: "Embeds cryptographic hash of Block N-1 into Block N Header to enforce chain immutability.",
      color: "#94a3b8",
      radius: 0.08,
      active: true,
    },
    {
      id: "btc-c2",
      fromObjectId: "btc-nonce",
      toObjectId: "btc-header",
      conceptId: "Nonce",
      label: "Vary Nonce",
      mechanism: "Each Proof-of-Work attempt changes Nonce inside the Block Header.",
      color: "#f59e0b",
      radius: 0.08,
      animatedFlow: true,
      active: true,
    },
    {
      id: "btc-c3",
      fromObjectId: "btc-header",
      toObjectId: "btc-hash-output",
      conceptId: "SHA-256",
      label: "SHA-256(SHA-256)",
      mechanism: "Double SHA-256 deterministically hashes serialized Block Header into a 256-bit digest.",
      color: "#a78bfa",
      radius: 0.1,
      animatedFlow: true,
      active: true,
    },
    {
      id: "btc-c4",
      fromObjectId: "btc-hash-output",
      toObjectId: "btc-target-gate",
      conceptId: "Difficulty Target",
      label: "Compare < Target",
      mechanism: "Validates whether hash digest satisfies the Difficulty Target leading zeros.",
      color: btc.isValidBlock ? "#22c55e" : "#ef4444",
      radius: 0.1,
      active: true,
    },
  ];

  return {
    backgroundTop: "#090f1e",
    backgroundBottom: "#111c33",
    camera: makeCamera(12, 16, 12.5, { x: 0, y: 0.3, z: 0 }, presets),
    lights: defaultLights(),
    objects,
    connections,
    animations: [
      { id: "btc-a1", targetObjectId: "btc-nonce", kind: "rotate", durationMs: 4000, params: { axis: "y", speedRadPerSec: 1.2 }, description: "Nonce counter rotates with mining attempts." },
      { id: "btc-a2", targetObjectId: "btc-hash-output", kind: "state_transition", durationMs: 4000, params: { nonce: btc.nonce, valid: btc.isValidBlock }, description: "Hash output updates deterministically from live M8.2 SHA-256 state." },
    ],
    annotations: [
      { id: "btc-note-1", text: `Live double SHA-256: ${btc.doubleSha256.slice(0, 20)}…`, conceptId: "SHA-256", targetObjectId: "btc-hash-output" },
      { id: "btc-note-2", text: `Avalanche diff: ${btc.avalancheBitsChanged}/256 bits flipped`, conceptId: "Nonce", targetObjectId: "btc-nonce" },
    ],
    scaleDisclaimer:
      "Simplified educational Proof-of-Work difficulty (1–4 leading hex zeros) rather than live Bitcoin mainnet difficulty (~19+ zeros).",
  };
}

// ── B. NEURAL NETWORK (3D SPATIAL LAYERED ARCHITECTURE + 2D VIEW, SYNCED TO M8.2) ────────────

export function buildNeuralSpatialScene(nn: NeuralSimState): BuiltSpatialPayload {
  const presets: M83CameraPreset[] = [
    { id: "spatial_3d", label: "3D Layered View", description: "Angled 3D perspective showing Input -> Hidden -> Output layers.", orbitAzimuthDeg: 28, orbitElevationDeg: 18, orbitDistance: 12, target: { x: 0, y: 0, z: 0 }, projection: "perspective" },
    { id: "flat_2d", label: "Front Layered", description: "Orthographic head-on layer inspection.", orbitAzimuthDeg: 0, orbitElevationDeg: 0, orbitDistance: 11, target: { x: 0, y: 0, z: 0 }, projection: "orthographic" },
    { id: "top_synapse", label: "Top-Down Synapses", description: "Inspect depth spacing across weight matrices.", orbitAzimuthDeg: 0, orbitElevationDeg: 62, orbitDistance: 12, target: { x: 0, y: 0, z: 0 }, projection: "perspective" },
  ];

  const neuronScale = (val: number) => Number((0.75 + Math.min(0.65, Math.abs(val) * 0.45)).toFixed(3));

  const objects: M83SpatialObject[] = [
    {
      id: "nn-x0",
      groupId: "layer-input",
      objectType: "nn_neuron",
      domain: "neural_networks",
      conceptId: "Neurons",
      label: `Input x0 = ${nn.x0.toFixed(2)}`,
      subtitle: "Input Layer",
      geometryKind: "sphere",
      geometryParams: { radius: 0.72 },
      material: { fill: "#0ea5e9", stroke: "#7dd3fc", ambient: 0.4, diffuse: 0.82, specular: 0.45, shininess: 28, opacity: 1 },
      transform: { position: { x: -3.6, y: 1.4, z: 0.5 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: neuronScale(nn.x0), y: neuronScale(nn.x0), z: neuronScale(nn.x0) } },
      visible: true,
      castShadow: true,
      interactive: true,
      properties: { value: nn.x0, layer: "input" },
      educationalExplanation: "Input feature neuron x0 feeding weighted connections w11 and w21.",
      accuracyConstraints: ["Reflects live x0 parameter"],
    },
    {
      id: "nn-x1",
      groupId: "layer-input",
      objectType: "nn_neuron",
      domain: "neural_networks",
      conceptId: "Neurons",
      label: `Input x1 = ${nn.x1.toFixed(2)}`,
      subtitle: "Input Layer",
      geometryKind: "sphere",
      geometryParams: { radius: 0.72 },
      material: { fill: "#0ea5e9", stroke: "#7dd3fc", ambient: 0.4, diffuse: 0.82, specular: 0.45, shininess: 28, opacity: 1 },
      transform: { position: { x: -3.6, y: -1.4, z: -0.5 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: neuronScale(nn.x1), y: neuronScale(nn.x1), z: neuronScale(nn.x1) } },
      visible: true,
      castShadow: true,
      interactive: true,
      properties: { value: nn.x1, layer: "input" },
      educationalExplanation: "Input feature neuron x1 feeding weighted connections w12 and w22.",
      accuracyConstraints: ["Reflects live x1 parameter"],
    },
    {
      id: "nn-h1",
      groupId: "layer-hidden",
      objectType: "nn_neuron",
      domain: "neural_networks",
      conceptId: "Activation functions",
      label: `Hidden h1 · a=${nn.a1[0].toFixed(3)}`,
      subtitle: `z=${nn.z1[0].toFixed(3)} · b1=${nn.b1.toFixed(2)}`,
      geometryKind: "sphere",
      geometryParams: { radius: 0.82 },
      material: { fill: "#8b5cf6", stroke: "#ddd6fe", ambient: 0.4, diffuse: 0.85, specular: 0.5, shininess: 32, opacity: 1 },
      transform: { position: { x: 0, y: 1.5, z: -0.4 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: neuronScale(nn.a1[0]), y: neuronScale(nn.a1[0]), z: neuronScale(nn.a1[0]) } },
      visible: true,
      castShadow: true,
      interactive: true,
      highlighted: true,
      properties: { z: nn.z1[0], a: nn.a1[0], bias: nn.b1, activation: nn.activation },
      educationalExplanation: `Computes z1 = w11·x0 + w12·x1 + b1 = ${nn.z1[0].toFixed(4)} then ${nn.activation}(z1) = ${nn.a1[0].toFixed(4)}.`,
      accuracyConstraints: ["Exact deterministic pre-activation & post-activation"],
    },
    {
      id: "nn-h2",
      groupId: "layer-hidden",
      objectType: "nn_neuron",
      domain: "neural_networks",
      conceptId: "Activation functions",
      label: `Hidden h2 · a=${nn.a1[1].toFixed(3)}`,
      subtitle: `z=${nn.z1[1].toFixed(3)} · b2=${nn.b2.toFixed(2)}`,
      geometryKind: "sphere",
      geometryParams: { radius: 0.82 },
      material: { fill: "#8b5cf6", stroke: "#ddd6fe", ambient: 0.4, diffuse: 0.85, specular: 0.5, shininess: 32, opacity: 1 },
      transform: { position: { x: 0, y: -1.5, z: 0.4 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: neuronScale(nn.a1[1]), y: neuronScale(nn.a1[1]), z: neuronScale(nn.a1[1]) } },
      visible: true,
      castShadow: true,
      interactive: true,
      properties: { z: nn.z1[1], a: nn.a1[1], bias: nn.b2, activation: nn.activation },
      educationalExplanation: `Computes z2 = w21·x0 + w22·x1 + b2 = ${nn.z1[1].toFixed(4)} then ${nn.activation}(z2) = ${nn.a1[1].toFixed(4)}.`,
      accuracyConstraints: ["Exact deterministic pre-activation & post-activation"],
    },
    {
      id: "nn-out",
      groupId: "layer-output",
      objectType: "nn_activation_node",
      domain: "neural_networks",
      conceptId: "Forward propagation",
      label: `Output yHat = ${nn.yHat.toFixed(4)}`,
      subtitle: `Loss=${nn.mseLoss.toFixed(4)} · Epoch ${nn.epoch}`,
      geometryKind: "sphere",
      geometryParams: { radius: 0.92 },
      material: { fill: "#10b981", stroke: "#a7f3d0", ambient: 0.42, diffuse: 0.85, specular: 0.5, shininess: 35, opacity: 1 },
      transform: { position: { x: 3.6, y: 0, z: 0 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: neuronScale(nn.yHat), y: neuronScale(nn.yHat), z: neuronScale(nn.yHat) } },
      visible: true,
      castShadow: true,
      interactive: true,
      highlighted: true,
      properties: { zOut: nn.zOut, yHat: nn.yHat, mseLoss: nn.mseLoss, epoch: nn.epoch },
      educationalExplanation: `Applies sigmoid(zOut=${nn.zOut.toFixed(4)}) = ${nn.yHat.toFixed(4)} and evaluates MSE loss against target ${nn.targetY}.`,
      accuracyConstraints: ["yHat must lie in (0,1) and match sigmoid(Wo·a + bo)"],
    },
  ];

  const weightColor = (w: number) => (w >= 0 ? "#38bdf8" : "#f43f5e");
  const weightRadius = (w: number) => Number(Math.max(0.04, Math.min(0.16, 0.04 + Math.abs(w) * 0.07)).toFixed(3));

  const connections: M83SpatialConnection[] = [
    { id: "nn-w11", fromObjectId: "nn-x0", toObjectId: "nn-h1", conceptId: "Weights", label: `w11=${nn.w11.toFixed(2)}`, mechanism: "Multiplies input x0 by synaptic weight w11.", color: weightColor(nn.w11), radius: weightRadius(nn.w11), animatedFlow: true, active: true },
    { id: "nn-w12", fromObjectId: "nn-x1", toObjectId: "nn-h1", conceptId: "Weights", label: `w12=${nn.w12.toFixed(2)}`, mechanism: "Multiplies input x1 by synaptic weight w12.", color: weightColor(nn.w12), radius: weightRadius(nn.w12), active: true },
    { id: "nn-w21", fromObjectId: "nn-x0", toObjectId: "nn-h2", conceptId: "Weights", label: `w21=${nn.w21.toFixed(2)}`, mechanism: "Multiplies input x0 by synaptic weight w21.", color: weightColor(nn.w21), radius: weightRadius(nn.w21), active: true },
    { id: "nn-w22", fromObjectId: "nn-x1", toObjectId: "nn-h2", conceptId: "Weights", label: `w22=${nn.w22.toFixed(2)}`, mechanism: "Multiplies input x1 by synaptic weight w22.", color: weightColor(nn.w22), radius: weightRadius(nn.w22), active: true },
    { id: "nn-wo1", fromObjectId: "nn-h1", toObjectId: "nn-out", conceptId: "Weights", label: `wo1=${nn.wo1.toFixed(2)}`, mechanism: "Propagates hidden activation a1[0] weighted by wo1 to output neuron.", color: weightColor(nn.wo1), radius: weightRadius(nn.wo1), animatedFlow: true, active: true },
    { id: "nn-wo2", fromObjectId: "nn-h2", toObjectId: "nn-out", conceptId: "Weights", label: `wo2=${nn.wo2.toFixed(2)}`, mechanism: "Propagates hidden activation a1[1] weighted by wo2 to output neuron.", color: weightColor(nn.wo2), radius: weightRadius(nn.wo2), active: true },
  ];

  return {
    backgroundTop: "#0b1024",
    backgroundBottom: "#171c36",
    camera: makeCamera(28, 18, 12, { x: 0, y: 0, z: 0 }, presets),
    lights: defaultLights(),
    objects,
    connections,
    animations: [
      { id: "nn-a1", targetObjectId: "nn-h1", kind: "data_flow", durationMs: 3000, params: { activation: nn.activation, yHat: nn.yHat }, description: "Forward signal flows from Input -> Hidden -> Output synchronized with live weights." },
    ],
    annotations: [
      { id: "nn-note-1", text: `Activation: ${nn.activation.toUpperCase()} · yHat = ${nn.yHat.toFixed(4)}`, conceptId: "Forward propagation", targetObjectId: "nn-out" },
      { id: "nn-note-2", text: `Blue synapse = positive weight · Rose synapse = negative weight`, conceptId: "Weights" },
    ],
  };
}

// ── C. DNA DOUBLE HELIX (3D MOLECULAR STRUCTURE) ─────────────────────────────────────────────

export function buildDnaSpatialScene(): BuiltSpatialPayload {
  const presets: M83CameraPreset[] = [
    { id: "helix_side", label: "3D Double Helix", description: "Classic side perspective displaying major/minor grooves and complementary rungs.", orbitAzimuthDeg: 25, orbitElevationDeg: 14, orbitDistance: 12.5, target: { x: 0, y: 0, z: 0 }, projection: "perspective" },
    { id: "axial_top", label: "Axial Top View", description: "Look straight down the helical axis to verify uniform circular diameter.", orbitAzimuthDeg: 0, orbitElevationDeg: 78, orbitDistance: 12, target: { x: 0, y: 0, z: 0 }, projection: "orthographic" },
    { id: "base_closeup", label: "Base-Pair Inspection", description: "Close-up of complementary A–T and G–C hydrogen-bond bridges.", orbitAzimuthDeg: 60, orbitElevationDeg: 8, orbitDistance: 7.5, target: { x: 0, y: 0, z: 0 }, projection: "perspective" },
  ];

  const pairs: Array<["A" | "T" | "G" | "C", "A" | "T" | "G" | "C", number]> = [
    ["A", "T", 2],
    ["G", "C", 3],
    ["C", "G", 3],
    ["T", "A", 2],
    ["A", "T", 2],
    ["G", "C", 3],
    ["T", "A", 2],
    ["C", "G", 3],
    ["A", "T", 2],
    ["G", "C", 3],
  ];

  const baseColors: Record<string, string> = {
    A: "#f59e0b", // Adenine (amber)
    T: "#ec4899", // Thymine (pink)
    G: "#10b981", // Guanine (emerald)
    C: "#38bdf8", // Cytosine (sky)
  };

  const objects: M83SpatialObject[] = [];
  const connections: M83SpatialConnection[] = [];
  const helixRadius = 1.65;
  const verticalStep = 0.72;
  const twistPerStep = (34.3 * Math.PI) / 180; // Real B-DNA ~34.3 deg/bp (10.5 bp/turn)

  pairs.forEach(([bLeft, bRight, hBonds], i) => {
    const y = Number(((i - (pairs.length - 1) / 2) * verticalStep).toFixed(3));
    const angle = i * twistPerStep;
    const xA = Number((Math.cos(angle) * helixRadius).toFixed(3));
    const zA = Number((Math.sin(angle) * helixRadius).toFixed(3));
    const xB = Number((Math.cos(angle + Math.PI) * helixRadius).toFixed(3));
    const zB = Number((Math.sin(angle + Math.PI) * helixRadius).toFixed(3));

    const idA = `dna-strandA-${i}`;
    const idB = `dna-strandB-${i}`;

    objects.push({
      id: idA,
      groupId: "dna-backbone-5to3",
      objectType: "bio_dna_strand",
      domain: "biology",
      conceptId: "Sugar-Phosphate Backbone",
      label: `5'→3' Backbone #${i + 1} (${bLeft})`,
      subtitle: `${bLeft}–${bRight} (${hBonds} H-bonds)`,
      geometryKind: "sphere",
      geometryParams: { radius: 0.34 },
      material: { fill: baseColors[bLeft]!, stroke: "#f8fafc", ambient: 0.42, diffuse: 0.85, specular: 0.45, shininess: 30, opacity: 1 },
      transform: { position: { x: xA, y, z: zA }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: false,
      interactive: true,
      properties: { strand: "5'->3'", base: bLeft, complementaryBase: bRight, hydrogenBonds: hBonds, stepDeg: 34.3 },
      educationalExplanation: `Nucleotide #${i + 1} on the 5'→3' sugar-phosphate backbone carrying nitrogenous base ${bLeft}, paired with ${bRight} via ${hBonds} hydrogen bonds.`,
      accuracyConstraints: ["Right-handed B-DNA geometry (~34.3° per base pair)", "Complementary A-T / G-C pairing"],
    });

    objects.push({
      id: idB,
      groupId: "dna-backbone-3to5",
      objectType: "bio_dna_strand",
      domain: "biology",
      conceptId: "Antiparallel Strands (5'->3')",
      label: `3'←5' Backbone #${i + 1} (${bRight})`,
      subtitle: `${bRight}–${bLeft} (${hBonds} H-bonds)`,
      geometryKind: "sphere",
      geometryParams: { radius: 0.34 },
      material: { fill: baseColors[bRight]!, stroke: "#f8fafc", ambient: 0.42, diffuse: 0.85, specular: 0.45, shininess: 30, opacity: 1 },
      transform: { position: { x: xB, y, z: zB }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: false,
      interactive: true,
      properties: { strand: "3'<-5'", base: bRight, complementaryBase: bLeft, hydrogenBonds: hBonds },
      educationalExplanation: `Antiparallel complementary nucleotide carrying ${bRight}, maintaining uniform ~2.0 nm B-DNA helix diameter.`,
      accuracyConstraints: ["Antiparallel orientation opposite to strand A"],
    });

    // Hydrogen-bond base-pair rung connecting Strand A <-> Strand B
    connections.push({
      id: `dna-bp-${i}`,
      fromObjectId: idA,
      toObjectId: idB,
      conceptId: "Hydrogen Bonds",
      label: `${bLeft}≡${bRight}`.replace("≡", hBonds === 3 ? "≡" : "="),
      mechanism: `${bLeft} pairs specifically with ${bRight} via ${hBonds} hydrogen bonds.`,
      color: hBonds === 3 ? "#34d399" : "#fbbf24",
      radius: 0.09,
      active: true,
    });

    // Sugar-phosphate covalent backbone segments along both strands
    if (i > 0) {
      connections.push({
        id: `dna-railA-${i}`,
        fromObjectId: `dna-strandA-${i - 1}`,
        toObjectId: idA,
        conceptId: "Sugar-Phosphate Backbone",
        label: "Phosphodiester 5'→3'",
        mechanism: "Covalent phosphodiester bond linking consecutive deoxyribose sugars on strand A.",
        color: "#60a5fa",
        radius: 0.11,
        active: true,
      });
      connections.push({
        id: `dna-railB-${i}`,
        fromObjectId: `dna-strandB-${i - 1}`,
        toObjectId: idB,
        conceptId: "Sugar-Phosphate Backbone",
        label: "Phosphodiester 3'←5'",
        mechanism: "Antiparallel covalent phosphodiester backbone on strand B.",
        color: "#c084fc",
        radius: 0.11,
        active: true,
      });
    }
  });

  return {
    backgroundTop: "#081421",
    backgroundBottom: "#0e2238",
    camera: makeCamera(25, 14, 12.5, { x: 0, y: 0, z: 0 }, presets),
    lights: defaultLights(),
    objects,
    connections,
    animations: [
      { id: "dna-spin", targetObjectId: "dna-backbone-5to3", kind: "rotate", durationMs: 8000, params: { axis: "y", speedRadPerSec: 0.65 }, description: "Continuous gentle axial rotation so learners inspect the full 360-degree right-handed helical turn." },
    ],
    annotations: [
      { id: "dna-note-1", text: "B-DNA: Right-handed helix · ~34.3° twist per base pair (~10.5 bp/turn)", conceptId: "Double Helix" },
      { id: "dna-note-2", text: "A=T (2 H-bonds, amber/pink) · G≡C (3 H-bonds, emerald/sky)", conceptId: "Base Pairs (A-T, G-C)" },
    ],
  };
}

// ── D. SOLAR SYSTEM (3D ORBITAL MECHANICS WITH EXPLICIT SCALE DISCLAIMER) ────────────────────

export function buildSolarSystemSpatialScene(currentTimeMs = 0): BuiltSpatialPayload {
  const presets: M83CameraPreset[] = [
    { id: "ecliptic", label: "3D Ecliptic View", description: "Angled 3D perspective across planetary orbits.", orbitAzimuthDeg: 28, orbitElevationDeg: 32, orbitDistance: 18, target: { x: 0, y: 0, z: 0 }, projection: "perspective" },
    { id: "top_down", label: "Top-Down Orbital", description: "Orthographic zenith view comparing orbital radii and angular speeds.", orbitAzimuthDeg: 0, orbitElevationDeg: 80, orbitDistance: 20, target: { x: 0, y: 0, z: 0 }, projection: "orthographic" },
    { id: "inner_planets", label: "Inner Rocky Planets", description: "Focused inspection of Sun, Mercury, Venus, Earth, and Mars.", orbitAzimuthDeg: 40, orbitElevationDeg: 24, orbitDistance: 10.5, target: { x: 0, y: 0, z: 0 }, projection: "perspective" },
  ];

  // Visual radii & orbital distances compressed logarithmically (explicitly disclosed!)
  // Angular speed ordering strictly obeys Kepler's Third Law (inner faster than outer).
  const planets: Array<{
    id: string;
    name: string;
    orbitR: number;
    radius: number;
    angularSpeedRadPerSec: number;
    realPeriodDays: number;
    realAu: number;
    color: string;
    hasRing?: boolean;
  }> = [
    { id: "planet-mercury", name: "Mercury", orbitR: 2.2, radius: 0.28, angularSpeedRadPerSec: 1.95, realPeriodDays: 88, realAu: 0.39, color: "#94a3b8" },
    { id: "planet-venus", name: "Venus", orbitR: 3.1, radius: 0.38, angularSpeedRadPerSec: 1.32, realPeriodDays: 225, realAu: 0.72, color: "#f59e0b" },
    { id: "planet-earth", name: "Earth", orbitR: 4.1, radius: 0.42, angularSpeedRadPerSec: 1.0, realPeriodDays: 365.25, realAu: 1.0, color: "#38bdf8" },
    { id: "planet-mars", name: "Mars", orbitR: 5.1, radius: 0.34, angularSpeedRadPerSec: 0.72, realPeriodDays: 687, realAu: 1.52, color: "#ef4444" },
    { id: "planet-jupiter", name: "Jupiter", orbitR: 6.6, radius: 0.78, angularSpeedRadPerSec: 0.38, realPeriodDays: 4333, realAu: 5.2, color: "#d97706" },
    { id: "planet-saturn", name: "Saturn", orbitR: 8.2, radius: 0.66, angularSpeedRadPerSec: 0.24, realPeriodDays: 10759, realAu: 9.58, color: "#eab308", hasRing: true },
  ];

  const tSec = currentTimeMs / 1000;
  const objects: M83SpatialObject[] = [
    {
      id: "solar-sun",
      objectType: "astro_star",
      domain: "astronomy",
      conceptId: "Sun",
      label: "Sun (Central Star)",
      subtitle: "99.86% Solar System Mass",
      geometryKind: "sphere",
      geometryParams: { radius: 1.15 },
      material: { fill: "#fbbf24", stroke: "#fef08a", ambient: 0.85, diffuse: 0.9, specular: 0.2, shininess: 10, opacity: 1 },
      transform: { position: { x: 0, y: 0, z: 0 }, rotationRad: { x: 0, y: tSec * 0.2, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: false,
      interactive: true,
      highlighted: true,
      properties: { spectralType: "G2V", scaleNote: "Compressed visually (true diameter ~109x Earth)" },
      educationalExplanation: "Central star whose gravitational pull binds all planets in coplanar elliptical orbits.",
      accuracyConstraints: ["Explicitly labeled non-to-scale visual size"],
    },
  ];

  const connections: M83SpatialConnection[] = [];
  const animations: M83SpatialAnimationTrack[] = [];

  for (const p of planets) {
    const theta = tSec * p.angularSpeedRadPerSec + p.orbitR * 0.7;
    const x = Number((Math.cos(theta) * p.orbitR).toFixed(3));
    const z = Number((Math.sin(theta) * p.orbitR).toFixed(3));

    objects.push({
      id: p.id,
      parentId: "solar-sun",
      objectType: "astro_planet",
      domain: "astronomy",
      conceptId: "Planetary Orbits",
      label: p.name,
      subtitle: `${p.realAu} AU · T=${p.realPeriodDays}d`,
      geometryKind: p.hasRing ? "planet_ringed" : "sphere",
      geometryParams: { radius: p.radius, orbitRadius: p.orbitR, hasRing: Boolean(p.hasRing) },
      material: { fill: p.color, stroke: "#e2e8f0", ambient: 0.4, diffuse: 0.85, specular: 0.35, shininess: 22, opacity: 1 },
      transform: { position: { x, y: 0, z }, rotationRad: { x: 0, y: theta, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      visible: true,
      castShadow: false,
      interactive: true,
      properties: {
        realAu: p.realAu,
        realPeriodDays: p.realPeriodDays,
        visualOrbitRadius: p.orbitR,
        angularSpeedRadPerSec: p.angularSpeedRadPerSec,
      },
      educationalExplanation: `${p.name} orbits at ${p.realAu} AU with real period ${p.realPeriodDays} Earth days (Kepler's Third Law: T² ∝ a³).`,
      accuracyConstraints: ["Orbital period ordering follows Kepler's Third Law", "Visual size & distance NOT to linear scale"],
    });

    connections.push({
      id: `gravity-${p.id}`,
      fromObjectId: "solar-sun",
      toObjectId: p.id,
      conceptId: "Gravity",
      label: `Gravity (${p.realAu} AU)`,
      mechanism: `Solar gravitational attraction keeps ${p.name} in orbit around the Sun.`,
      color: "#475569",
      radius: 0.03,
      active: false,
    });

    animations.push({
      id: `orbit-${p.id}`,
      targetObjectId: p.id,
      kind: "orbit",
      durationMs: 12000,
      params: { orbitRadius: p.orbitR, angularSpeedRadPerSec: p.angularSpeedRadPerSec },
      description: `${p.name} revolves counter-clockwise around the Sun at Kepler-ordered speed.`,
    });
  }

  return {
    backgroundTop: "#030712",
    backgroundBottom: "#0f172a",
    camera: makeCamera(28, 32, 18, { x: 0, y: 0, z: 0 }, presets),
    lights: [
      { id: "solar-amb", kind: "ambient", color: "#94a3b8", intensity: 0.45 },
      { id: "solar-dir", kind: "directional", color: "#fef08a", intensity: 0.95, direction: { x: -0.3, y: -0.9, z: -0.4 } },
    ],
    objects,
    connections,
    animations,
    annotations: [
      { id: "solar-note-1", text: "NOT TO SCALE: Planetary sizes and distances are compressed logarithmically for visibility.", conceptId: "Planetary Orbits" },
      { id: "solar-note-2", text: "Kepler's Third Law: Inner planets (Mercury 88d) orbit much faster than outer giants (Saturn 29.5y).", conceptId: "Kepler Orbital Period" },
    ],
    scaleDisclaimer:
      "NOT TO LINEAR SCALE: Planet diameters and orbital distances are compressed logarithmically so inner and outer planets remain simultaneously inspectable. Orbital speed hierarchy obeys Kepler's Third Law.",
  };
}

// ── GENERIC SEMANTIC FALLBACK SCENE ──────────────────────────────────────────────────────────

export function buildGenericSpatialScene(
  semantic: M81SemanticContext,
  modeDecision: M83ModeDecision
): BuiltSpatialPayload {
  const presets: M83CameraPreset[] = [
    { id: "default", label: "Standard View", description: "Clear concept overview.", orbitAzimuthDeg: 0, orbitElevationDeg: 14, orbitDistance: 11, target: { x: 0, y: 0, z: 0 }, projection: "orthographic" },
  ];
  const concepts = semantic.knowledgeConcepts.slice(0, 4);
  const objects: M83SpatialObject[] = concepts.map((c, idx) => ({
    id: `concept-${idx}`,
    objectType: "algo_grid_cell",
    domain: "algorithms",
    conceptId: c,
    label: c,
    subtitle: semantic.primaryDomain,
    geometryKind: "cube",
    geometryParams: { size: 1.5 },
    material: { fill: idx === 0 ? "#0284c7" : "#6366f1", stroke: "#cbd5e1", ambient: 0.4, diffuse: 0.8, specular: 0.3, shininess: 20, opacity: 1 },
    transform: { position: { x: (idx - (concepts.length - 1) / 2) * 3.0, y: 0, z: 0 }, rotationRad: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    visible: true,
    castShadow: true,
    interactive: true,
    properties: { concept: c },
    educationalExplanation: semantic.educationalObjective,
    accuracyConstraints: semantic.accuracyConstraints,
  }));

  const connections: M83SpatialConnection[] = [];
  for (let i = 1; i < objects.length; i++) {
    connections.push({
      id: `conn-${i}`,
      fromObjectId: objects[i - 1]!.id,
      toObjectId: objects[i]!.id,
      conceptId: objects[i]!.conceptId,
      label: "Leads to",
      mechanism: semantic.scientificMechanisms[0] ?? "Conceptual progression",
      color: "#38bdf8",
      radius: 0.08,
      active: true,
    });
  }

  return {
    backgroundTop: "#0f172a",
    backgroundBottom: "#1e293b",
    camera: makeCamera(0, 14, 11, { x: 0, y: 0, z: 0 }, presets, "orthographic"),
    lights: defaultLights(),
    objects,
    connections,
    animations: [],
    annotations: [
      { id: "gen-note-1", text: modeDecision.rationale[0] ?? semantic.educationalObjective, conceptId: semantic.normalizedConceptId },
    ],
    scaleDisclaimer: modeDecision.explicitScaleDisclaimer ?? modeDecision.dataAvailabilityNotice,
  };
}
