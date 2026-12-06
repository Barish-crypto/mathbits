/**
 * Module A — Virtual world / scene graph (layers + primitive meshes).
 */
import type { MeshPrim, RenderMode, VirtualWorld, WorldLayer } from "./types.js";

const DEFAULT_LAYERS: WorldLayer[] = [
  { id: "bg", role: "bg", z: 8, color: [28, 42, 72], label: "backdrop" },
  { id: "mid", role: "mid", z: 4, color: [48, 78, 110], label: "midground" },
  { id: "fg", role: "fg", z: 2, color: [90, 140, 160], label: "foreground" },
  { id: "subject", role: "subject", z: 1.2, color: [220, 180, 90], label: "subject" },
];

const DEFAULT_MESHES: MeshPrim[] = [
  {
    id: "floor",
    kind: "plane",
    center: { x: 0, y: 0, z: 0 },
    size: { x: 8, y: 0.05, z: 8 },
    color: [40, 44, 52],
  },
  {
    id: "backdrop",
    kind: "plane",
    center: { x: 0, y: 1.5, z: -2 },
    size: { x: 6, y: 3, z: 0.05 },
    color: [32, 56, 96],
  },
  {
    id: "subject-box",
    kind: "box",
    center: { x: 0, y: 0.7, z: 0 },
    size: { x: 0.8, y: 1.2, z: 0.6 },
    color: [230, 170, 70],
  },
  {
    id: "accent",
    kind: "box",
    center: { x: 1.2, y: 0.35, z: 0.4 },
    size: { x: 0.4, y: 0.7, z: 0.4 },
    color: [90, 180, 200],
  },
];

/** Hash topic → slight color shift so demos look distinct. */
function topicTint(topic: string): number {
  let h = 0;
  for (let i = 0; i < topic.length; i++) h = (h * 31 + topic.charCodeAt(i)) >>> 0;
  return h % 60;
}

export function buildDefaultWorld(opts?: {
  worldId?: string;
  topic?: string;
  mode?: RenderMode;
  layerImagePaths?: Partial<Record<WorldLayer["role"], string>>;
}): VirtualWorld {
  const tint = topicTint(opts?.topic || "studio");
  const layers: WorldLayer[] = DEFAULT_LAYERS.map((L) => {
    const color: [number, number, number] = [
      Math.min(255, L.color[0] + (tint % 20)),
      Math.min(255, L.color[1] + ((tint * 2) % 25)),
      Math.min(255, L.color[2] + ((tint * 3) % 30)),
    ];
    const imagePath = opts?.layerImagePaths?.[L.role];
    return { ...L, color, imagePath };
  });

  const meshes: MeshPrim[] = DEFAULT_MESHES.map((m) => ({
    ...m,
    color: [
      Math.min(255, m.color[0] + (tint % 15)),
      Math.min(255, m.color[1] + ((tint * 2) % 20)),
      Math.min(255, m.color[2] + ((tint * 3) % 18)),
    ] as [number, number, number],
  }));

  return {
    id: opts?.worldId || "studio-default",
    layers,
    meshes,
    ambient: [28, 30, 38],
    lightDir: { x: 0.35, y: 0.85, z: 0.4 },
  };
}
