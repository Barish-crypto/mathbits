/**
 * Warning presentation for M8.11 jobs.
 *
 * Raw job.warnings is the full provenance/debug log and stays untouched.
 * This layer decides what a human actually needs to see: only items that
 * need action or affect quality, in plain Vietnamese, deduplicated.
 * Everything else (pipeline internals: P1 coverage, design-plan render
 * notes, storyboard adapter, eye path, packaging source, learner notes)
 * is debug info, hidden by default but still returned for inspection.
 */

export interface PresentedWarnings {
  /** Plain-language items the user should see (action / quality impact). */
  userWarnings: string[];
  /** Internal pipeline notes, hidden by default, kept for provenance. */
  debugWarnings: string[];
}

const INTERNAL_PATTERNS: RegExp[] = [
  /^P1_COVERAGE_LEGACY:/,
  /^DESIGN_PLAN(_RENDER|_STORYBOARD)?:/,
  /^PACKAGING_SOURCE:/,
  /^M8\.11 dynamic QA learner/,
  /Auto-repair lesson recorded/,
  /^Unified Verification/,
  /^QA repair kept/,
  /^QAReport/,
  /scene tách dùng lại model binding/,
  /storyboard directive/,
  /Đường mắt:/,
];

function isInternal(w: string): boolean {
  return INTERNAL_PATTERNS.some((re) => re.test(w));
}

/** Map a raw warning to a plain Vietnamese user line, or null if internal. */
function toUserLine(w: string): string | null {
  const credits = /SaaS credits low:\s*(\d+)\s+remaining/i.exec(w);
  if (credits) {
    return `Sắp hết lượt tạo video: còn ${credits[1]} lượt.`;
  }
  if (/^TOPIC_BRIEF(_DOWNGRADED)?:/.test(w) && /explainer_only|Ngoài curated/.test(w)) {
    return "Chủ đề này ngoài danh sách có sẵn nên video chỉ giải thích dựa trên dữ kiện đã kiểm chứng, không khẳng định số liệu ngoài bằng chứng.";
  }
  if (/create_voice_fallback|voice_track_missing|narration_track_missing/i.test(w)) {
    return "Video không có giọng đọc dùng được nên chỉ có nhạc nền.";
  }
  if (/music_track_missing|no_music_selected/i.test(w)) {
    return "Không chọn được nhạc nền có bản quyền, video chạy không nhạc.";
  }
  if (/TikTok Auto-Publish/i.test(w)) {
    return "Chưa đăng TikTok tự động; video vẫn tạo xong để bạn xem trước.";
  }
  if (/Grok Vision QA \[(high|critical)\]/i.test(w)) {
    return "Kiểm tra hình ảnh phát hiện vấn đề nghiêm trọng, xem chi tiết trong mục kỹ thuật.";
  }
  if (/Đường mắt tĩnh|EYE_PATH_STATIC/.test(w)) {
    return "Chuyển động dẫn mắt còn yếu ở video này.";
  }
  if (isInternal(w)) return null;
  // Unknown warnings: keep visible but strip raw internal codes prefix.
  return w.replace(/^[A-Z][A-Z0-9_]{2,}:\s*/, "");
}

export function presentWarnings(warnings: readonly string[]): PresentedWarnings {
  const userWarnings: string[] = [];
  const debugWarnings: string[] = [];
  const seenUser = new Set<string>();
  const seenDebug = new Set<string>();
  let subtitleRepairs = 0;

  for (const raw of warnings) {
    const w = String(raw || "").trim();
    if (!w) continue;
    if (/Subtitle auto-repair|subtitles were auto-repaired|Grok auto-repair subtitle/i.test(w)) {
      subtitleRepairs += 1;
      if (!seenDebug.has(w)) { seenDebug.add(w); debugWarnings.push(w); }
      continue;
    }
    const line = toUserLine(w);
    if (line === null) {
      if (!seenDebug.has(w)) { seenDebug.add(w); debugWarnings.push(w); }
      continue;
    }
    if (!seenUser.has(line)) { seenUser.add(line); userWarnings.push(line); }
  }
  if (subtitleRepairs > 0) {
    userWarnings.push(
      subtitleRepairs === 1
        ? "Phụ đề đã được tự sửa 1 chỗ cho dễ đọc."
        : `Phụ đề đã được tự sửa ${subtitleRepairs} chỗ cho dễ đọc.`,
    );
  }
  return { userWarnings, debugWarnings };
}

/** Attach presented warnings to a job object for API responses. */
export function withPresentedWarnings<T extends { warnings?: string[] }>(job: T): T & PresentedWarnings {
  const { userWarnings, debugWarnings } = presentWarnings(job.warnings ?? []);
  return { ...job, userWarnings, debugWarnings };
}
