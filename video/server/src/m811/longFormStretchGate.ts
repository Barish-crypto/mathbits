/**
 * Cổng chặn video dài kéo giãn (làn C audit, job băng nổi
 * m811_job_1797657993175_f57e29 + Vacuum m811_job_1797658541185_d4131d).
 *
 * Bệnh hai artifact (cả hai 90s/15 scene, có thoại): nội dung thật chỉ
 * ~40s, phần còn lại bị kéo giãn — scene 13 chạy 40→87s (47s) với một
 * câu payoff (băng nổi: đếm mật độ 0,917/1,000) hoặc 4 câu ngắn
 * (Vacuum: m triệt tiêu/a=g/Apollo), trước payoff là vòng lặp
 * "Kiểm chứng lại 1/2" xoay lại cùng 5 ý (băng nổi), caption vỡ cụm
 * ("Với mật độ" / "Của nước lỏng." / "Nên băng") và comment prompt
 * generic ("Chọn A hay B nhé", "Comment lựa chọn nhé").
 *
 * QA hiện tại chỉ bắt gián tiếp (POST_PACKAGE_COMMENT_PROMPT_MISSING_
 * TOPIC, BOTTOM_CAPTION_*; DURATION_FORMAT_MISMATCH chỉ khi không
 * thoại) — không mã nào gọi tên scene kéo giãn / đuôi payoff / mật độ
 * thoại / vòng lặp nội dung, nên repair không biết phải rút ngắn.
 * Module này là cổng độc lập (file mới, chưa nối vào qaReport.ts vì
 * file đó đang có làn khác sửa): integrator nối `blocked` vào
 * decision publishable + map issue sang QaIssue khi tích hợp.
 */

export interface LongFormStretchIssue {
  code:
    | "SCENE_DURATION_STRETCHED"
    | "PAYOFF_TAIL_STRETCHED"
    | "NARRATION_DENSITY_LOW"
    | "CONTENT_CYCLE_REPEATED"
    | "CAPTION_CUE_FRAGMENT"
    | "COMMENT_PROMPT_GENERIC";
  severity: "error";
  detail: string;
}

export interface LongFormStretchPlanShape {
  durationTargetSec: number;
  payoff: { text: string; atSec: number };
  captionPost?: { text: string } | null;
  scenes: Array<{
    sceneIndex: number;
    startSec: number;
    endSec: number;
    objective?: string;
    narration?: string;
    captionCues?: Array<{ text: string }>;
  }>;
}

/** Scene đơn lẻ dài hơn ngưỡng này là giữ khung, không phải nhịp kể. */
export const MAX_SCENE_SEC = 15;
/** Đuôi sau payoff dài hơn ngưỡng này mà ít scene/thoại thưa = kéo giãn. */
export const MAX_PAYOFF_TAIL_SEC = 25;
/** Thoại tiếng Việt tự nhiên ~2-3 từ/giây; dưới 1 từ/giây là đọc kéo. */
export const MIN_NARRATION_WORDS_PER_SEC = 1;

const words = (text: string): string[] =>
  text.trim().split(/\s+/).filter(Boolean);

const norm = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Bỏ tiền tố vai trò/vòng lặp để so lõi objective giữa các scene. */
function objectiveCore(objective: string): string {
  return norm(objective)
    .replace(/^kiem chung lai( \d+)?\s*/, "")
    .replace(
      /^(hieu lam thuong gap|mat cat|co che nhan qua|vi du cu the|con so co nguon|bien doi tiep theo|dieu kien quyet dinh|chuoi nhan qua|truong hop nguoc|moc so sanh|giai thich)\s*/,
      ""
    )
    .trim();
}

/**
 * Cue caption vỡ cụm: mở đầu bằng giới từ/liên từ phụ thuộc ("Với mật
 * độ", "Của nước lỏng.") hoặc cụm danh từ cụt kết thúc bằng từ nối,
 * hoặc mảnh 2 từ không động từ rõ ("Nên băng"). Cue trọn nghĩa ngắn
 * ("Băng thì nổi", "Chọn A hay B nhé") không bị bắt ở đây.
 */
export function isStretchedCaptionFragment(raw: string): boolean {
  const text = raw.trim();
  const n = norm(text);
  const w = words(n);
  if (w.length === 0) return false;
  if (/^(voi|cua|tren|duoi|trong|bang|theo|nho|vi|nen|ma|va|hay|thi|la)\b/.test(n) && w.length <= 4 && !/[?!]$/.test(text)) {
    // "Nên băng nổi" là mệnh đề; chỉ bắt khi thiếu vị ngữ hoàn chỉnh.
    if (!/\b(noi|chim|roi|tang|giam|bang|la)\b/.test(n) || w.length <= 2) return true;
    if (/^(voi|cua)\b/.test(n)) return true;
  }
  // Không bắt đuôi tren/duoi/trong: trùng mặt chữ danh từ (khoảng trống).
  if (/\b(cua|voi|va)$/.test(n)) return true;
  return false;
}

export function evaluateLongFormStretchGate(
  plan: LongFormStretchPlanShape
): { blocked: boolean; issues: LongFormStretchIssue[] } {
  const issues: LongFormStretchIssue[] = [];
  const push = (code: LongFormStretchIssue["code"], detail: string) =>
    issues.push({ code, severity: "error", detail });

  for (const scene of plan.scenes) {
    const span = scene.endSec - scene.startSec;
    if (span > MAX_SCENE_SEC) {
      push(
        "SCENE_DURATION_STRETCHED",
        `scene ${scene.sceneIndex} kéo ${scene.startSec}→${scene.endSec}s (${span.toFixed(1)}s > ${MAX_SCENE_SEC}s) — một ý không giữ khung ${span.toFixed(0)}s, phải tách scene ý mới hoặc rút ngắn video`
      );
    }
    const narration = (scene.narration ?? "").trim();
    if (narration && span >= 8) {
      const wps = words(narration).length / span;
      if (wps < MIN_NARRATION_WORDS_PER_SEC) {
        push(
          "NARRATION_DENSITY_LOW",
          `scene ${scene.sceneIndex} thoại ${words(narration).length} từ / ${span.toFixed(1)}s = ${wps.toFixed(2)} từ/s (< ${MIN_NARRATION_WORDS_PER_SEC}) — thoại bị kéo giãn lấp thời lượng`
        );
      }
    }
    for (const cue of scene.captionCues ?? []) {
      if (isStretchedCaptionFragment(cue.text)) {
        push(
          "CAPTION_CUE_FRAGMENT",
          `scene ${scene.sceneIndex} caption vỡ cụm "${cue.text.trim()}" — cue phải là cụm nghĩa đọc độc lập được`
        );
      }
    }
  }

  const tailSec = plan.durationTargetSec - plan.payoff.atSec;
  const tailScenes = plan.scenes.filter(
    (s) => s.endSec > plan.payoff.atSec + 0.01
  );
  const tailNarrationWords = tailScenes.reduce(
    (sum, s) => sum + words(s.narration ?? "").length,
    0
  );
  const tailSparse =
    tailScenes.length <= 3 ||
    (tailNarrationWords > 0 &&
      tailNarrationWords / Math.max(tailSec, 1) < MIN_NARRATION_WORDS_PER_SEC);
  if (tailSec > MAX_PAYOFF_TAIL_SEC && tailSparse) {
    push(
      "PAYOFF_TAIL_STRETCHED",
      `payoff tại ${plan.payoff.atSec}s nhưng video dài ${plan.durationTargetSec}s: đuôi ${tailSec.toFixed(1)}s chỉ ${tailScenes.length} scene — payoff lặp/giữ khung lấp ~${tailSec.toFixed(0)}s cuối, rút video về gần mốc payoff hoặc thêm nội dung thật sau payoff`
    );
  }

  const repeated = (label: string, values: string[]) => {
    const counts = new Map<string, number>();
    for (const v of values) {
      if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    for (const [value, count] of counts) {
      if (count >= 3) {
        push(
          "CONTENT_CYCLE_REPEATED",
          `${label} "${value}" lặp ${count} lần — vòng lặp kiểm chứng lại cùng một ý để lấp thời lượng, mỗi scene phải tiến triển ý mới`
        );
      }
    }
  };
  repeated(
    "objective",
    plan.scenes.map((s) => objectiveCore(s.objective ?? ""))
  );
  repeated(
    "câu thoại",
    plan.scenes.flatMap((s) =>
      (s.narration ?? "")
        .split(/[.!?]+/)
        .map((sentence) => norm(sentence))
        .filter((sentence) => words(sentence).length >= 4)
    )
  );
  repeated(
    "caption cue",
    plan.scenes.flatMap((s) =>
      (s.captionCues ?? []).map((c) => norm(c.text))
    )
  );

  const commentSurfaces = [
    ...plan.scenes.flatMap((s) =>
      (s.captionCues ?? []).map((c) => c.text)
    ),
    plan.captionPost?.text ?? "",
  ];
  for (const surface of commentSurfaces) {
    const n = norm(surface);
    if (
      /\bchon a hay b\b/.test(n) ||
      /\bcomment lua chon nhe\b/.test(n) ||
      /\bdung lai doan truoc\b/.test(n)
    ) {
      push(
        "COMMENT_PROMPT_GENERIC",
        `comment prompt generic "${surface.trim()}" — lựa chọn A/B không gọi tên đối tượng của chủ đề, người xem không biết comment gì`
      );
      break;
    }
  }

  return { blocked: issues.length > 0, issues };
}
