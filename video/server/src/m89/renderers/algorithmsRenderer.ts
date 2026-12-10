import type { CenterpieceRenderContext, DomainCenterpieceRenderer } from "./types.js";

export const algorithmsCenterpieceRenderer: DomainCenterpieceRenderer = {
  id: "m89.centerpiece.algorithms",
  domainKind: "algorithms",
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
      scene,
      experience,
      modelOutputs,
      simulationSnapshot,
      fontMono,
      drawText,
    } = r;
    const f: string[] = [];

    const isAStar = /a\*|astar|pathfinding/i.test(`${experience.topic} ${experience.title} ${scene.sceneId}`);
    if (isAStar) {
      const lbl = drawText(fontMono, cp.astarHeader, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const realGrid = simulationSnapshot?.astarGrid;
      const cols = realGrid ? realGrid.gridSize : 7;
      const rows = realGrid ? realGrid.gridSize : 6;
      const cellGap = realGrid ? 4 : 5;
      const cellW = Math.max(14, Math.floor((innerW - cellGap * (cols - 1)) / cols));
      const cellH = Math.max(14, Math.floor((innerH - 28 - cellGap * (rows - 1)) / rows));
      const gridW = cols * cellW + (cols - 1) * cellGap;
      const gridX = innerX + Math.floor((innerW - gridW) / 2);
      const gridY = innerY + 2;

      const wallSet = new Set(
        realGrid
          ? realGrid.obstacles
          : sceneIndex >= 2 || /obstacle/i.test(scene.sceneId)
            ? ["2:0", "2:1", "2:2", "2:3", "2:4", "4:2", "4:3", "4:4", "4:5"]
            : ["3:1", "3:2"]
      );
      const closedSet = new Set(realGrid ? realGrid.closedSet : []);
      const openSet = new Set(realGrid ? realGrid.openSet : []);
      const pathKeys = realGrid
        ? realGrid.reconstructedPath
        : (sceneIndex >= 2 || /obstacle/i.test(scene.sceneId)
            ? [
                "0:0", "0:1", "0:2", "0:3", "0:4", "0:5",
                "1:5", "2:5", "3:5", "3:4", "3:3", "3:2", "3:1",
                "4:1", "5:1", "5:2", "5:3", "5:4", "5:5", "6:5",
              ]
            : [
                "0:0", "1:0", "2:0", "2:1", "2:2", "2:3",
                "3:3", "4:3", "4:4", "5:4", "5:5", "6:5",
              ]);
      const pathIndex = new Map(pathKeys.map((k, idx) => [k, idx]));
      const startX = realGrid ? realGrid.start.x : 0;
      const startY = realGrid ? realGrid.start.y : 0;
      const goalX = realGrid ? realGrid.goal.x : cols - 1;
      const goalY = realGrid ? realGrid.goal.y : rows - 1;

      for (let row = 0; row < rows; row++) {
        for (let c = 0; c < cols; c++) {
          const cx = gridX + c * (cellW + cellGap);
          const cy = gridY + row * (cellH + cellGap);
          const key = `${c}:${row}`;
          const isStart = c === startX && row === startY;
          const isGoal = c === goalX && row === goalY;
          const isWall = wallSet.has(key);
          const isClosed = closedSet.has(key);
          const isOpen = openSet.has(key);
          const isCurrent = realGrid?.currentNode === key;
          const pIdx = pathIndex.get(key);

          const baseColor = isWall
            ? "0xef4444@0.82"
            : isStart
              ? "0x22d3ee@0.98"
              : isGoal
                ? "0x10b981@0.98"
                : isCurrent
                  ? "0xf43f5e@0.95"
                  : isOpen
                    ? "0x0ea5e9@0.55"
                    : "0x1e293b@0.90";
          f.push(`drawbox=x=${cx}:y=${cy}:w=${cellW}:h=${cellH}:color=${baseColor}:t=fill`);

          if (!isWall && !isStart && !isGoal && (realGrid ? isClosed : true)) {
            const dist = Math.abs(c - startX) + Math.abs(row - startY);
            const tExp = Math.min(dur * 0.48, (dist / (cols + rows)) * dur * 0.48).toFixed(2);
            f.push(
              `drawbox=x=${cx}:y=${cy}:w=${cellW}:h=${cellH}:color=0x38bdf8@0.42:t=fill:enable='gte(t,${tExp})'`
            );
          }

          if (pIdx !== undefined && !isStart && !isGoal) {
            const tPath = (dur * 0.32 + (pIdx / Math.max(1, pathKeys.length)) * dur * 0.50).toFixed(2);
            f.push(
              `drawbox=x=${cx}:y=${cy}:w=${cellW}:h=${cellH}:color=0xf59e0b@0.95:t=fill:enable='gte(t,${tPath})'`
            );
          }
        }
      }

      const scanY = gridY + rows * (cellH + cellGap) + 2;
      const scanW = Math.max(24, Math.round(gridW * 0.22));
      f.push(
        `drawbox=x='${gridX}+floor(${Math.max(1, gridW - scanW)}*mod(t*0.65,1))':y=${scanY}:w=${scanW}:h=4:color=0x${theme.accent}@0.95:t=fill`
      );

      const openCnt = Number(modelOutputs.openSetCount ?? openSet.size);
      const closedCnt = Number(modelOutputs.closedSetCount ?? closedSet.size);
      const pLen = Number(modelOutputs.pathLength ?? pathKeys.length);
      const legend = `S(${startX},${startY})->G(${goalX},${goalY}) | Open:${openCnt} Closed:${closedCnt} Path:${pLen}`;
      const legDt = drawText(fontMono, legend, {
        x: innerX,
        y: scanY + 7,
        fontsize: Math.max(12, labelSize - 1),
        fontcolor: realGrid?.searchStatus === "path_found" ? "0x34d399" : `0x${theme.accentAlt}`,
      });
      if (legDt) f.push(legDt);
      return f;
    }

    if (simulationSnapshot?.sortingData) {
      const sd = simulationSnapshot.sortingData;
      const lbl = drawText(fontMono, cp.sortingHeader, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const arr = sd.array;
      const bars = Math.max(1, arr.length);
      const maxVal = Math.max(1, ...arr);
      const gap = Math.max(8, Math.round(innerW * 0.025));
      const barW = Math.max(18, Math.floor((innerW - gap * (bars - 1)) / bars));
      const chartH = innerH - 44;
      const baseLineY = innerY + chartH + 10;
      const stepDur = dur / bars;
      const [actLo, actHi] = sd.activeRange;

      for (let b = 0; b < bars; b++) {
        const val = arr[b]!;
        const bh = Math.max(20, Math.round(((chartH - 18) * val) / maxVal));
        const bx = innerX + b * (barW + gap);
        const by = baseLineY - bh;
        const isInActive = b >= actLo && b <= actHi;
        const t0 = (b * stepDur).toFixed(2);
        const t1 = ((b + 1) * stepDur).toFixed(2);

        const baseCol = sd.isFinalSorted
          ? "0x10b981@0.88"
          : isInActive
            ? `0x${theme.accent}@0.75`
            : "0x334155@0.92";
        f.push(`drawbox=x=${bx}:y=${by}:w=${barW}:h=${bh}:color=${baseCol}:t=fill`);
        f.push(
          `drawbox=x=${bx}:y=${by}:w=${barW}:h=${bh}:color=0xf59e0b@0.95:t=fill:enable='between(t,${t0},${t1})'`
        );
        if (sd.isFinalSorted) {
          f.push(`drawbox=x=${bx}:y=${by}:w=${barW}:h=5:color=0x34d399@0.98:t=fill`);
        }
        const valDt = drawText(fontMono, String(val), {
          x: `${bx}+(${barW}-text_w)/2`,
          y: Math.max(innerY - 2, by - 17),
          fontsize: Math.max(12, Math.min(15, Math.round(barW * 0.42))),
          fontcolor: sd.isFinalSorted ? "0x6ee7b7" : "0xf8fafc",
        });
        if (valDt) f.push(valDt);
      }

      if (typeof sd.splitMid === "number" && sd.splitMid > 0 && sd.splitMid < bars) {
        const midX = innerX + sd.splitMid * (barW + gap) - Math.floor(gap / 2);
        f.push(`drawbox=x=${midX}:y=${innerY + 2}:w=3:h=${chartH + 10}:color=0xf59e0b@0.92:t=fill`);
      }

      const scanW = Math.max(24, Math.round(innerW * 0.20));
      f.push(
        `drawbox=x='${innerX}+floor(${Math.max(1, innerW - scanW)}*mod(t*0.65,1))':y=${baseLineY + 5}:w=${scanW}:h=4:color=0x${theme.accentAlt}@0.95:t=fill`
      );

      const statusStr = sd.isFinalSorted
        ? `${sd.algorithmName} | So sánh:${sd.comparisons} Gán:${sd.assignments} ${cp.cryptoVerifiedSuffix}`
        : `${sd.algorithmName} [${actLo}..${actHi}] | So sánh:${sd.comparisons} Gán:${sd.assignments}`;
      const footDt = drawText(fontMono, statusStr, {
        x: innerX,
        y: baseLineY + 13,
        fontsize: Math.max(12, labelSize - 1),
        fontcolor: sd.isFinalSorted ? "0x34d399" : `0x${theme.accentAlt}`,
      });
      if (footDt) f.push(footDt);
      return f;
    }

    const lbl = drawText(fontMono, cp.algorithmsHeader, {
      x: innerX,
      y: stage.y + Math.round(stage.h * 0.045),
      fontsize: labelSize,
      fontcolor: `0x${theme.accent}`,
    });
    if (lbl) f.push(lbl);

    const bars = 8;
    const gap = Math.max(8, Math.round(innerW * 0.025));
    const barW = Math.max(14, Math.floor((innerW - gap * (bars - 1)) / bars));
    const baseLineY = innerY + innerH - 18;
    const stepDur = dur / bars;

    for (let b = 0; b < bars; b++) {
      const val = 28 + (((b * 23 + sceneIndex * 19 + 11) % 68));
      const bh = Math.max(24, Math.round(((innerH - 32) * val) / 100));
      const bx = innerX + b * (barW + gap);
      const by = baseLineY - bh;
      const t0 = (b * stepDur).toFixed(2);
      const t1 = ((b + 1) * stepDur).toFixed(2);

      f.push(`drawbox=x=${bx}:y=${by}:w=${barW}:h=${bh}:color=0x334155@0.9:t=fill`);
      f.push(
        `drawbox=x=${bx}:y=${by}:w=${barW}:h=${bh}:color=0x${theme.accent}@0.95:t=fill:enable='between(t,${t0},${t1})'`
      );
      if (b < bars - 1) {
        f.push(
          `drawbox=x=${bx}:y=${by}:w=${barW}:h=6:color=0x${theme.accentAlt}@0.9:t=fill:enable='gte(t,${t1})'`
        );
      }
    }
    const curW = Math.max(16, barW);
    f.push(
      `drawbox=x='${innerX}+floor(${Math.max(1, innerW - curW)}*min(1,t/${dStr}))':y=${baseLineY + 6}:w=${curW}:h=6:color=0x${theme.accentAlt}@0.95:t=fill`
    );
    return f;
  },
};
