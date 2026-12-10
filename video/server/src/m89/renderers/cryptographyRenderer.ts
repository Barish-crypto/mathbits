import type { CenterpieceRenderContext, DomainCenterpieceRenderer } from "./types.js";

export const cryptographyCenterpieceRenderer: DomainCenterpieceRenderer = {
  id: "m89.centerpiece.cryptography",
  domainKind: "cryptography",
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
      totalScenes,
      modelOutputs,
      fontBold,
      fontMono,
      drawText,
    } = r;
    const f: string[] = [];

    const lbl = drawText(fontMono, cp.cryptographyHeader, {
      x: innerX,
      y: stage.y + Math.round(stage.h * 0.045),
      fontsize: labelSize,
      fontcolor: `0x${theme.accent}`,
    });
    if (lbl) f.push(lbl);

    const boxW = Math.round(innerW * 0.27);
    const boxH = Math.round(innerH * 0.42);
    const boxY = innerY + Math.round(innerH * 0.14);
    const gap = Math.round((innerW - boxW * 3) / 2);
    const labels = cp.cryptoStages;
    const activeBoxIdx = sceneIndex <= 1 ? 0 : sceneIndex <= 3 ? 1 : 2;

    for (let i = 0; i < 3; i++) {
      const bx = innerX + i * (boxW + gap);
      const isActive = i === activeBoxIdx;
      const fillCol = isActive ? "0x292524@0.96" : "0x1e293b@0.90";
      const borderCol = isActive
        ? (i === 2 ? "0x10b981@0.98" : `0x${theme.accent}@0.98`)
        : `0x${theme.accent}@0.45`;
      f.push(`drawbox=x=${bx}:y=${boxY}:w=${boxW}:h=${boxH}:color=${fillCol}:t=fill`);
      f.push(`drawbox=x=${bx}:y=${boxY}:w=${boxW}:h=${boxH}:color=${borderCol}:t=${isActive ? 3 : 2}`);
      const t = drawText(fontBold, labels[i]!, {
        x: `${bx}+(${boxW}-text_w)/2`,
        y: boxY + Math.round(boxH * 0.36),
        fontsize: Math.max(13, Math.round(boxH * 0.22)),
        fontcolor: isActive ? "0xffffff" : "0xcbd5e1",
      });
      if (t) f.push(t);
      if (i < 2) {
        f.push(
          `drawbox=x=${bx + boxW + 2}:y=${boxY + Math.round(boxH / 2) - 2}:w=${Math.max(6, gap - 4)}:h=4:color=0x${theme.accentAlt}@0.75:t=fill`
        );
      }
    }

    const pktW = Math.max(16, Math.round(boxW * 0.24));
    f.push(
      `drawbox=x='${innerX}+floor(${Math.max(1, innerW - pktW)}*mod(t*0.65,1))':y=${boxY + boxH + 12}:w=${pktW}:h=8:color=0x${theme.accent}@0.98:t=fill`
    );

    const realHash =
      typeof modelOutputs.doubleSha256 === "string" && modelOutputs.doubleSha256.length >= 16
        ? modelOutputs.doubleSha256
        : typeof modelOutputs.singleSha256 === "string" && modelOutputs.singleSha256.length >= 16
          ? modelOutputs.singleSha256
          : "";
    const realNonce = modelOutputs.nonce !== undefined ? String(modelOutputs.nonce) : "0";
    const realValid = modelOutputs.isValidBlock === true;
    const hashLine = realHash
      ? `N=${realNonce} | ${realHash.slice(0, 12)}...${realHash.slice(-6)} ${realValid ? cp.cryptoVerifiedSuffix : ""}`.trim()
      : `NONCE=${realNonce} | SHA-256 ${cp.cryptoVerifiedSuffix}`;
    const digest = drawText(fontMono, hashLine, {
      x: innerX,
      y: boxY + boxH + 28,
      fontsize: Math.max(12, labelSize - 1),
      fontcolor: realValid && sceneIndex === totalScenes - 1 ? "0x34d399" : `0x${theme.accentAlt}`,
    });
    if (digest) f.push(digest);
    return f;
  },
};
