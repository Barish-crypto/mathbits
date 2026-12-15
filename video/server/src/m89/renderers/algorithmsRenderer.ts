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
    // Đường mắt thuật toán: điểm dò (probe) chạy ngang stage theo hướng
    // đổi phía từng scene — mắt bám đúng phần tử đang so sánh/tách/gộp,
    // không đứng giữa khung. Scene chẵn trái->phải, lẻ phải->trái.
    {
      const ltr = sceneIndex % 2 === 0;
      const travel = Math.max(40, Math.round(innerW * 0.72));
      const startX = innerX + Math.round(innerW * 0.14);
      const probeY = innerY + Math.round(innerH * (sceneIndex % 3 === 0 ? 0.10 : sceneIndex % 3 === 1 ? 0.82 : 0.46));
      f.push(
        `drawbox=x='${startX}+floor(${travel}*${ltr ? `min(1,t/${dStr})` : `(1-min(1,t/${dStr}))`})':y='${probeY}+floor(${Math.round(innerH * 0.10)}*sin(3.14159*min(1,t/${dStr})))':w=22:h=22:color=0xfacc15@0.95:t=fill`
      );
    }

  const isBinarySearch = /binary\s*search|tim\s*kiem\s*nhi\s*phan|bs_/i.test(
      `${experience.topic} ${experience.title} ${scene.sceneId}`
    );
    if (isBinarySearch) {
      const arr = [3, 8, 12, 17, 24, 31, 45, 58];
      const target = 31;
      const n = arr.length;
      const headerLabel =
        sceneIndex === 0
          ? "MẢNG ĐÃ SẮP XẾP · TÌM 31"
          : sceneIndex === 1
            ? "THU HẸP [4..7] · KHỚP 31!"
            : "O(log2 n) so với O(n)";
      const lbl = drawText(fontMono, headerLabel, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: Math.max(12, labelSize - 1),
        fontcolor: sceneIndex >= 1 ? "0x34d399" : `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      if (sceneIndex <= 1) {
        const low = sceneIndex === 0 ? 0 : 4;
        const high = 7;
        const mid = sceneIndex === 0 ? 3 : 5;
        const gap = Math.max(8, Math.round(innerW * 0.018));
        const cellW = Math.max(28, Math.floor((innerW - gap * (n - 1)) / n));
        const cellH = Math.min(88, Math.max(54, Math.round(innerH * 0.34)));
        const rowW = n * cellW + (n - 1) * gap;
        const rowX = innerX + Math.floor((innerW - rowW) / 2);
        const rowY = innerY + Math.round((innerH - cellH) * 0.32);
        const tHalf = (dur * 0.42).toFixed(2);

        for (let i = 0; i < n; i++) {
          const cx = rowX + i * (cellW + gap);
          const inRange = i >= low && i <= high;
          const isMid = i === mid;
          const isFound = sceneIndex === 1 && isMid;

          const baseBg = !inRange
            ? "0x1e293b@0.42"
            : isFound
              ? "0x10b981@0.95"
              : isMid
                ? "0xf59e0b@0.95"
                : "0x0ea5e9@0.35";
          const borderCol = !inRange
            ? "0x334155@0.50"
            : isFound
              ? "0x6ee7b7@0.98"
              : isMid
                ? "0xfde68a@0.98"
                : `0x${theme.accent}@0.85`;

          // Eliminated half physically drops away after the comparison so
          // the halving is told by motion, not by a static dim toggle.
          const dropExpr =
            sceneIndex === 0 && i <= 3
              ? `+floor(52*min(1,max(0,(t-${tHalf})/0.9)))`
              : sceneIndex === 1 && i <= 3
                ? "+52"
                : "";
          f.push(`drawbox=x=${cx}:y='${rowY}${dropExpr}':w=${cellW}:h=${cellH}:color=${baseBg}:t=fill`);
          f.push(`drawbox=x=${cx}:y='${rowY}${dropExpr}':w=${cellW}:h=${cellH}:color=${borderCol}:t=2`);
          if (isMid) {
            // Pulsing halo on the probe cell.
            f.push(
              `drawbox=x='${cx}-floor(5+3*sin(t*6))':y='${rowY}-floor(5+3*sin(t*6))':w='` +
                `${cellW}+floor(10+6*sin(t*6))':h='${cellH}+floor(10+6*sin(t*6))':color=${isFound ? "0x34d399" : "0xfbbf24"}@0.9:t=3`
            );
          }
          if (sceneIndex === 0 && i <= 3) {
            f.push(
              `drawbox=x=${cx}:y='${rowY}${dropExpr}':w=${cellW}:h=${cellH}:color=0x0f172a@0.72:t=fill:enable='gte(t,${tHalf})'`
            );
          }

          // Array value centered inside cell
          const valDt = drawText(fontMono, String(arr[i]), {
            x: `${cx}+(${cellW}-text_w)/2`,
            y: dropExpr ? `'${rowY + Math.round((cellH - 22) / 2)}${dropExpr}'` : rowY + Math.round((cellH - 22) / 2),
            fontsize: Math.max(18, Math.min(26, Math.round(cellW * 0.34))),
            fontcolor: !inRange ? "0x64748b" : isMid ? "0x020617" : "0xf8fafc",
          });
          if (valDt) f.push(valDt);

          // Index label underneath
          const idxDt = drawText(fontMono, `[${i}]`, {
            x: `${cx}+(${cellW}-text_w)/2`,
            y: dropExpr ? `'${rowY + cellH + 8}${dropExpr}'` : rowY + cellH + 8,
            fontsize: Math.max(12, labelSize - 3),
            fontcolor: inRange ? "0x94a3b8" : "0x475569",
          });
          if (idxDt) f.push(idxDt);

          // Pointer badges above cells (L / MID / H)
          const ptrTag = isMid ? (isFound ? "FOUND" : "MID") : i === low ? "LOW" : i === high ? "HIGH" : "";
          if (ptrTag) {
            const pDt = drawText(fontMono, ptrTag, {
              x: `${cx}+(${cellW}-text_w)/2`,
              y: rowY - 26,
              fontsize: Math.max(12, labelSize - 2),
              fontcolor: isFound ? "0x34d399" : isMid ? "0xfbbf24" : `0x${theme.accent}`,
            });
            if (pDt) f.push(pDt);
          }
        }

        // Live [low..high] bracket that visibly shrinks to the kept half.
        const bracketShift = sceneIndex === 0 ? 4 * (cellW + gap) : 4 * (cellW + gap);
        const bracketX =
          sceneIndex === 0
            ? `'${rowX}+floor(${bracketShift}*min(1,max(0,(t-${tHalf})/0.9)))'`
            : `${rowX + bracketShift}`;
        const bracketW =
          sceneIndex === 0
            ? `'${rowW}-floor(${bracketShift}*min(1,max(0,(t-${tHalf})/0.9)))'`
            : `${rowW - bracketShift}`;
        f.push(
          `drawbox=x=${bracketX}:y=${rowY - 14}:w=${bracketW}:h=${cellH + 28}:color=0x34d399@0.85:t=3`
        );

        const statusMsg =
          sceneIndex === 0
            ? "mid=3 -> arr[3]=17 < 31 => Bỏ [0..3], giữ [4..7]"
            : "mid=5 -> arr[5]=31 == 31 => KHỚP CHỈ MỤC 5 (2 bước)";
        const stFontSize = Math.max(
          12,
          Math.min(labelSize - 1, Math.floor(innerW / Math.max(20, statusMsg.length * 0.64)))
        );
        const stDt = drawText(fontMono, statusMsg, {
          x: innerX,
          y: rowY + cellH + 44,
          fontsize: stFontSize,
          fontcolor: sceneIndex === 1 ? "0x34d399" : "0xfbbf24",
        });
        if (stDt) f.push(stDt);
      } else {
        // Scene 2: O(log n) vs O(n) visual comparison bars
        const barTop = innerY + 18;
        const barH = Math.min(46, Math.round(innerH * 0.22));
        const maxBarW = Math.round(innerW * 0.88);
        const binW = Math.max(44, Math.round(maxBarW * 0.16));
        const barLblSize = Math.max(12, Math.min(labelSize - 1, Math.floor(innerW / 38)));

        const l1 = drawText(fontMono, "Tuyến tính O(n) — n = 1,000,000 => tối đa 1,000,000 bước", {
          x: innerX,
          y: barTop,
          fontsize: barLblSize,
          fontcolor: "0xf87171",
        });
        if (l1) f.push(l1);
        f.push(
          `drawbox=x=${innerX}:y=${barTop + 34}:w='max(16,floor(${maxBarW}*min(1,t/(${dStr}*0.55))))':h=${barH}:color=0xef4444@0.85:t=fill`
        );

        const bar2Top = barTop + barH + 62;
        const l2 = drawText(fontMono, "Nhị phân O(log2 n) — n = 1,000,000 => chỉ <= 20 bước!", {
          x: innerX,
          y: bar2Top,
          fontsize: barLblSize,
          fontcolor: "0x34d399",
        });
        if (l2) f.push(l2);
        f.push(
          `drawbox=x=${innerX}:y=${bar2Top + 34}:w='max(16,floor(${binW}*min(1,t/(${dStr}*0.35))))':h=${barH}:color=0x10b981@0.95:t=fill`
        );
      }
      return f;
    }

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

    const isSortingTopic = /merge\s*sort|quick\s*sort|bubble\s*sort|heap\s*sort|sorting|sắp\s*xếp/i.test(
      `${experience.topic} ${experience.title} ${scene.sceneId}`
    );
    if (isSortingTopic && !simulationSnapshot?.sortingData) {
      // Sorting told by motion: bars split into halves, then each bar
      // physically travels to its sorted slot (merge), then a sweep
      // confirms the ordered row. No big center text, short labels only.
      const isMerge = /merge/i.test(`${experience.topic} ${experience.title}`);
      const headerLabel =
        sceneIndex === 0
          ? isMerge ? "CHIA MẢNG THÀNH HAI NỬA" : "MẢNG CHƯA SẮP XẾP"
          : sceneIndex === 1
            ? isMerge ? "TRỘN: MỖI PHẦN TỬ VỀ ĐÚNG CHỖ" : "ĐỔI CHỖ VỀ ĐÚNG THỨ TỰ"
            : "ĐÃ SẮP XẾP TĂNG DẦN";
      const lbl = drawText(fontMono, headerLabel, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: Math.max(12, labelSize - 1),
        fontcolor: sceneIndex >= 2 ? "0x34d399" : `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const vals = [38, 27, 43, 3, 9, 82, 10, 19];
      const sortedIdx = vals.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
      const slotOf = new Map(sortedIdx.map((orig, slot) => [orig, slot]));
      const bars = vals.length;
      const maxVal = Math.max(...vals);
      const gap = Math.max(10, Math.round(innerW * 0.028));
      const barW = Math.max(22, Math.floor((innerW - gap * (bars - 1)) / bars));
      const chartH = innerH - 56;
      const baseLineY = innerY + chartH + 14;
      const slotX = (slot: number) => innerX + slot * (barW + gap);

      // Split divider grows in scene 0, fades as merge completes.
      const midX = slotX(4) - Math.floor(gap / 2);
      if (sceneIndex === 0) {
        f.push(
          `drawbox=x=${midX}:y=${innerY + 6}:w=4:h='floor(${chartH}*min(1,t/(${dStr}*0.7)))':color=0xf59e0b@0.95:t=fill`
        );
      }

      for (let b = 0; b < bars; b++) {
        const val = vals[b]!;
        const bh = Math.max(26, Math.round(((chartH - 24) * val) / maxVal));
        const startX = slotX(b);
        const endX = slotX(slotOf.get(b)!);
        const by = baseLineY - bh;
        // Scene 0: halves drift apart. Scene 1: staggered travel to the
        // sorted slot with a lift arc. Scene 2: settled, sweep highlight.
        let xExpr: string;
        let yExpr: string = `${by}`;
        if (sceneIndex === 0) {
          const drift = b < 4 ? -Math.round(gap * 0.9) : Math.round(gap * 0.9);
          xExpr = `'${startX}+floor(${drift}*min(1,t/(${dStr}*0.8)))'`;
        } else if (sceneIndex === 1) {
          const t0 = (dur * 0.08 + b * dur * 0.07).toFixed(2);
          const span = (dur * 0.55).toFixed(2);
          const prog = `min(1,max(0,(t-${t0})/${span}))`;
          xExpr = `'${startX}+floor(${endX - startX}*${prog})'`;
          yExpr = `'${by}-floor(46*sin(3.14159*${prog}))'`;
        } else {
          xExpr = `${endX}`;
        }
        const col =
          sceneIndex >= 2
            ? "0x10b981@0.92"
            : b < 4
              ? `0x${theme.accent}@0.88`
              : `0x${theme.accentAlt}@0.88`;
        f.push(`drawbox=x=${xExpr}:y=${yExpr}:w=${barW}:h=${bh}:color=${col}:t=fill`);
        if (sceneIndex >= 2) {
          const t0 = (slotOf.get(b)! * dur / bars).toFixed(2);
          const t1 = ((slotOf.get(b)! + 1) * dur / bars).toFixed(2);
          f.push(
            `drawbox=x=${endX}:y=${by}:w=${barW}:h=${bh}:color=0xf59e0b@0.95:t=fill:enable='between(t,${t0},${t1})'`
          );
        }
        const valDt = drawText(fontMono, String(val), {
          x: sceneIndex === 1 ? `'${xExpr.slice(1, -1)}+(${barW}-text_w)/2'` : `${sceneIndex >= 2 ? endX : startX}+(${barW}-text_w)/2`,
          y: sceneIndex === 1 ? `'${yExpr.slice(1, -1)}-20'` : Math.max(innerY - 2, by - 20),
          fontsize: Math.max(13, Math.min(18, Math.round(barW * 0.4))),
          fontcolor: "0xf8fafc",
        });
        if (valDt) f.push(valDt);
      }
      f.push(`drawbox=x=${innerX}:y=${baseLineY + 4}:w=${innerW}:h=3:color=0x475569@0.9:t=fill`);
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
        // Bars grow into place staggered left-to-right so the sorting
        // state is told by motion even with a per-scene snapshot.
        const grow = `min(1,max(0.12,(t-${(b * stepDur * 0.6).toFixed(2)})/${(dur * 0.55).toFixed(2)}))`;
        f.push(`drawbox=x=${bx}:y='${baseLineY}-floor(${bh}*${grow})':w=${barW}:h='floor(${bh}*${grow})':color=${baseCol}:t=fill`);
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

      if (!sd.isFinalSorted && actHi > actLo) {
        const actX = innerX + actLo * (barW + gap) - 6;
        const actW = (actHi - actLo + 1) * (barW + gap) - gap + 12;
        f.push(
          `drawbox=x='${actX}+floor(10*sin(t*2.4))':y=${innerY}:w=${actW}:h=${chartH + 12}:color=0xf59e0b@0.8:t=3`
        );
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
