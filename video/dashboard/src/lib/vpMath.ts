/**
 * M19 client camera math — mirrors server cinemaCamera.projectPoint for interactive viewport.
 * Must stay in parity with server VirtualCameraEngine (tested via documented invariants).
 */

export type Vec3 = { x: number; y: number; z: number };

export type CameraState = {
  position: Vec3;
  lookAt: Vec3;
  fovDeg: number;
  move?: string;
};

function length(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

function normalize(v: Vec3): Vec3 {
  const L = length(v) || 1;
  return { x: v.x / L, y: v.y / L, z: v.z / L };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function clampFovDeg(fovDeg: number): number {
  const raw = Number.isFinite(fovDeg) ? fovDeg : 45;
  return Math.max(10, Math.min(120, raw));
}

export function projectPoint(
  p: Vec3,
  cam: CameraState,
  aspect: number
): { x: number; y: number; z: number; visible: boolean } {
  const f = normalize({
    x: cam.lookAt.x - cam.position.x,
    y: cam.lookAt.y - cam.position.y,
    z: cam.lookAt.z - cam.position.z,
  });
  const worldUp = { x: 0, y: 1, z: 0 };
  let right = normalize(cross(f, worldUp));
  if (length(right) < 1e-6) right = { x: 1, y: 0, z: 0 };
  const up = normalize(cross(right, f));
  const rel = {
    x: p.x - cam.position.x,
    y: p.y - cam.position.y,
    z: p.z - cam.position.z,
  };
  const cx = dot(rel, right);
  const cy = dot(rel, up);
  const cz = dot(rel, f);
  if (cz <= 0.05) return { x: 0, y: 0, z: cz, visible: false };
  const fov = (clampFovDeg(cam.fovDeg) * Math.PI) / 180;
  const aspectSafe = Number.isFinite(aspect) && aspect > 0 ? aspect : 9 / 16;
  const sy = 1 / Math.tan(fov / 2);
  const sx = sy / Math.max(0.1, aspectSafe);
  return { x: (cx * sx) / cz, y: (cy * sy) / cz, z: cz, visible: true };
}

export type SceneObjectLite = {
  id: string;
  kind: string;
  visible: boolean;
  color: [number, number, number];
  transform: { position: Vec3; scale: Vec3 };
  size: Vec3;
};

/** Draw projected boxes/planes into a 2D canvas (interactive viewport). */
export function drawSceneViewport(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cam: CameraState,
  objects: SceneObjectLite[],
  ambient: [number, number, number]
): void {
  ctx.fillStyle = `rgb(${ambient[0]},${ambient[1]},${ambient[2]})`;
  ctx.fillRect(0, 0, width, height);
  const aspect = width / height;
  const toScreen = (p: { x: number; y: number; z: number }) => ({
    x: (p.x * 0.5 + 0.5) * width,
    y: (1 - (p.y * 0.5 + 0.5)) * height,
  });

  for (const o of objects) {
    if (!o.visible || o.kind === "empty") continue;
    const sx = o.size.x * (o.transform.scale?.x ?? 1);
    const sy = o.size.y * (o.transform.scale?.y ?? 1);
    const sz = o.size.z * (o.transform.scale?.z ?? 1);
    const c = o.transform.position;
    const corners: Vec3[] =
      o.kind === "plane" && sz < sy * 0.2
        ? [
            { x: c.x - sx / 2, y: c.y - sy / 2, z: c.z },
            { x: c.x + sx / 2, y: c.y - sy / 2, z: c.z },
            { x: c.x + sx / 2, y: c.y + sy / 2, z: c.z },
            { x: c.x - sx / 2, y: c.y + sy / 2, z: c.z },
          ]
        : [
            { x: c.x - sx / 2, y: c.y - sy / 2, z: c.z - sz / 2 },
            { x: c.x + sx / 2, y: c.y - sy / 2, z: c.z - sz / 2 },
            { x: c.x + sx / 2, y: c.y + sy / 2, z: c.z - sz / 2 },
            { x: c.x - sx / 2, y: c.y + sy / 2, z: c.z - sz / 2 },
            { x: c.x - sx / 2, y: c.y - sy / 2, z: c.z + sz / 2 },
            { x: c.x + sx / 2, y: c.y - sy / 2, z: c.z + sz / 2 },
            { x: c.x + sx / 2, y: c.y + sy / 2, z: c.z + sz / 2 },
            { x: c.x - sx / 2, y: c.y + sy / 2, z: c.z + sz / 2 },
          ];
    const projected = corners
      .map((p) => projectPoint(p, cam, aspect))
      .filter((p) => p.visible);
    if (projected.length < 2) continue;
    ctx.strokeStyle = `rgb(${o.color[0]},${o.color[1]},${o.color[2]})`;
    ctx.fillStyle = `rgba(${o.color[0]},${o.color[1]},${o.color[2]},0.35)`;
    ctx.beginPath();
    const s0 = toScreen(projected[0]);
    ctx.moveTo(s0.x, s0.y);
    for (let i = 1; i < projected.length; i++) {
      const s = toScreen(projected[i]);
      ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Camera look reticle
  ctx.strokeStyle = "rgba(94,234,212,0.7)";
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, height / 2);
  ctx.lineTo(width / 2 + 8, height / 2);
  ctx.moveTo(width / 2, height / 2 - 8);
  ctx.lineTo(width / 2, height / 2 + 8);
  ctx.stroke();
}
