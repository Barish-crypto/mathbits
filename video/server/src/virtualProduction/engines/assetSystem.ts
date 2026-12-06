/**
 * VirtualAssetSystem — local primitive packs only ($0, no paid APIs).
 */
import type { WorldLayer } from "../types.js";
import { identityTransform, type SceneObject } from "../scene/types.js";

export type AssetDesc = {
  id: string;
  name: string;
  kind: "primitive_box" | "primitive_plane" | "procedural_layer";
  localOnly: true;
};

export class VirtualAssetSystem {
  listCatalog(): AssetDesc[] {
    return [
      { id: "prim-box", name: "Box", kind: "primitive_box", localOnly: true },
      { id: "prim-plane", name: "Plane", kind: "primitive_plane", localOnly: true },
      { id: "layer-bg", name: "Backdrop layer", kind: "procedural_layer", localOnly: true },
    ];
  }

  /** Topic-tinted default studio objects + 2.5D layers. */
  defaultStudioPack(topic: string): { objects: SceneObject[]; layers: WorldLayer[] } {
    let h = 0;
    for (let i = 0; i < topic.length; i++) h = (h * 31 + topic.charCodeAt(i)) >>> 0;
    const tint = h % 60;

    const objects: SceneObject[] = [
      {
        id: "obj-floor",
        name: "Floor",
        kind: "plane",
        transform: identityTransform({ x: 0, y: 0, z: 0 }),
        size: { x: 8, y: 0.05, z: 8 },
        color: [40 + (tint % 10), 44, 52],
        visible: true,
        assetId: "prim-plane",
      },
      {
        id: "obj-backdrop",
        name: "Backdrop",
        kind: "plane",
        transform: identityTransform({ x: 0, y: 1.5, z: -2 }),
        size: { x: 6, y: 3, z: 0.05 },
        color: [32, 56 + (tint % 20), 96],
        visible: true,
        assetId: "prim-plane",
      },
      {
        id: "obj-subject",
        name: "Subject",
        kind: "box",
        transform: identityTransform({ x: 0, y: 0.7, z: 0 }),
        size: { x: 0.8, y: 1.2, z: 0.6 },
        color: [230, 170 + (tint % 15), 70],
        visible: true,
        assetId: "prim-box",
      },
      {
        id: "obj-accent",
        name: "Accent",
        kind: "box",
        transform: identityTransform({ x: 1.2, y: 0.35, z: 0.4 }),
        size: { x: 0.4, y: 0.7, z: 0.4 },
        color: [90, 180, 200],
        visible: true,
        assetId: "prim-box",
      },
    ];

    const layers: WorldLayer[] = [
      { id: "bg", role: "bg", z: 8, color: [28 + (tint % 20), 42, 72], label: "backdrop" },
      { id: "mid", role: "mid", z: 4, color: [48, 78 + (tint % 25), 110], label: "midground" },
      { id: "fg", role: "fg", z: 2, color: [90, 140, 160], label: "foreground" },
      { id: "subject", role: "subject", z: 1.2, color: [220, 180, 90], label: "subject" },
    ];

    return { objects, layers };
  }
}
