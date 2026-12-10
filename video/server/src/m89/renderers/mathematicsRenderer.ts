import type { CenterpieceRenderContext, DomainCenterpieceRenderer } from "./types.js";

export const mathematicsCenterpieceRenderer: DomainCenterpieceRenderer = {
  id: "m89.centerpiece.mathematics",
  domainKind: "mathematics",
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
      dur,
      dStr,
      sceneIndex,
      simulationSnapshot,
      fontMono,
      drawText,
    } = r;
    const f: string[] = [];

    if (simulationSnapshot?.mathPlot) {
      const mp = simulationSnapshot.mathPlot;
      const lbl = drawText(fontMono, cp.calculusHeader, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const plotX = innerX + 6;
      const plotW = innerW - 12;
      const plotY = innerY + 4;
      const plotH = innerH - 34;

      const mapX = (x: number) =>
        Math.round(plotX + ((x - mp.xMin) / Math.max(0.001, mp.xMax - mp.xMin)) * plotW);
      const mapY = (y: number) =>
        Math.round(plotY + plotH - ((y - mp.yMin) / Math.max(0.001, mp.yMax - mp.yMin)) * plotH);

      const zeroX = Math.max(plotX, Math.min(plotX + plotW, mapX(0)));
      const zeroY = Math.max(plotY, Math.min(plotY + plotH, mapY(0)));
      f.push(`drawbox=x=${plotX}:y=${zeroY}:w=${plotW}:h=2:color=0x94a3b8@0.55:t=fill`);
      f.push(`drawbox=x=${zeroX}:y=${plotY}:w=2:h=${plotH}:color=0x94a3b8@0.55:t=fill`);

      if (mp.mode === "integral" && mp.integralBounds) {
        const [intA, intB] = mp.integralBounds;
        const strips = 12;
        const dx = (intB - intA) / strips;
        for (let s = 0; s < strips; s++) {
          const xL = intA + s * dx;
          const xR = xL + dx;
          const xMid = (xL + xR) / 2;
          const yMid = xMid * xMid;
          const pxL = mapX(xL);
          const pxR = mapX(xR);
          const pyTop = Math.max(plotY, mapY(yMid));
          const stripW = Math.max(4, pxR - pxL - 2);
          const stripH = Math.max(2, zeroY - pyTop);
          const tStrip = ((s / strips) * dur * 0.65).toFixed(2);
          f.push(
            `drawbox=x=${pxL + 1}:y=${pyTop}:w=${stripW}:h=${stripH}:color=0x10b981@0.48:t=fill:enable='gte(t,${tStrip})'`
          );
          f.push(
            `drawbox=x=${pxL + 1}:y=${pyTop}:w=${stripW}:h=3:color=0x34d399@0.95:t=fill:enable='gte(t,${tStrip})'`
          );
        }
      }

      for (const pt of mp.curvePoints) {
        const px = mapX(pt.x);
        const py = mapY(pt.y);
        if (py >= plotY && py <= plotY + plotH) {
          f.push(`drawbox=x=${px - 3}:y=${py - 3}:w=6:h=6:color=0x${theme.accent}@0.92:t=fill`);
        }
      }

      const lineSlope = mp.mode === "secant" && mp.secantSlope !== undefined ? mp.secantSlope : mp.derivative;
      const lineColor = mp.mode === "secant" ? "0xf59e0b@0.92" : "0xa78bfa@0.96";
      const spanHalf = mp.mode === "secant" ? 1.5 : 1.3;
      const lineSamples = 18;
      for (let k = 0; k <= lineSamples; k++) {
        const lx = mp.x0 - spanHalf + (2 * spanHalf * k) / lineSamples;
        const ly = mp.fx0 + lineSlope * (lx - mp.x0);
        const px = mapX(lx);
        const py = mapY(ly);
        if (px >= plotX && px <= plotX + plotW && py >= plotY && py <= plotY + plotH) {
          f.push(`drawbox=x=${px - 2}:y=${py - 2}:w=5:h=5:color=${lineColor}:t=fill`);
        }
      }

      const px0 = mapX(mp.x0);
      const py0 = mapY(mp.fx0);
      f.push(
        `drawbox=x=${px0}:y=${Math.min(py0, zeroY)}:w=2:h=${Math.max(2, Math.abs(zeroY - py0))}:color=0xf8fafc@0.40:t=fill`
      );
      f.push(`drawbox=x=${px0 - 6}:y=${py0 - 6}:w=12:h=12:color=0xffffff@0.98:t=fill`);

      if (mp.mode === "secant" && mp.secantDx !== undefined) {
        const x2 = mp.x0 + mp.secantDx;
        const px2 = mapX(x2);
        const py2 = mapY(x2 * x2);
        f.push(`drawbox=x=${px2 - 5}:y=${py2 - 5}:w=10:h=10:color=0xf59e0b@0.98:t=fill`);
      }

      const scanW = Math.max(22, Math.round(plotW * 0.18));
      f.push(
        `drawbox=x='${plotX}+floor(${Math.max(1, plotW - scanW)}*mod(t*0.55,1))':y=${plotY + plotH + 4}:w=${scanW}:h=4:color=0x${theme.accentAlt}@0.95:t=fill`
      );

      const readout =
        mp.mode === "secant"
          ? `f(x)=x^2 | x0=${mp.x0} | Cát tuyến=${mp.secantSlope?.toFixed(2)} -> f'=${mp.derivative.toFixed(2)}`
          : mp.mode === "tangent"
            ? `f(x)=x^2 | x0=${mp.x0} | f(${mp.x0})=${mp.fx0.toFixed(2)} | f'(x0)=${mp.derivative.toFixed(2)}`
            : `Tích phân [0,3] x^2 dx = ${mp.integralArea?.toFixed(4) ?? "9.0000"} (Simpson)`;
      const footDt = drawText(fontMono, readout, {
        x: innerX,
        y: plotY + plotH + 12,
        fontsize: Math.max(12, labelSize - 1),
        fontcolor: mp.mode === "integral" ? "0x34d399" : `0x${theme.accentAlt}`,
      });
      if (footDt) f.push(footDt);
      return f;
    }

    const lbl = drawText(fontMono, cp.mathematicsHeader, {
      x: innerX,
      y: stage.y + Math.round(stage.h * 0.045),
      fontsize: labelSize,
      fontcolor: `0x${theme.accent}`,
    });
    if (lbl) f.push(lbl);

    const cx = innerX + Math.round(innerW * 0.12);
    const cy = innerY + Math.round(innerH * 0.54);
    f.push(`drawbox=x=${innerX}:y=${cy}:w=${innerW}:h=2:color=0x94a3b8@0.55:t=fill`);
    f.push(`drawbox=x=${cx}:y=${innerY}:w=2:h=${innerH}:color=0x94a3b8@0.55:t=fill`);

    const pts = 24;
    const amp = Math.round(innerH * 0.34);
    const phase = sceneIndex * 0.7;
    for (let p = 0; p <= pts; p++) {
      const u = p / pts;
      const px = Math.round(innerX + u * innerW);
      const py = Math.round(cy - Math.sin(u * Math.PI * 2 + phase) * amp);
      f.push(`drawbox=x=${px - 3}:y=${py - 3}:w=7:h=7:color=0x${theme.accent}@0.88:t=fill`);
    }

    const dotR = 14;
    f.push(
      `drawbox=x='${innerX}+floor(${innerW}*min(1,t/${dStr}))-${Math.floor(dotR / 2)}':y='${cy}-floor(${amp}*sin(2*PI*t/${dStr}+${phase.toFixed(2)}))-${Math.floor(dotR / 2)}':w=${dotR}:h=${dotR}:color=0x${theme.accentAlt}@1.0:t=fill`
    );
    f.push(
      `drawbox=x='${innerX}+floor(${innerW}*min(1,t/${dStr}))':y=${innerY + 8}:w=2:h=${innerH - 16}:color=0x${theme.accentAlt}@0.35:t=fill`
    );
    return f;
  },
};
