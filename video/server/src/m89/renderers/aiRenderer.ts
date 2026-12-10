import type { CenterpieceRenderContext, DomainCenterpieceRenderer } from "./types.js";

export const aiCenterpieceRenderer: DomainCenterpieceRenderer = {
  id: "m89.centerpiece.ai",
  domainKind: "ai",
  render(r: CenterpieceRenderContext): string[] {
    const {
      theme,
      cp,
      stage,
      innerX,
      innerY,
      innerW,
      innerH,
      labelSize,
      sceneIndex,
      scene,
      modelOutputs,
      fontMono,
      drawText,
    } = r;
    const f: string[] = [];

    const lbl = drawText(fontMono, cp.aiHeader, {
      x: innerX,
      y: stage.y + Math.round(stage.h * 0.045),
      fontsize: labelSize,
      fontcolor: `0x${theme.accent}`,
    });
    if (lbl) f.push(lbl);

    const layers = [3, 4, 2];
    const layerXs = [
      innerX + Math.round(innerW * 0.14),
      innerX + Math.round(innerW * 0.5),
      innerX + Math.round(innerW * 0.86),
    ];
    const nodeR = Math.max(12, Math.round(Math.min(innerW, innerH) * 0.07));
    const coords: Array<Array<{ x: number; y: number }>> = [];
    const graphH = innerH - 22;

    for (let l = 0; l < layers.length; l++) {
      const count = layers[l]!;
      const pts: Array<{ x: number; y: number }> = [];
      for (let n = 0; n < count; n++) {
        const ny = innerY + Math.round(((n + 1) * graphH) / (count + 1));
        pts.push({ x: layerXs[l]!, y: ny });
      }
      coords.push(pts);
    }

    for (let l = 0; l < coords.length - 1; l++) {
      const x1 = layerXs[l]!;
      const x2 = layerXs[l + 1]!;
      for (const a of coords[l]!) {
        f.push(`drawbox=x=${x1}:y=${a.y}:w=${x2 - x1}:h=2:color=0x${theme.accent}@0.25:t=fill`);
      }
    }

    const isBackpropScene = sceneIndex >= 3 || /training|update/i.test(scene.sceneId);
    const activeLayer = isBackpropScene ? 1 : Math.min(2, sceneIndex);
    const span = layerXs[2]! - layerXs[0]!;
    const pulseExpr = isBackpropScene
      ? `${layerXs[2]!}-floor(${span}*mod(t*0.55,1))-6`
      : `${layerXs[0]!}+floor(${span}*mod(t*0.55,1))-6`;
    const pulseColor = isBackpropScene ? "0x10b981@0.35" : `0x${theme.accentAlt}@0.30`;
    f.push(`drawbox=x='${pulseExpr}':y=${innerY + 6}:w=12:h=${graphH - 12}:color=${pulseColor}:t=fill`);

    for (let l = 0; l < coords.length; l++) {
      const isActive = l === activeLayer;
      const color = isActive ? "ffffff" : l === 1 ? theme.accent : theme.accentAlt;
      const sz = isActive ? nodeR + 4 : nodeR;
      for (const p of coords[l]!) {
        f.push(
          `drawbox=x=${p.x - Math.floor(sz / 2)}:y=${p.y - Math.floor(sz / 2)}:w=${sz}:h=${sz}:color=0x${color}@0.95:t=fill`
        );
      }
    }

    const epochVal = typeof modelOutputs.epoch === "number" ? modelOutputs.epoch : null;
    const yHatVal = typeof modelOutputs.yHat === "number" ? modelOutputs.yHat.toFixed(4) : null;
    const mseVal = typeof modelOutputs.mseLoss === "number" ? modelOutputs.mseLoss.toFixed(5) : null;
    if (yHatVal || mseVal) {
      const nnReadout =
        epochVal !== null
          ? `Epoch=${epochVal} | y^=${yHatVal ?? "-"} | MSE=${mseVal ?? "-"}`
          : `y^=${yHatVal ?? "-"} | MSE=${mseVal ?? "-"}`;
      const nnDt = drawText(fontMono, nnReadout, {
        x: innerX,
        y: innerY + graphH + 2,
        fontsize: Math.max(12, labelSize - 1),
        fontcolor: isBackpropScene ? "0x34d399" : `0x${theme.accentAlt}`,
      });
      if (nnDt) f.push(nnDt);
    }
    return f;
  },
};
