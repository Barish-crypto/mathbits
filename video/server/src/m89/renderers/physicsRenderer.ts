import type { CenterpieceRenderContext, DomainCenterpieceRenderer } from "./types.js";

export const physicsCenterpieceRenderer: DomainCenterpieceRenderer = {
  id: "m89.centerpiece.physics",
  domainKind: "physics",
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
      simulationSnapshot,
      fontMono,
      drawText,
    } = r;
    const f: string[] = [];

    if (simulationSnapshot?.physicsTrajectory) {
      const pt = simulationSnapshot.physicsTrajectory;
      const lbl = drawText(fontMono, cp.projectileHeader, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const plotX = innerX + 6;
      const plotW = innerW - 12;
      const plotY = innerY + 6;
      const plotH = innerH - 36;
      const groundY = plotY + plotH;

      const mapX = (x: number) => Math.round(plotX + (x / Math.max(1, pt.maxX)) * plotW);
      const mapY = (y: number) => Math.round(groundY - (y / Math.max(1, pt.maxY)) * plotH);

      f.push(`drawbox=x=${plotX}:y=${groundY}:w=${plotW}:h=3:color=0x94a3b8@0.75:t=fill`);
      f.push(`drawbox=x=${plotX}:y=${plotY}:w=2:h=${plotH}:color=0x94a3b8@0.45:t=fill`);

      if (pt.ghostPoints && pt.ghostPoints.length > 0) {
        for (const gp of pt.ghostPoints) {
          const gx = mapX(gp.x);
          const gy = mapY(gp.y);
          if (gy >= plotY && gy <= groundY) {
            f.push(`drawbox=x=${gx - 2}:y=${gy - 2}:w=5:h=5:color=0x64748b@0.75:t=fill`);
          }
        }
      }

      const nPts = pt.points.length;
      const activeCol =
        pt.regime === "mars_gravity"
          ? "0xf59e0b@0.95"
          : pt.regime === "air_drag"
            ? "0xf43f5e@0.95"
            : `0x${theme.accent}@0.96`;
      const flightSpan = Math.max(0.8, dur * 0.85);
      for (let k = 0; k < nPts; k++) {
        const p = pt.points[k]!;
        const px = mapX(p.x);
        const py = Math.max(plotY, Math.min(groundY, mapY(p.y)));
        const tK = ((k / Math.max(1, nPts - 1)) * flightSpan).toFixed(2);
        const tNext = (((k + 1) / Math.max(1, nPts - 1)) * flightSpan).toFixed(2);
        f.push(
          `drawbox=x=${px - 3}:y=${py - 3}:w=6:h=6:color=${activeCol}:t=fill:enable='gte(t,${tK})'`
        );
        const enableBall = k === nPts - 1 ? `gte(t,${tK})` : `between(t,${tK},${tNext})`;
        f.push(
          `drawbox=x=${px - 7}:y=${py - 7}:w=14:h=14:color=0xffffff@0.98:t=fill:enable='${enableBall}'`
        );
      }

      const impactX = mapX(pt.range);
      f.push(`drawbox=x=${plotX - 4}:y=${groundY - 6}:w=10:h=10:color=0x34d399@0.95:t=fill`);
      f.push(`drawbox=x=${impactX - 4}:y=${groundY - 6}:w=10:h=10:color=0xf59e0b@0.95:t=fill`);

      const scanW = Math.max(24, Math.round(plotW * 0.20));
      f.push(
        `drawbox=x='${plotX}+floor(${Math.max(1, plotW - scanW)}*mod(t*0.65,1))':y=${groundY + 5}:w=${scanW}:h=4:color=0x${theme.accent}@0.95:t=fill`
      );

      const readout = `${pt.regimeLabel} | R=${pt.range.toFixed(1)}m H=${pt.maxHeight.toFixed(1)}m`;
      const footDt = drawText(fontMono, readout, {
        x: innerX,
        y: groundY + 13,
        fontsize: Math.max(12, labelSize - 1),
        fontcolor:
          pt.regime === "mars_gravity" ? "0xfbbf24" : pt.regime === "air_drag" ? "0xfb7185" : "0x38bdf8",
      });
      if (footDt) f.push(footDt);
      return f;
    }

    const header = theme.badgeKey === "astronomy" ? cp.astronomyHeader : cp.physicsHeader;
    const lbl = drawText(fontMono, header, {
      x: innerX,
      y: stage.y + Math.round(stage.h * 0.045),
      fontsize: labelSize,
      fontcolor: `0x${theme.accent}`,
    });
    if (lbl) f.push(lbl);

    const cx = stage.x + Math.round(stage.w * 0.5);
    const cy = innerY + Math.round(innerH * 0.52);
    const rx = Math.round(innerW * 0.4);
    const ry = Math.round(innerH * 0.36);

    const segs = 24;
    for (let s = 0; s < segs; s++) {
      const ang = (s / segs) * Math.PI * 2;
      const ox = Math.round(cx + Math.cos(ang) * rx);
      const oy = Math.round(cy + Math.sin(ang) * ry);
      f.push(`drawbox=x=${ox - 2}:y=${oy - 2}:w=4:h=4:color=0x${theme.accent}@0.45:t=fill`);
    }

    f.push(`drawbox=x=${cx - 16}:y=${cy - 16}:w=32:h=32:color=0x${theme.accent}@0.35:t=fill`);
    f.push(`drawbox=x=${cx - 9}:y=${cy - 9}:w=18:h=18:color=0x${theme.accentAlt}@0.95:t=fill`);

    f.push(
      `drawbox=x='${cx}+floor(${rx}*cos(2*PI*t/${dStr}))-9':y='${cy}+floor(${ry}*sin(2*PI*t/${dStr}))-9':w=18:h=18:color=0xffffff@0.98:t=fill`
    );
    f.push(
      `drawbox=x='${cx}+floor(${Math.round(rx * 0.58)}*cos(4*PI*t/${dStr}+1.2))-6':y='${cy}+floor(${Math.round(ry * 0.58)}*sin(4*PI*t/${dStr}+1.2))-6':w=12:h=12:color=0x${theme.accent}@0.95:t=fill`
    );
    return f;
  },
};
