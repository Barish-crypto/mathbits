import type { CenterpieceRenderContext, DomainCenterpieceRenderer } from "./types.js";

export const biologyCenterpieceRenderer: DomainCenterpieceRenderer = {
  id: "m89.centerpiece.biology",
  domainKind: "biology",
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
      fontBold,
      fontMono,
      drawText,
    } = r;
    const f: string[] = [];

    if (simulationSnapshot?.dnaState) {
      const dna = simulationSnapshot.dnaState;
      const lbl = drawText(fontMono, cp.dnaHeader, {
        x: innerX,
        y: stage.y + Math.round(stage.h * 0.045),
        fontsize: labelSize,
        fontcolor: `0x${theme.accent}`,
      });
      if (lbl) f.push(lbl);

      const baseColorMap: Record<string, string> = {
        A: "0xf59e0b",
        T: "0xf43f5e",
        U: "0xf43f5e",
        C: "0x38bdf8",
        G: "0x10b981",
      };

      const stageBotY = innerY + innerH - 22;

      if (dna.stage === "translation") {
        const count = Math.max(1, Math.min(4, dna.codons.length));
        const cardGap = 10;
        const cardW = Math.floor((innerW - cardGap * (count - 1)) / count);
        const codonY = innerY + 10;
        const codonH = Math.round((innerH - 46) * 0.44);
        const aaY = codonY + codonH + 22;
        const aaH = Math.round((innerH - 46) * 0.38);
        const stepDur = dur / count;

        for (let i = 0; i < count; i++) {
          const cx = innerX + i * (cardW + cardGap);
          const codon = dna.codons[i]!;
          const aa = dna.aminoAcids[i] ?? "?";
          const t0 = (i * stepDur).toFixed(2);
          const t1 = ((i + 1) * stepDur).toFixed(2);

          f.push(`drawbox=x=${cx}:y=${codonY}:w=${cardW}:h=${codonH}:color=0x0f172a@0.92:t=fill`);
          f.push(`drawbox=x=${cx}:y=${codonY}:w=${cardW}:h=${codonH}:color=0x38bdf8@0.75:t=2`);
          f.push(
            `drawbox=x=${cx - 2}:y=${codonY - 2}:w=${cardW + 4}:h=${codonH + 4}:color=0xf59e0b@0.98:t=3:enable='between(t,${t0},${t1})'`
          );
          const cDt = drawText(fontBold, codon, {
            x: `${cx}+(${cardW}-text_w)/2`,
            y: codonY + Math.round(codonH * 0.28),
            fontsize: Math.max(15, Math.round(codonH * 0.38)),
            fontcolor: "0x38bdf8",
          });
          if (cDt) f.push(cDt);

          const midX = cx + Math.floor(cardW / 2);
          f.push(`drawbox=x=${midX - 2}:y=${codonY + codonH + 2}:w=4:h=18:color=0x34d399@0.85:t=fill`);

          const isStop = aa.toUpperCase() === "STOP";
          const aaFill = isStop ? "0x4c0519@0.92" : "0x064e3b@0.92";
          const aaBorder = isStop ? "0xf43f5e@0.95" : "0x34d399@0.95";
          f.push(`drawbox=x=${cx}:y=${aaY}:w=${cardW}:h=${aaH}:color=${aaFill}:t=fill:enable='gte(t,${t0})'`);
          f.push(`drawbox=x=${cx}:y=${aaY}:w=${cardW}:h=${aaH}:color=${aaBorder}:t=2:enable='gte(t,${t0})'`);
          const aaShort = aa.replace("(Start)", "");
          const aDt = drawText(fontBold, aaShort, {
            x: `${cx}+(${cardW}-text_w)/2`,
            y: aaY + Math.round(aaH * 0.26),
            fontsize: Math.max(13, Math.round(aaH * 0.36)),
            fontcolor: isStop ? "0xfda4af" : "0x6ee7b7",
            enable: `gte(t,${t0})`,
          });
          if (aDt) f.push(aDt);
        }

        const scanW = Math.max(24, Math.round(innerW * 0.22));
        f.push(
          `drawbox=x='${innerX}+floor(${Math.max(1, innerW - scanW)}*mod(t*0.55,1))':y=${stageBotY - 2}:w=${scanW}:h=4:color=0xf59e0b@0.95:t=fill`
        );

        const footDt = drawText(
          fontMono,
          `mRNA: ${dna.codons.join("-")} -> ${dna.aminoAcids.join("-")}`,
          {
            x: innerX,
            y: stageBotY + 5,
            fontsize: Math.max(12, labelSize - 1),
            fontcolor: "0x34d399",
          }
        );
        if (footDt) f.push(footDt);
        return f;
      }

      const seq = dna.codingStrand.slice(0, 12);
      const comp = dna.complementaryStrand.slice(0, 12);
      const n = seq.length;
      const midY = innerY + Math.round((innerH - 32) * 0.48);
      const amp = Math.round((innerH - 42) * 0.34);
      const spacing = Math.floor(innerW / Math.max(1, n));
      const isFork = dna.stage === "fork";
      const splitIdx = isFork ? Math.min(n - 2, Math.max(3, dna.forkSplitIndex)) : n;

      for (let i = 0; i < n; i++) {
        const b1 = seq[i]!;
        const b2 = comp[i]!;
        const bx = innerX + Math.round((i + 0.5) * spacing);
        const phi = (i / Math.max(1, n - 1)) * Math.PI * 2.2;

        let yTop: number;
        let yBot: number;
        if (!isFork || i < splitIdx) {
          const offset = Math.round(Math.sin(phi) * amp);
          yTop = midY - Math.abs(offset) - 10;
          yBot = midY + Math.abs(offset) + 10;
          const hBondW = b1 === "G" || b1 === "C" ? 5 : 3;
          f.push(
            `drawbox=x=${bx - Math.floor(hBondW / 2)}:y=${yTop}:w=${hBondW}:h=${Math.max(4, yBot - yTop)}:color=0x94a3b8@0.55:t=fill`
          );
        } else {
          const frac = (i - splitIdx + 1) / Math.max(1, n - splitIdx);
          const forkGap = Math.round(amp * (0.55 + frac * 0.65));
          yTop = midY - forkGap;
          yBot = midY + forkGap;
          const tSynth = (((i - splitIdx) / Math.max(1, n - splitIdx)) * dur * 0.7).toFixed(2);
          f.push(
            `drawbox=x=${bx - 2}:y=${yTop + 14}:w=4:h=14:color=0x34d399@0.92:t=fill:enable='gte(t,${tSynth})'`
          );
          f.push(
            `drawbox=x=${bx - 2}:y=${yBot - 28}:w=4:h=14:color=0xf59e0b@0.92:t=fill:enable='gte(t,${tSynth})'`
          );
        }

        const c1 = baseColorMap[b1] ?? "0x10b981";
        const c2 = baseColorMap[b2] ?? "0x38bdf8";
        f.push(`drawbox=x=${bx - 7}:y=${yTop - 7}:w=14:h=14:color=${c1}@0.96:t=fill`);
        f.push(`drawbox=x=${bx - 7}:y=${yBot - 7}:w=14:h=14:color=${c2}@0.96:t=fill`);

        const tB1 = drawText(fontMono, b1, {
          x: bx - 4,
          y: yTop - 22,
          fontsize: 12,
          fontcolor: c1,
        });
        const tB2 = drawText(fontMono, b2, {
          x: bx - 4,
          y: yBot + 9,
          fontsize: 12,
          fontcolor: c2,
        });
        if (tB1) f.push(tB1);
        if (tB2) f.push(tB2);
      }

      if (isFork) {
        const forkX = innerX + Math.round(splitIdx * spacing);
        f.push(`drawbox=x=${forkX - 10}:y=${midY - 12}:w=20:h=24:color=0xf59e0b@0.95:t=fill`);
      }
      const scanW = Math.max(20, Math.round(innerW * 0.16));
      f.push(
        `drawbox=x='${innerX}+floor(${Math.max(1, innerW - scanW)}*mod(t*0.60,1))':y=${stageBotY - 2}:w=${scanW}:h=4:color=0x${theme.accentAlt}@0.95:t=fill`
      );

      const footText = isFork
        ? `Chạc ba tái bản 5'->3' | Helicase tách mạch | GC=${dna.gcContentPct.toFixed(1)}%`
        : `5'-${seq}-3' | A-T (2H) & C-G (3H) | GC=${dna.gcContentPct.toFixed(1)}%`;
      const footDt = drawText(fontMono, footText, {
        x: innerX,
        y: stageBotY + 5,
        fontsize: Math.max(12, labelSize - 1),
        fontcolor: "0x34d399",
      });
      if (footDt) f.push(footDt);
      return f;
    }

    // Header phải đúng cơ chế của chủ đề (ca dơi: "CẤU TRÚC PHÂN TỬ |
    // LIÊN KẾT ĐỘNG" hiện trên video echolocation). Chỉ chủ đề phân tử/
    // hóa học mới dùng header phân tử; còn lại header cơ chế sinh học.
    const topicProbe = `${r.experience.topic} ${r.experience.title}`.toLowerCase();
    const isEcholocation = /dơi|echolocation|siêu âm|sonar|bat/.test(topicProbe);
    const isMolecular = /phân tử|molecule|nguyên tử|atom|hóa học|chemistry|dna|protein|enzyme/.test(topicProbe);
    const header = theme.badgeKey === "chemistry" || isMolecular
      ? (theme.badgeKey === "chemistry" ? cp.chemistryHeader : cp.biologyHeader)
      : isEcholocation
        ? "ECHOLOCATION | PHÁT SÓNG → ECHO → KHOẢNG CÁCH"
        : "CƠ CHẾ SINH HỌC | QUAN SÁT & KIỂM CHỨNG";
    const lbl = drawText(fontMono, header, {
      x: innerX,
      y: stage.y + Math.round(stage.h * 0.045),
      fontsize: labelSize,
      fontcolor: `0x${theme.accent}`,
    });
    if (lbl) f.push(lbl);

    const cx = stage.x + Math.round(stage.w * 0.5);
    const cy = innerY + Math.round(innerH * 0.52);
    const rad = Math.round(Math.min(innerW, innerH) * 0.34);

    if (isEcholocation) {
      // Dơi (khối thân + cánh) phát sóng: vòng sóng lan dần theo thời
      // gian cảnh tới vật cản bên phải, hạt echo chạy ngược về.
      const batX = innerX + Math.round(innerW * 0.24);
      const batY = cy;
      f.push(`drawbox=x=${batX - 26}:y=${batY - 26}:w=52:h=52:color=0x634e96@0.98:t=fill`);
      f.push(`drawbox=x=${batX - 110}:y='${batY - 34}+floor(18*sin(2*PI*t*1.8))':w=84:h=20:color=0x47376e@0.95:t=fill`);
      f.push(`drawbox=x=${batX + 26}:y='${batY - 34}-floor(18*sin(2*PI*t*1.8))':w=84:h=20:color=0x47376e@0.95:t=fill`);
      f.push(`drawbox=x=${batX + 8}:y=${batY - 14}:w=12:h=12:color=0xffffff@0.98:t=fill`);
      const obsX = innerX + Math.round(innerW * 0.82);
      f.push(`drawbox=x=${obsX}:y=${innerY + 20}:w=18:h=${innerH - 40}:color=0x785432@0.95:t=fill`);
      for (let ring = 0; ring < 4; ring++) {
        const phase = (ring / 4).toFixed(2);
        f.push(
          `drawbox=x='${batX + 30}+floor(${Math.max(60, obsX - batX - 60)}*mod(t*0.45+${phase},1))':y=${batY - 44}:w=6:h=88:color=0x38bdf8@0.9:t=fill`
        );
        f.push(
          `drawbox=x='${obsX - 12}-floor(${Math.max(60, obsX - batX - 60)}*mod(t*0.45+${phase},1))':y=${batY + 30}:w=14:h=14:color=0x34d399@0.95:t=fill`
        );
      }
      const echoLbl = drawText(fontMono, "PHÁT SÓNG → CHẠM VẬT → ECHO VỀ", {
        x: innerX,
        y: innerY + innerH - 24,
        fontsize: labelSize,
        fontcolor: `0x${theme.accentAlt}`,
      });
      if (echoLbl) f.push(echoLbl);
      return f;
    }

    f.push(`drawbox=x=${cx - 18}:y=${cy - 18}:w=36:h=36:color=0x${theme.accent}@0.88:t=fill`);
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const nx = Math.round(cx + Math.cos(ang) * rad);
      const ny = Math.round(cy + Math.sin(ang) * rad);
      f.push(`drawbox=x=${nx - 10}:y=${ny - 10}:w=20:h=20:color=0x${theme.accentAlt}@0.85:t=fill`);
    }
    f.push(
      `drawbox=x='${cx}+floor(${rad}*cos(2*PI*t/${dStr}))-8':y='${cy}+floor(${rad}*sin(2*PI*t/${dStr}))-8':w=16:h=16:color=0xffffff@0.98:t=fill`
    );
    return f;
  },
};
