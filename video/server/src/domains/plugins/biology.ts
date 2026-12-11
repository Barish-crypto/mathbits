import type {
  DomainModel,
  DomainPlugin,
  DomainSceneFrame,
  DomainState,
  DomainTimeline,
  DomainValidationResult,
} from "../types.js";

/** Conceptual DNA replication stages — not a molecular dynamics simulation. */
const STAGES = [
  { id: "helix", title: "DNA xoắn kép", note: "Hai mạch bổ sung A-T, C-G" },
  { id: "unwind", title: "Tháo xoắn", note: "Helicase (khái niệm) tách đôi" },
  { id: "primer", title: "Primer", note: "RNA primer khởi đầu tổng hợp" },
  { id: "synthesis", title: "Tổng hợp", note: "Polymerase thêm nucleotide" },
  { id: "two_helices", title: "Hai phân tử con", note: "Bán bảo toàn (semi-conservative)" },
] as const;

const PROTEIN_STAGES = [
  { id: "dna_gene", title: "1. Gen DNA trong nhân", note: "Mạch khuôn 3'→5' lưu mã di truyền" },
  { id: "transcription", title: "2. Phiên mã tạo mRNA", note: "RNA Polymerase tổng hợp mRNA: A→U, T→A, C→G, G→C" },
  { id: "mrna_export", title: "3. mRNA ra tế bào chất", note: "Mang bộ ba codon tới Ribosome" },
  { id: "translation", title: "4. Dịch mã tại Ribosome", note: "tRNA khớp codon: AUG(Met) - GCC(Ala) - UUC(Phe) - GAG(Glu)" },
  { id: "polypeptide", title: "5. Chuỗi Polypeptide → Protein", note: "Gặp codon kết thúc UAA, giải phóng chuỗi acid amin" },
] as const;

const CODON_TABLE: Array<{ dna: string; mrna: string; aa: string }> = [
  { dna: "TAC", mrna: "AUG", aa: "Met" },
  { dna: "CGG", mrna: "GCC", aa: "Ala" },
  { dna: "AAG", mrna: "UUC", aa: "Phe" },
  { dna: "CTC", mrna: "GAG", aa: "Glu" },
  { dna: "ATT", mrna: "UAA", aa: "STOP" },
];

export const biologyPlugin: DomainPlugin = {
  domainId: "biology",
  domainName: "Biology",
  supportedConcepts: ["dna_replication", "protein_synthesis", "photosynthesis", "cell_structure", "evolution", "ecosystem"],
  capability: "PARTIAL",
  conceptStatus: {
    dna_replication: "IMPLEMENTED",
    protein_synthesis: "PARTIAL",
    photosynthesis: "PARTIAL",
    cell_structure: "PARTIAL",
    evolution: "UNSUPPORTED",
    ecosystem: "UNSUPPORTED",
  },
  detectConcept(topic: string): string | null {
    const t = topic.toLowerCase();
    if (/photosynthesis|chloroplast|calvin|thylakoid|quang hợp|quang hop|lục lạp|luc lap|diếp lục|diệp lục|light-dependent|convert light energy/i.test(t)) {
      return "photosynthesis";
    }
    if (/protein|transcription|translation|ribosome|mrna|tổng hợp protein|tong hop protein|phiên mã|phien ma|dịch mã|dich ma|produces proteins/i.test(t)) {
      return "protein_synthesis";
    }
    if (/dna|nhan ban|nhân bản|replication|xoắn kép|xoan kep/i.test(t)) return "dna_replication";
    if (/cell|te bao|tế bào|organelle/i.test(t)) return "cell_structure";
    return null;
  },
  validateInput(): DomainValidationResult {
    return { ok: true, issues: [] };
  },
  buildModel(input: Record<string, unknown> = {}): DomainModel {
    const conceptId = this.detectConcept(String(input.topic || "")) || "dna_replication";
    if (conceptId === "photosynthesis") {
      return {
        domainId: "biology",
        conceptId: "photosynthesis",
        title: "Quang hợp: Biến đổi quang năng thành hóa năng trong lục lạp",
        assumptions: [
          "Phương trình tổng quát cân bằng: 6 CO₂ + 6 H₂O + năng lượng ánh sáng → C₆H₁₂O₆ + 6 O₂",
          "Pha sáng diễn ra tại màng thylakoid (tách nước giải phóng O₂, tạo ATP và NADPH)",
          "Chu trình Calvin (pha tối) diễn ra tại chất nền stroma (cố định CO₂ nhờ ATP + NADPH tạo đường G3P/glucose)",
          "Sơ đồ giảng dạy giản lược — không mô phỏng đầy đủ quang hô hấp C3/C4/CAM hay động học enzyme RuBisCO",
        ],
        units: { co2: "mol", h2o: "mol", o2: "mol", glucose: "mol" },
        parameters: { co2In: 6, h2oIn: 6, o2Out: 6, glucoseOut: 1, stageCount: 4 },
      };
    }
    if (conceptId === "protein_synthesis") {
      return {
        domainId: "biology",
        conceptId: "protein_synthesis",
        title: "Tổng hợp Protein trong tế bào (DNA → mRNA → Ribosome)",
        assumptions: [
          "Mô hình Học thuyết trung tâm (Central Dogma): DNA → phiên mã mRNA → dịch mã tại Ribosome → chuỗi Polypeptide",
          "Quy tắc bổ sung phiên mã: A→U, T→A, C→G, G→C; mã di truyền chuẩn AUG(Met)-GCC(Ala)-UUC(Phe)-GAG(Glu)-UAA(STOP)",
          "Sơ đồ khái niệm giản lược — bỏ qua cắt nối intron/exon ở sinh vật nhân thực và động lực gấp cuộn 3D bậc cao",
        ],
        units: { codons: "triplets", aminoAcids: "residues" },
        parameters: { stageCount: PROTEIN_STAGES.length, codonCount: CODON_TABLE.length, aminoAcidCount: 4 },
      };
    }
    if (conceptId === "cell_structure") {
      return {
        domainId: "biology",
        conceptId: "cell_structure",
        title: "Cấu trúc tế bào cơ bản (eukaryote giáo khoa)",
        assumptions: [
          "Sơ đồ 2D — không phân biệt mọi loại tế bào",
          "Chỉ vài bào quan chính: màng, nhân, ty thể, tế bào chất",
          "Không mô phỏng trao đổi chất động",
        ],
        units: {},
        parameters: { organelleCount: 4 },
      };
    }
    return {
      domainId: "biology",
      conceptId: "dna_replication",
      title: "Nhân bản DNA (mô hình khái niệm)",
      assumptions: [
        "Sơ đồ giáo khoa bán bảo toàn — không mô phỏng động lực phân tử",
        "Không mô tả Okazaki fragments chi tiết trên leading/lagging cùng lúc",
        "Base pairing A-T / C-G như quan hệ bổ sung tiêu chuẩn",
      ],
      units: {},
      parameters: { stageCount: STAGES.length },
    };
  },
  generateStates(model, opts?: { stepCount?: number }): DomainState[] {
    if (model.conceptId === "photosynthesis") {
      const stages = ["light_absorption", "thylakoid_photolysis", "calvin_cycle", "glucose_output"] as const;
      const n = Math.max(stages.length, opts?.stepCount ?? 12);
      return Array.from({ length: n }, (_, i) => {
        const u = i / Math.max(1, n - 1);
        const si = Math.min(stages.length - 1, Math.floor(u * stages.length));
        return {
          id: `bio-photo-${i}`,
          tSec: i,
          label: stages[si]!,
          data: { stageIndex: si, co2In: 6, h2oIn: 6, o2Out: 6, glucoseOut: 1, u },
        };
      });
    }
    if (model.conceptId === "protein_synthesis") {
      const n = Math.max(PROTEIN_STAGES.length, opts?.stepCount ?? 15);
      return Array.from({ length: n }, (_, i) => {
        const u = i / Math.max(1, n - 1);
        const si = Math.min(PROTEIN_STAGES.length - 1, Math.floor(u * PROTEIN_STAGES.length));
        const stage = PROTEIN_STAGES[si]!;
        const transcribedCodons = Math.min(CODON_TABLE.length, Math.floor(Math.min(1, u / 0.45) * CODON_TABLE.length));
        const translatedAa = u < 0.45 ? 0 : Math.min(4, Math.floor(((u - 0.45) / 0.45) * 4.5));
        return {
          id: `bio-prot-${i}`,
          tSec: i,
          label: stage.id,
          data: { stageIndex: si, transcribedCodons, translatedAa, u },
        };
      });
    }
    if (model.conceptId === "cell_structure") {
      const organs = ["membrane", "cytoplasm", "nucleus", "mitochondria"] as const;
      const n = Math.max(organs.length, opts?.stepCount ?? organs.length);
      return Array.from({ length: n }, (_, i) => ({
        id: `bio-cell-${organs[Math.min(i, organs.length - 1)]}`,
        tSec: i,
        label: organs[Math.min(i, organs.length - 1)]!,
        data: { focus: Math.min(i, organs.length - 1), organelleCount: organs.length },
      }));
    }
    const n = Math.max(STAGES.length, opts?.stepCount ?? STAGES.length);
    return Array.from({ length: n }, (_, i) => {
      const stage = STAGES[Math.min(i, STAGES.length - 1)]!;
      return {
        id: `bio-dna-${stage.id}`,
        tSec: i,
        label: stage.id,
        data: {
          stageIndex: Math.min(i, STAGES.length - 1),
          strandSeparation: Math.min(1, i / (STAGES.length - 1)),
          daughterCount: i >= STAGES.length - 1 ? 2 : 1,
        },
      };
    });
  },
  buildVisualization(model, states): DomainSceneFrame[] {
    if (model.conceptId === "photosynthesis") {
      const captions = [
        "1. Diệp lục tại màng Thylakoid hấp thụ photon ánh sáng",
        "2. Pha sáng: Tách H₂O giải phóng O₂, tổng hợp ATP & NADPH",
        "3. Chu trình Calvin (Stroma): Cố định 6 CO₂ nhờ ATP & NADPH",
        "4. Sản phẩm: C₆H₁₂O₆ (Glucose) + 6 O₂ — bảo toàn nguyên tử C, H, O",
      ];
      const stageLabels = [
        "Giai đoạn 1/4 · Hấp thụ ánh sáng",
        "Giai đoạn 2/4 · Pha sáng (Quang phân li H2O)",
        "Giai đoạn 3/4 · Chu trình Calvin (Stroma)",
        "Giai đoạn 4/4 · Tổng hợp Glucose & giải phóng O2",
      ];
      return states.map((s, idx) => {
        const si = Math.min(3, Math.max(0, Number(s.data.stageIndex) || 0));
        const u = states.length > 1 ? idx / (states.length - 1) : 0;
        const photonY = Math.round(525 + u * 110);
        const carrierX = Math.round(470 + u * 110);
        return {
          index: idx,
          stateId: s.id,
          title: "Quang hợp trong lục lạp",
          caption: captions[si] ?? captions[0]!,
          status: stageLabels[si] ?? stageLabels[0]!,
          simplificationNote: "Sơ đồ giản lược lục lạp (Thylakoid + Stroma) — chưa mô phỏng C4/CAM.",
          primitives: [
            { id: "chloroplast", kind: "panel", x: 90, y: 340, w: 900, h: 680, style: { stroke: "#10b981", fill: "#042016" }, text: "Lục lạp (Chloroplast)", a11y: "Chloroplast boundary" },
            { id: "thylakoid", kind: "panel", x: 130, y: 440, w: 340, h: 460, style: { stroke: "#34d399", fill: "#064e3b" }, text: "Thylakoid · Pha sáng", a11y: "Thylakoid light reactions" },
            { id: "calvin", kind: "panel", x: 570, y: 440, w: 380, h: 460, style: { stroke: "#a78bfa", fill: "#1e1b4b" }, text: "Stroma · Chu trình Calvin", a11y: "Stroma Calvin cycle" },
            { id: "photon", kind: "particle", x: 220, y: photonY, style: { r: 24, fill: "#facc15" }, text: "Photon" },
            { id: "h2o", kind: "particle", x: 220, y: 760, style: { r: 28, fill: "#38bdf8" }, text: "H2O" },
            ...(si >= 1
              ? [
                  { id: "o2", kind: "particle" as const, x: 370, y: 600, style: { r: 28, fill: "#22c55e" }, text: "O2" },
                  { id: "atp-flow", kind: "vector" as const, x: 470, y: 610, points: [{ x: 470, y: 610 }, { x: 570, y: 610 }], a11y: "ATP & NADPH transfer" },
                  { id: "atp-node", kind: "particle" as const, x: carrierX, y: 610, style: { r: 22, fill: "#f59e0b" }, text: "ATP" },
                ]
              : []),
            ...(si >= 2
              ? [
                  { id: "co2", kind: "particle" as const, x: 760, y: 580, style: { r: 28, fill: "#94a3b8" }, text: "6 CO2" },
                  { id: "calvin-flow", kind: "vector" as const, x: 760, y: 620, points: [{ x: 760, y: 620 }, { x: 760, y: 740 }], a11y: "Carbon fixation" },
                ]
              : []),
            ...(si >= 3
              ? [
                  { id: "glucose", kind: "particle" as const, x: 760, y: 780, style: { r: 34, fill: "#a855f7" }, text: "C6H12O6" },
                ]
              : []),
          ],
          equationLines: ["6 CO₂ + 6 H₂O + Ánh sáng → C₆H₁₂O₆ + 6 O₂", "Pha sáng (Thylakoid): ATP + NADPH + O₂", "Chu trình Calvin (Stroma): CO₂ → G3P/Glucose"],
          highlightEquationLine: Math.min(3, si + 1),
        };
      });
    }
    if (model.conceptId === "protein_synthesis") {
      return states.map((s, index) => {
        const si = Number(s.data.stageIndex);
        const stage = PROTEIN_STAGES[si]!;
        const aaCount = Number(s.data.translatedAa);
        return {
          index,
          stateId: s.id,
          title: stage.title,
          caption: stage.note,
          status: `Giai đoạn ${si + 1}/${PROTEIN_STAGES.length} · ${aaCount}/4 acid amin`,
          simplificationNote: "Sơ đồ Central Dogma giản lược — không mô phỏng cắt nối intron/exon chi tiết.",
          primitives: [
            { id: "dna", kind: "panel" as const, x: 120, y: 420, w: 840, h: 120, text: "DNA: TAC-CGG-AAG-CTC-ATT" },
            { id: "mrna", kind: "panel" as const, x: 120, y: 680, w: 840, h: 120, text: "mRNA: AUG-GCC-UUC-GAG-UAA" },
            { id: "ribosome", kind: "particle" as const, x: 540, y: 980, style: { r: 72 }, text: "Ribosome" },
            { id: "legend", kind: "legend" as const, x: 64, y: 110, text: "Tổng hợp Protein (Central Dogma)" },
          ],
          equationLines: [
            "DNA (3'→5'): TAC - CGG - AAG - CTC - ATT",
            "mRNA (5'→3'): AUG - GCC - UUC - GAG - UAA",
            "Polypeptide: Met - Ala - Phe - Glu - [STOP]",
          ],
          highlightEquationLine: Math.min(2, Math.floor(si / 2)),
        };
      });
    }
    if (model.conceptId === "cell_structure") {
      const labels = ["Màng tế bào", "Tế bào chất", "Nhân", "Ty thể"];
      return states.map((s, index) => {
        const focus = Number(s.data.focus);
        return {
          index,
          stateId: s.id,
          title: "Tế bào eukaryote (sơ đồ)",
          caption: `Nổi bật: ${labels[focus] || "bào quan"}`,
          status: labels[focus] || "",
          simplificationNote: "Sơ đồ giáo khoa 2D — không đủ mọi bào quan.",
          primitives: [
            {
              id: "membrane",
              kind: "orbit" as const,
              x: 540,
              y: 960,
              points: Array.from({ length: 36 }, (_, i) => {
                const th = (i / 36) * Math.PI * 2;
                return { x: 540 + 280 * Math.cos(th), y: 960 + 360 * Math.sin(th) };
              }),
              a11y: "Cell membrane",
            },
            {
              id: "nucleus",
              kind: "particle" as const,
              x: 540,
              y: 900,
              text: "Nhân",
              style: { r: focus === 2 ? 70 : 55, emphasis: focus === 2 },
            },
            {
              id: "mito",
              kind: "particle" as const,
              x: 700,
              y: 1100,
              text: "Ty thể",
              style: { r: focus === 3 ? 40 : 28, emphasis: focus === 3 },
            },
            {
              id: "legend",
              kind: "legend" as const,
              x: 48,
              y: 110,
              text: focus === 0 ? "Màng bao bọc" : focus === 1 ? "Tế bào chất" : labels[focus]!,
            },
          ],
          equationLines: ["Màng → bảo vệ / trao đổi", "Nhân → DNA", "Ty thể → năng lượng (ATP)", "Sơ đồ THCS"],
          highlightEquationLine: Math.min(3, focus),
        };
      });
    }
    return states.map((s, index) => {
      const si = Number(s.data.stageIndex);
      const stage = STAGES[si]!;
      const sep = Number(s.data.strandSeparation);
      const y0 = 520;
      const leftX = 420 - sep * 80;
      const rightX = 660 + sep * 80;
      const bases = ["A", "T", "G", "C", "A"];
      const complements = ["T", "A", "C", "G", "T"];
      const primitives = [
        {
          id: "legend",
          kind: "legend" as const,
          x: 64,
          y: 110,
          text: "DNA — mô hình khái niệm",
        },
        ...bases.map((b, i) => ({
          id: `L${i}`,
          kind: "label" as const,
          x: leftX,
          y: y0 + i * 70,
          text: b,
          style: { r: 22 },
        })),
        ...complements.map((b, i) => ({
          id: `R${i}`,
          kind: "label" as const,
          x: rightX,
          y: y0 + i * 70,
          text: b,
          style: { r: 22 },
        })),
        ...bases.map((_, i) => ({
          id: `bond${i}`,
          kind: "bond" as const,
          x: leftX,
          y: y0 + i * 70,
          points: [
            { x: leftX + 30, y: y0 + i * 70 },
            { x: rightX - 30, y: y0 + i * 70 },
          ],
          style: { opacity: 1 - sep * 0.7 },
        })),
      ];
      if (Number(s.data.daughterCount) >= 2) {
        primitives.push({
          id: "daughter",
          kind: "label",
          x: 540,
          y: 980,
          text: "2× DNA con",
          style: { r: 10 },
        });
      }
      return {
        index,
        stateId: s.id,
        title: stage.title,
        caption: stage.note,
        status: `Giai đoạn ${si + 1}/${STAGES.length}`,
        simplificationNote:
          "Đây là trực quan khái niệm — không phải mô phỏng thí nghiệm / MD.",
        primitives,
        equationLines: [
          "A ↔ T",
          "C ↔ G",
          "Semi-conservative replication",
          stage.title,
        ],
        highlightEquationLine: Math.min(4, si + 1),
      };
    });
  },
  buildTimeline(model, frames, durationSec): DomainTimeline {
    const states = this.generateStates(model, { stepCount: frames.length });
    const dur = Math.max(8, durationSec);
    return {
      durationSec: dur,
      states: states.map((s, i) => ({
        ...s,
        tSec: (i / Math.max(1, states.length - 1)) * dur,
      })),
      frames,
    };
  },
  validateScientificConsistency(model, states): DomainValidationResult {
    if (model.conceptId === "photosynthesis") {
      const issues = [];
      const co2 = Number(model.parameters.co2In);
      const h2o = Number(model.parameters.h2oIn);
      const o2 = Number(model.parameters.o2Out);
      const glu = Number(model.parameters.glucoseOut);
      // Stoichiometric conservation of C, H, O atoms: 6 CO2 + 6 H2O -> C6H12O6 + 6 O2
      if (co2 !== glu * 6 || h2o * 2 !== glu * 12 || co2 * 2 + h2o !== glu * 6 + o2 * 2) {
        issues.push({
          severity: "error" as const,
          code: "BIO_PHOTO_STOICH",
          message: `Photosynthesis stoichiometry unbalanced: ${co2} CO2 + ${h2o} H2O -> ${glu} C6H12O6 + ${o2} O2`,
        });
      }
      for (const s of states) {
        const si = Number(s.data.stageIndex);
        if (!(si >= 0 && si <= 3)) {
          issues.push({ severity: "error" as const, code: "BIO_PHOTO_STAGE", message: `Invalid stageIndex ${si}`, stateId: s.id });
        }
      }
      return { ok: issues.length === 0, issues };
    }
    if (model.conceptId === "protein_synthesis") {
      const issues = [];
      const transcribe = (dna: string) =>
        dna
          .split("")
          .map((ch) => (ch === "A" ? "U" : ch === "T" ? "A" : ch === "C" ? "G" : ch === "G" ? "C" : "?"))
          .join("");
      for (const row of CODON_TABLE) {
        if (transcribe(row.dna) !== row.mrna) {
          issues.push({
            severity: "error" as const,
            code: "BIO_TRANSCRIBE",
            message: `DNA ${row.dna} should transcribe to ${transcribe(row.dna)}, got ${row.mrna}`,
          });
        }
      }
      for (const s of states) {
        const aa = Number(s.data.translatedAa);
        if (!(aa >= 0 && aa <= 4)) {
          issues.push({ severity: "error" as const, code: "BIO_AA", message: `translatedAa out of bounds: ${aa}`, stateId: s.id });
        }
      }
      return { ok: issues.length === 0, issues };
    }
    if (model.conceptId === "cell_structure") {
      const issues = [];
      for (const s of states) {
        const f = Number(s.data.focus);
        if (!Number.isFinite(f) || f < 0 || f > 3) {
          issues.push({
            severity: "error" as const,
            code: "BIO_CELL_FOCUS",
            message: `bad focus ${f}`,
            stateId: s.id,
          });
        }
      }
      return { ok: issues.length === 0, issues };
    }
    const issues = [];
    for (const s of states) {
      const sep = Number(s.data.strandSeparation);
      if (!(sep >= 0 && sep <= 1)) {
        issues.push({
          severity: "error" as const,
          code: "BIO_SEP",
          message: "strandSeparation must be in [0,1]",
          stateId: s.id,
        });
      }
    }
    const last = states[states.length - 1];
    if (last && Number(last.data.daughterCount) !== 2) {
      issues.push({
        severity: "warning" as const,
        code: "BIO_DAUGHTER",
        message: "Final stage should show two daughter helices",
      });
    }
    return { ok: issues.filter((i) => i.severity === "error").length === 0, issues };
  },
};
