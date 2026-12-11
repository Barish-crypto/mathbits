/**
 * M4.3 Phase E — Script, Storyboard & Single Authoritative Timeline Engine.
 *
 * All components (narration, subtitles, domain visualization frames, video render, QC)
 * read from ONE authoritative M43AuthoritativeTimeline contract.
 * Prevents subtitle overflow, scene gaps/overlaps, and desynchronized visual states.
 */
import type { DomainId, DomainModel, DomainState, DomainTimeline } from "../domains/types.js";
import { srtToAssBottom } from "../rendering/m41Subtitles.js";
import type {
  M43AuthoritativeTimeline,
  M43ScientificClaim,
  M43SubtitleCue,
  M43TimelineScene,
} from "./types.js";

export interface M43VideoConcept {
  topic: string;
  domainId: DomainId;
  conceptId: string;
  language: string;
  targetAudience: string;
  targetDurationSec: number;
  learningObjectives: string[];
  visualMetaphor: string;
  assumptionsToDisclose: string[];
}

export interface M43ScriptSegment {
  segmentId: string;
  sceneId: string;
  purpose: M43TimelineScene["narrativePurpose"];
  text: string;
  claimIds: string[];
  targetDurationSec: number;
}

export interface M43EducationalScript {
  jobId: string;
  language: string;
  title: string;
  segments: M43ScriptSegment[];
  fullNarrationText: string;
  excludedClaimIds: string[];
}

export interface M43Storyboard {
  jobId: string;
  aspectRatio: "9:16" | "16:9";
  scenes: Array<{
    sceneId: string;
    index: number;
    purpose: M43TimelineScene["narrativePurpose"];
    durationSec: number;
    visualConcept: string;
    animationInstructions: string;
    cameraInstructions: string;
    transition: M43TimelineScene["transition"];
    claimIds: string[];
  }>;
}

const VIETNAMESE_DIACRITICS_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

function isEnglishLanguage(lang: string | undefined): boolean {
  return /^en\b/i.test(String(lang || "").trim());
}

export function buildM43VideoConcept(opts: {
  topic: string;
  domainId: DomainId;
  conceptId: string;
  model: DomainModel;
  language: string;
  targetAudience: string;
  targetDurationSec: number;
}): M43VideoConcept {
  const isEn = isEnglishLanguage(opts.language);
  const displayTitle =
    isEn && VIETNAMESE_DIACRITICS_RE.test(opts.model.title) ? opts.topic : opts.model.title;
  return {
    topic: opts.topic,
    domainId: opts.domainId,
    conceptId: opts.conceptId,
    language: opts.language,
    targetAudience: opts.targetAudience,
    targetDurationSec: opts.targetDurationSec,
    learningObjectives: isEn
      ? [
          `Understand the visual intuition and core model of ${displayTitle}.`,
          `Follow each state transition in exact scientific order.`,
          `Recognize the assumptions and scope of the illustrative model.`,
        ]
      : [
          `Hiểu trực quan bản chất và mô hình của ${opts.model.title}.`,
          `Theo dõi từng trạng thái biến thiên theo đúng trình tự khoa học.`,
          `Nhận biết rõ các giả định và giới hạn của mô hình minh họa.`,
        ],
    visualMetaphor: `Single deterministic scientific board (${opts.domainId}/${opts.conceptId}) with step-by-step highlighted invariants.`,
    assumptionsToDisclose: [...opts.model.assumptions],
  };
}

export function buildM43EducationalScript(opts: {
  jobId: string;
  concept: M43VideoConcept;
  model: DomainModel;
  claims: M43ScientificClaim[];
}): M43EducationalScript {
  const allowedClaims = opts.claims.filter((c) => !c.excludeFromNarration);
  const excludedClaimIds = opts.claims.filter((c) => c.excludeFromNarration).map((c) => c.claimId);
  const dur = opts.concept.targetDurationSec;
  const isEn = isEnglishLanguage(opts.concept.language);
  const displayTitle =
    isEn && VIETNAMESE_DIACRITICS_RE.test(opts.model.title) ? opts.concept.topic : opts.model.title;

  const sceneSpecs = selectSceneCopy(
    opts.concept.domainId,
    opts.concept.conceptId,
    opts.model,
    allowedClaims,
    opts.concept.language,
    opts.concept.topic
  );
  // Distribute exact targetDurationSec across 5 scenes without rounding drift
  const weights = [0.16, 0.22, 0.24, 0.22, 0.16];
  const durations: number[] = [];
  let acc = 0;
  for (let i = 0; i < sceneSpecs.length; i++) {
    if (i === sceneSpecs.length - 1) {
      durations.push(Number(Math.max(3, dur - acc).toFixed(2)));
    } else {
      const d = Number((dur * (weights[i] ?? 0.2)).toFixed(2));
      durations.push(d);
      acc += d;
    }
  }

  const segments: M43ScriptSegment[] = sceneSpecs.map((sp, i) => {
    const sceneId = `scene-${i + 1}`;
    return {
      segmentId: `seg-${sceneId}`,
      sceneId,
      purpose: sp.purpose,
      text: sp.text,
      claimIds: sp.claimIds,
      targetDurationSec: durations[i]!,
    };
  });

  return {
    jobId: opts.jobId,
    language: opts.concept.language,
    title: displayTitle,
    segments,
    fullNarrationText: segments.map((s) => s.text).join(" "),
    excludedClaimIds,
  };
}

function selectSceneCopy(
  domainId: DomainId,
  conceptId: string,
  model: DomainModel,
  claims: M43ScientificClaim[],
  language = "vi",
  topic = model.title
): Array<{ purpose: M43TimelineScene["narrativePurpose"]; text: string; claimIds: string[] }> {
  const c0 = claims[0]?.claimId ? [claims[0].claimId] : [];
  const c1 = claims[1]?.claimId ? [claims[1].claimId] : c0;
  const c2 = claims[2]?.claimId ? [claims[2].claimId] : c1;

  if (isEnglishLanguage(language)) {
    const titleEn = VIETNAMESE_DIACRITICS_RE.test(model.title) ? topic : model.title;
    if (domainId === "mathematics" && conceptId === "quadratic_function") {
      return [
        { purpose: "hook", text: "How can you read the full shape of a parabola straight from y equals x squared minus 2x minus 3?", claimIds: c0 },
        { purpose: "definition", text: "Because the leading coefficient a equals 1 is positive, the parabola opens upward around its axis of symmetry.", claimIds: c0 },
        { purpose: "mechanism", text: "At x equals 1, the first derivative reaches zero, giving the minimum vertex at 1 and minus 4.", claimIds: c1 },
        { purpose: "example", text: "With a positive discriminant of 16, the curve crosses the x axis cleanly at minus 1 and 3.", claimIds: c2 },
        { purpose: "summary", text: "The sign of a, the vertex coordinates, and the two roots completely define the quadratic graph.", claimIds: [...new Set([...c0, ...c1, ...c2])] },
      ];
    }
    if (domainId === "physics" && conceptId === "projectile_motion") {
      return [
        { purpose: "hook", text: "When you launch an object at an angle, why does its ideal trajectory always trace a parabola?", claimIds: c0 },
        { purpose: "definition", text: "Motion splits into two independent axes: constant horizontal velocity and constant vertical gravity.", claimIds: c0 },
        { purpose: "mechanism", text: "Downward acceleration of minus 9.81 meters per second squared slows vertical velocity to zero at the peak.", claimIds: c1 },
        { purpose: "example", text: "After the apex, the projectile accelerates symmetrically downward until it reaches maximum horizontal range.", claimIds: c1 },
        { purpose: "summary", text: "Remember this idealized model ignores air drag, which shortens and skews real-world trajectories.", claimIds: c2 },
      ];
    }
    if (domainId === "biology" && conceptId === "dna_replication") {
      return [
        { purpose: "hook", text: "Before every cell division, how does DNA copy its genetic blueprint with such precision?", claimIds: c0 },
        { purpose: "definition", text: "First, helicase breaks hydrogen bonds to unwind the double helix into a Y-shaped replication fork.", claimIds: c0 },
        { purpose: "mechanism", text: "Next, DNA polymerase builds complementary strands by pairing A with T and G with C.", claimIds: c1 },
        { purpose: "example", text: "One leading strand grows continuously, while the lagging strand forms short fragments sealed together.", claimIds: c1 },
        { purpose: "summary", text: "The result is two identical DNA molecules, each keeping one original and one newly synthesized strand.", claimIds: c2 },
      ];
    }
    const enClaim0 = claims[0]?.claimText && !VIETNAMESE_DIACRITICS_RE.test(claims[0].claimText) ? claims[0].claimText : null;
    const enClaim1 = claims[1]?.claimText && !VIETNAMESE_DIACRITICS_RE.test(claims[1].claimText) ? claims[1].claimText : null;
    return [
      {
        purpose: "hook",
        text: `Let us explore how ${titleEn} works visually, step by step.`,
        claimIds: c0,
      },
      {
        purpose: "definition",
        text: enClaim0 || `The ${titleEn} model sets up the initial state and key governing quantities.`,
        claimIds: c0,
      },
      {
        purpose: "mechanism",
        text: `As each step evolves, the system follows deterministic scientific rules verified on the visual board.`,
        claimIds: c1,
      },
      {
        purpose: "example",
        text: `Watch how the plotted elements respond in real time to reveal the structure behind ${titleEn}.`,
        claimIds: c1,
      },
      {
        purpose: "summary",
        text: enClaim1 || `In summary, ${titleEn} connects geometric intuition directly to the underlying theory.`,
        claimIds: c2,
      },
    ];
  }

  if (domainId === "mathematics" && conceptId === "quadratic_function") {
    return [
      {
        purpose: "hook",
        text: "Làm sao chỉ nhìn vào phương trình y bằng x bình trừ 2x trừ 3 mà đọc ngay hình dáng parabol?",
        claimIds: c0,
      },
      {
        purpose: "definition",
        text: "Vì hệ số a bằng 1 dương nên bề lõm parabol hướng lên trên và đối xứng qua trục thẳng đứng.",
        claimIds: c0,
      },
      {
        purpose: "mechanism",
        text: "Tại x bằng 1, đạo hàm bậc nhất bằng 0, tạo nên đỉnh cực tiểu I có tọa độ 1 và trừ 4.",
        claimIds: c1,
      },
      {
        purpose: "example",
        text: "Với biệt thức delta bằng 16 dương, đồ thị cắt trục hoành chính xác tại hai nghiệm x bằng trừ 1 và x bằng 3.",
        claimIds: c2,
      },
      {
        purpose: "summary",
        text: "Chỉ cần dấu của a, tọa độ đỉnh và hai giao điểm trục hoành, bạn đã nắm trọn đồ thị hàm bậc hai.",
        claimIds: [...new Set([...c0, ...c1, ...c2])],
      },
    ];
  }

  if (domainId === "physics" && conceptId === "projectile_motion") {
    return [
      {
        purpose: "hook",
        text: "Khi ném một vật xiên góc lên trời, vì sao quỹ đạo trong chân không luôn là một đường parabol?",
        claimIds: c0,
      },
      {
        purpose: "definition",
        text: "Chuyển động được tách thành hai phương độc lập: phương ngang đều với vận tốc vx không đổi và phương đứng chịu trọng lực.",
        claimIds: c0,
      },
      {
        purpose: "mechanism",
        text: "Gia tốc thẳng đứng luôn hướng xuống bằng trừ 9 phẩy 81 mét trên giây bình, kéo vận tốc vy giảm dần về 0 tại đỉnh.",
        claimIds: c1,
      },
      {
        purpose: "example",
        text: "Sau khi qua điểm cao nhất, vật tăng tốc đi xuống đối xứng và chạm đất ở tầm bay xa nhất của mô hình lý tưởng.",
        claimIds: c1,
      },
      {
        purpose: "summary",
        text: "Lưu ý mô hình bỏ qua sức cản không khí; ngoài thực tế lực cản làm quỹ đạo ngắn hơn và bất đối xứng.",
        claimIds: c2,
      },
    ];
  }

  if (domainId === "biology" && conceptId === "dna_replication") {
    return [
      {
        purpose: "hook",
        text: "Trước mỗi lần tế bào phân chia, làm thế nào phân tử ADN tự sao chép chính xác thông tin di truyền?",
        claimIds: c0,
      },
      {
        purpose: "definition",
        text: "Đầu tiên enzyme helicase cắt đứt các liên kết hydro, mở xoắn kép ADN thành chạc chữ Y.",
        claimIds: c0,
      },
      {
        purpose: "mechanism",
        text: "Tiếp theo ADN polymerase tổng hợp mạch mới theo nguyên tắc bổ sung: A ghép với T và G ghép với C.",
        claimIds: c1,
      },
      {
        purpose: "example",
        text: "Một mạch được tổng hợp liên tục, còn mạch kia tổng hợp gián đoạn từng đoạn ngắn rồi nối kín lại.",
        claimIds: c1,
      },
      {
        purpose: "summary",
        text: "Kết thúc quá trình, ta thu được hai phân tử ADN con giống nhau theo cơ chế bán bảo toàn như sơ đồ minh họa.",
        claimIds: c2,
      },
    ];
  }

  return [
    {
      purpose: "hook",
      text: `Cùng khám phá cơ chế hoạt động trực quan của ${model.title} từng bước một.`,
      claimIds: c0,
    },
    {
      purpose: "definition",
      text: claims[0]?.claimText || `Mô hình ${model.title} thiết lập trạng thái ban đầu và các đại lượng đặc trưng.`,
      claimIds: c0,
    },
    {
      purpose: "mechanism",
      text: `Khi thời gian tiến triển, hệ biến đổi liên tục theo các quy luật khoa học đã được kiểm chứng cục bộ.`,
      claimIds: c1,
    },
    {
      purpose: "example",
      text: `Quan sát sự thay đổi trên bảng mô phỏng để thấy rõ mối liên hệ giữa các trạng thái trung gian.`,
      claimIds: c1,
    },
    {
      purpose: "summary",
      text: claims[1]?.claimText || `Tóm lại, ${model.title} giúp kết nối trực giác hình học với bản chất khoa học.`,
      claimIds: c2,
    },
  ];
}

export function buildM43Storyboard(opts: {
  jobId: string;
  script: M43EducationalScript;
  aspectRatio: "9:16" | "16:9";
  domainId: DomainId;
  conceptId: string;
}): M43Storyboard {
  return {
    jobId: opts.jobId,
    aspectRatio: opts.aspectRatio,
    scenes: opts.script.segments.map((seg, i) => ({
      sceneId: seg.sceneId,
      index: i,
      purpose: seg.purpose,
      durationSec: seg.targetDurationSec,
      visualConcept: `${opts.domainId}:${opts.conceptId}:${seg.purpose}`,
      animationInstructions: `Advance deterministic ${opts.domainId}/${opts.conceptId} states smoothly across scene ${i + 1} without timer reset.`,
      cameraInstructions: "Locked orthographic scientific board framing (0 unintended drift).",
      transition: i === 0 ? "none" : "cut",
      claimIds: [...seg.claimIds],
    })),
  };
}

function splitCaptionLines(text: string, maxChars = 44): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const chunks: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += " " + w;
    } else {
      chunks.push(cur);
      cur = w;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/**
 * Build the SINGLE authoritative M4.3 timeline synchronizing script segments,
 * storyboard scenes, domain simulation states, and non-overlapping subtitle cues.
 */
export function buildAuthoritativeTimeline(opts: {
  jobId: string;
  language: string;
  fps: number;
  script: M43EducationalScript;
  storyboard: M43Storyboard;
  domainTimeline: DomainTimeline;
  actualDurationSec?: number;
}): M43AuthoritativeTimeline {
  const plannedTotal = opts.storyboard.scenes.reduce((a, s) => a + s.durationSec, 0);
  const totalDurationSec = Number(
    (opts.actualDurationSec && opts.actualDurationSec > 4 ? opts.actualDurationSec : plannedTotal).toFixed(2)
  );
  const scale = plannedTotal > 0 ? totalDurationSec / plannedTotal : 1;

  const states: DomainState[] = opts.domainTimeline.states;
  const stateDur = opts.domainTimeline.durationSec || totalDurationSec;

  const scenes: M43TimelineScene[] = [];
  const allCues: M43SubtitleCue[] = [];
  let cursor = 0;

  for (let i = 0; i < opts.storyboard.scenes.length; i++) {
    const sb = opts.storyboard.scenes[i]!;
    const seg = opts.script.segments[i]!;
    const startSec = Number(cursor.toFixed(2));
    const endSec =
      i === opts.storyboard.scenes.length - 1
        ? totalDurationSec
        : Number(Math.min(totalDurationSec, cursor + sb.durationSec * scale).toFixed(2));
    const durationSec = Number(Math.max(0.5, endSec - startSec).toFixed(2));
    cursor = endSec;

    // Bind domain states proportionally inside this scene's window so visual state never outruns narration
    const fracStart = startSec / totalDurationSec;
    const fracEnd = endSec / totalDurationSec;
    const domainStateRefs = states
      .filter((st, idx) => {
        const stFrac = stateDur > 0 ? st.tSec / stateDur : idx / Math.max(1, states.length - 1);
        return stFrac >= fracStart - 0.001 && (i === opts.storyboard.scenes.length - 1 ? stFrac <= 1.001 : stFrac < fracEnd);
      })
      .map((st) => st.id);
    if (domainStateRefs.length === 0 && states.length > 0) {
      const nearestIdx = Math.min(states.length - 1, Math.floor(fracStart * states.length));
      domainStateRefs.push(states[nearestIdx]!.id);
    }

    // Build non-overlapping subtitle cues strictly inside [startSec, endSec]
    const chunks = splitCaptionLines(seg.text, 48);
    const sceneCues: M43SubtitleCue[] = [];
    if (chunks.length > 0) {
      const totalChars = chunks.reduce((a, c) => a + c.length, 0) || 1;
      const minGap = Math.min(0.25, durationSec / Math.max(1, chunks.length));
      let cueCursor = startSec;
      for (let k = 0; k < chunks.length; k++) {
        const remainingChunks = chunks.length - k;
        const maxStart = Math.max(startSec, endSec - remainingChunks * minGap);
        const cStart = Number(Math.min(cueCursor, maxStart).toFixed(2));
        const share = (chunks[k]!.length / totalChars) * durationSec;
        const rawEnd = k === chunks.length - 1 ? endSec : Math.min(endSec - (remainingChunks - 1) * minGap, cStart + share);
        const cEnd = Number(Math.min(endSec, Math.max(cStart + Math.min(minGap, endSec - cStart), rawEnd)).toFixed(2));
        cueCursor = cEnd;
        const cue: M43SubtitleCue = {
          cueId: `cue-${i + 1}-${k + 1}`,
          sceneId: sb.sceneId,
          startSec: cStart,
          endSec: cEnd,
          text: chunks[k]!,
        };
        sceneCues.push(cue);
        allCues.push(cue);
      }
    }

    scenes.push({
      sceneId: sb.sceneId,
      index: i,
      narrativePurpose: sb.purpose,
      startSec,
      endSec,
      durationSec,
      narrationText: seg.text,
      subtitleCues: sceneCues,
      visualConcept: sb.visualConcept,
      domainStateRefs,
      animationInstructions: sb.animationInstructions,
      cameraInstructions: sb.cameraInstructions,
      transition: sb.transition,
      evidenceClaimIds: [...sb.claimIds],
    });
  }

  return {
    version: "m4.3",
    jobId: opts.jobId,
    language: opts.language,
    totalDurationSec,
    fps: opts.fps,
    scenes,
    subtitles: allCues,
  };
}

export interface TimelineValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export function validateAuthoritativeTimeline(timeline: M43AuthoritativeTimeline): TimelineValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!timeline.scenes.length) {
    errors.push("Timeline has zero scenes.");
    return { ok: false, errors, warnings };
  }

  let prevEnd = 0;
  for (const s of timeline.scenes) {
    if (s.endSec <= s.startSec) {
      errors.push(`Scene ${s.sceneId} has non-positive duration (${s.startSec}..${s.endSec}).`);
    }
    if (Math.abs(s.startSec - prevEnd) > 0.06) {
      errors.push(`Timeline gap/overlap before ${s.sceneId}: prevEnd=${prevEnd}, start=${s.startSec}.`);
    }
    if (s.domainStateRefs.length === 0) {
      warnings.push(`Scene ${s.sceneId} has no bound domainStateRefs.`);
    }
    prevEnd = s.endSec;
  }

  if (Math.abs(prevEnd - timeline.totalDurationSec) > 0.1) {
    errors.push(`Last scene ends at ${prevEnd}s != totalDurationSec ${timeline.totalDurationSec}s.`);
  }

  let prevCueEnd = 0;
  for (const c of timeline.subtitles) {
    if (c.startSec < -0.001 || c.endSec <= c.startSec) {
      errors.push(`Invalid subtitle cue timing ${c.cueId}: ${c.startSec}..${c.endSec}.`);
    }
    if (c.endSec > timeline.totalDurationSec + 0.05) {
      errors.push(`Subtitle cue ${c.cueId} extends past video duration (${c.endSec}s > ${timeline.totalDurationSec}s).`);
    }
    if (c.startSec < prevCueEnd - 0.02) {
      errors.push(`Overlapping subtitle cues around ${c.cueId} (${c.startSec}s < ${prevCueEnd}s).`);
    }
    if (c.text.length > 72) {
      warnings.push(`Subtitle cue ${c.cueId} exceeds 72 chars (${c.text.length}).`);
    }
    prevCueEnd = c.endSec;
  }

  return { ok: errors.length === 0, errors, warnings };
}

function fmtSrtTime(sec: number): string {
  const s = Math.max(0, sec);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")},${String(
    Math.min(999, ms)
  ).padStart(3, "0")}`;
}

export function renderSubtitlesFromTimeline(timeline: M43AuthoritativeTimeline): {
  srt: string;
  ass: string;
} {
  const blocks = timeline.subtitles.map(
    (c, idx) => `${idx + 1}\n${fmtSrtTime(c.startSec)} --> ${fmtSrtTime(c.endSec)}\n${c.text}`
  );
  const srt = blocks.join("\n\n") + "\n";
  const ass = srtToAssBottom(srt);
  return { srt, ass };
}
