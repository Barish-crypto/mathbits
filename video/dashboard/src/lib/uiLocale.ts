/** UI language preference (VI/EN) — localStorage, shared across MathBits pages. */

export type UiLang = "vi" | "en";

export const UI_LANG_STORAGE_KEY = "mathbits.uiLang";
export const UI_LANG_EVENT = "mathbits:ui-lang";

export function normalizeUiLang(raw: unknown): UiLang {
  const s = String(raw || "")
    .trim()
    .toLowerCase();
  return s === "en" || s === "english" ? "en" : "vi";
}

export function readUiLang(): UiLang {
  if (typeof window === "undefined") return "vi";
  try {
    return normalizeUiLang(window.localStorage.getItem(UI_LANG_STORAGE_KEY));
  } catch {
    return "vi";
  }
}

export function writeUiLang(lang: UiLang): void {
  const next = normalizeUiLang(lang);
  try {
    window.localStorage.setItem(UI_LANG_STORAGE_KEY, next);
  } catch {
    /* ignore quota */
  }
  try {
    window.dispatchEvent(new CustomEvent(UI_LANG_EVENT, { detail: next }));
  } catch {
    /* ignore */
  }
}

export function localeTag(lang: UiLang): string {
  return lang === "en" ? "en-US" : "vi-VN";
}

type Dict = Record<string, { vi: string; en: string }>;

function t(dict: Dict, key: string, lang: UiLang): string {
  const row = dict[key];
  if (!row) return key;
  return row[lang] || row.vi || key;
}

const NAV: Dict = {
  home: { vi: "Trang chủ", en: "Home" },
  create: { vi: "Tạo video", en: "Create" },
  jobs: { vi: "Công việc", en: "Jobs" },
  knowledge: { vi: "Kiến thức", en: "Knowledge" },
  settings: { vi: "Cài đặt", en: "Settings" },
  createCta: { vi: "Tạo video", en: "Create video" },
  menu: { vi: "Menu", en: "Menu" },
  tagline: { vi: "1 bảng · 15–120s · TikTok", en: "1 board · 15–120s · TikTok" },
};

const HOME: Dict = {
  eyebrow: { vi: "MathBits · 1 bảng · 15–120s · TikTok", en: "MathBits · 1 board · 15–120s · TikTok" },
  title: { vi: "Chạy thuật toán thật → xuất reel", en: "Run real algorithms → export a reel" },
  blurb: {
    vi: "Một bảng + mô phỏng liên tục (state = f(t)). Merge Sort / Bubble Sort / Binary Search hoặc miền M4.2 (toán/lý/sinh…) khi topic khớp. MP4 nhạc epic music_only — không hook, không TTS, không caption.",
    en: "One board + continuous simulation (state = f(t)). Merge Sort / Bubble Sort / Binary Search or M4.2 domains (math/physics/bio…) when the topic matches. Epic music_only MP4 — no hook, no TTS, no captions.",
  },
  ctaCreate: { vi: "Tạo video mới", en: "Create new video" },
  ctaM43: { vi: "M4.3 Orchestrator", en: "M4.3 Orchestrator" },
  ctaSim: { vi: "Mô phỏng trên web", en: "Simulate on the web" },
  ctaJobs: { vi: "Công việc", en: "Jobs" },
  hudBadge: {
    vi: "Mới · Cyber-Lab Speed-Duel HUD: Binary Search O(log n) đấu trực tiếp O(n) trên 1M phần tử, tiếng Việt có dấu & chuyển động liên tục f(t).",
    en: "New · Cyber-Lab Speed-Duel HUD: live Binary Search O(log n) vs O(n) race on 1M items, full Vietnamese diacritics & continuous f(t) motion.",
  },
  m43Title: {
    vi: "M4.3 · Universal Topic-to-Video Orchestrator",
    en: "M4.3 · Universal Topic-to-Video Orchestrator",
  },
  m43Blurb: {
    vi: "Pipeline 16 giai đoạn khép kín: M3 Knowledge traceability (Nguồn → Luận điểm → Kịch bản → Timeline) + M4.2 Domain Plugins + giọng đọc/phụ đề đồng bộ + cổng kiểm duyệt M4.1.1 & SHA256.",
    en: "End-to-end 16-stage pipeline: M3 Knowledge traceability (Source → Claim → Script → Timeline) + M4.2 Domain Plugins + synchronized narration/subtitles + M4.1.1 QC gates & SHA256.",
  },
  m43Cta: { vi: "Mở bảng điều phối M4.3", en: "Open M4.3 Console" },
  stats: { vi: "Công việc: {done} xong · {run} đang chạy · {fail} lỗi", en: "Jobs: {done} done · {run} running · {fail} failed" },
  statsErr: { vi: "Không lấy được thống kê: {err}", en: "Stats unavailable: {err}" },
  pipeline: { vi: "Quy trình", en: "Pipeline" },
  p1: { vi: "Algorithm Engine — chạy thật, phát bước", en: "Algorithm Engine — real execution, emit steps" },
  p2: { vi: "Simulation — mô phỏng rời rạc · state = f(t)", en: "Simulation — discrete sim · state = f(t)" },
  p3: { vi: "Render — 1 bảng animate suốt clip", en: "Render — 1 board animates the whole clip" },
  p4: {
    vi: "Export — TikTok MP4 · 15–120s (mặc định ~22) · nhạc epic (music_only) · không hook",
    en: "Export — TikTok MP4 · 15–120s (default ~22) · epic bed (music_only) · no hook",
  },
  p5: {
    vi: "QA — completed = đạt chất lượng; qa_failed = xem được MP4, chưa pass gate",
    en: "QA — completed = quality pass; qa_failed = MP4 viewable, gates not passed",
  },
  topics: { vi: "Chủ đề theo môn (Create)", en: "Topics by subject (Create)" },
  domainsTitle: { vi: "M4.2 · Miền giáo dục", en: "M4.2 · Educational domains" },
  domainsBlurb: {
    vi: "Create nhận topic miền IMPLEMENTED: toán (hàm bậc hai), vật lý (ném xiên), sinh (DNA), hóa (H₂O), thiên văn (quỹ đạo), CS (neural). Audit A/B/C trên disk.",
    en: "Create accepts IMPLEMENTED domain topics: math (quadratic), physics (projectile), biology (DNA), chemistry (H₂O), astronomy (orbit), CS (neural). A/B/C audit on disk.",
  },
  domainsUnsupported: {
    vi: "Chưa hỗ trợ UI Create: engineering · geography · economics.",
    en: "Not in Create UI yet: engineering · geography · economics.",
  },
};

const JOBS: Dict = {
  title: { vi: "Danh sách video", en: "Video Jobs" },
  subtitle: { vi: "MathBits · 1 bảng · music_only · 15–120s", en: "MathBits · 1 board · music_only · 15–120s" },
  statusLegend: {
    vi: "completed = đạt chất lượng · qa_failed = vẫn xem được MP4 để kiểm tra, chưa tính video đạt chất lượng",
    en: "completed = quality pass · qa_failed = MP4 still viewable for inspection, not counted as quality-passed",
  },
  refresh: { vi: "làm mới {t}", en: "refresh {t}" },
  create: { vi: "Tạo job mới", en: "Create new job" },
  loading: { vi: "Đang tải…", en: "Loading…" },
  empty: { vi: "Chưa có job.", en: "No jobs yet." },
  emptyCta: { vi: "Tạo job đầu tiên", en: "Create your first job" },
  colId: { vi: "ID", en: "ID" },
  colTopic: { vi: "Chủ đề", en: "Topic" },
  colMode: { vi: "Chế độ", en: "Mode" },
  colLang: { vi: "Ngôn ngữ", en: "Language" },
  colStatus: { vi: "Trạng thái", en: "Status" },
  colCreated: { vi: "Tạo lúc", en: "Created" },
  colActions: { vi: "Thao tác", en: "Actions" },
  view: { vi: "Xem", en: "View" },
  asyncMark: { vi: " · nền", en: " · async" },
  banner: {
    vi: "{n} job đang chạy nền (visualize/render) — tự làm mới nhanh hơn.",
    en: "{n} job(s) running in the background (async visualize/render) — faster auto-refresh.",
  },
  detailTitle: { vi: "Trạng thái job", en: "Job status" },
  backJobs: { vi: "← Tất cả job", en: "← All jobs" },
  createAnother: { vi: "Tạo thêm", en: "Create another" },
  loadingDetail: { vi: "Đang tải job…", en: "Loading job…" },
  outputVideo: { vi: "Video xuất", en: "Output video" },
  qaFailedHint: {
    vi: "(QA không đạt — xem được MP4, chưa pass chất lượng)",
    en: "(QA failed — MP4 viewable, not a quality pass)",
  },
  qaFailedBanner: {
    vi: "QA không đạt (qa_failed) — vẫn có thể xem MP4 để kiểm tra; chưa tính là video đạt chất lượng.",
    en: "QA failed (qa_failed) — MP4 is still viewable for inspection; not counted as quality-passed.",
  },
  bannerPending: { vi: "Đang tải trạng thái job sau produce…", en: "Loading job status after produce…" },
  bannerInflight: {
    vi: "Pipeline đang chạy nền (status: {status}). Trang tự refresh mỗi 2.5s.",
    en: "Pipeline running in background (status: {status}). Page auto-refreshes every 2.5s.",
  },
  bannerFailed: {
    vi: "Produce kết thúc với status: {status} — xem log / video (nếu có) bên dưới.",
    en: "Produce ended with status: {status} — see log / video (if any) below.",
  },
  bannerSuccess: {
    vi: "Free 9-agent produce xong — xem video / agent log bên dưới.",
    en: "Free 9-agent produce done — see video / agent log below.",
  },
  noMp4: {
    vi: "Job {status} nhưng chưa có MP4 artifact (hasVideo/output_url trống) — không mount player giả.",
    en: "Job {status} but no MP4 artifact yet (hasVideo/output_url empty) — no fake player.",
  },
  autoRefresh: {
    vi: "Tự làm mới 2.5s · visualize/render nền",
    en: "Auto-refresh 2.5s · visualize/render in background",
  },
  foot: {
    vi: "Create → free-produce → 9-agent freeOnlyLive · algorithm topics = 1 bảng liên tục. Soft caps: docs/FREE_IMAGE_SOFT_CAPS.md",
    en: "Create → free-produce → 9-agent freeOnlyLive · algorithm topics = 1 continuous board. Soft caps: docs/FREE_IMAGE_SOFT_CAPS.md",
  },
};

const KNOWLEDGE: Dict = {
  eyebrow: { vi: "Algorithm Engine · Học tương tác", en: "Algorithm Engine · Interactive learn" },
  title: { vi: "Vũ trụ kiến thức", en: "Knowledge Universe" },
  blurb: {
    vi: "Chạy Algorithm Engine + Simulation thật (Merge Sort, Bubble Sort, Binary Search, Hash map, …) hoặc M4.2 domain viz (toán/lý/sinh…) khi topic khớp. Export TikTok: 1 bảng liên tục (f(t)), 15–120s (mặc định ~22), music_only — không hook / TTS / caption. Create lọc theo lớp 6–12. Xuất reel tại",
    en: "Run the real Algorithm Engine + Simulation (Merge Sort, Bubble Sort, Binary Search, Hash map, …) or M4.2 domain viz (math/physics/bio…) when the topic matches. TikTok export: 1 continuous board (f(t)), 15–120s (default ~22), music_only — no hook / TTS / captions. Create filters by grades 6–12. Export reels from",
  },
  createLink: { vi: "Tạo video", en: "Create" },
  product: { vi: "Sản phẩm", en: "Product" },
  taxonomy: { vi: "Miền taxonomy", en: "Taxonomy domains" },
  inventory: { vi: "Kho (A/B/C/E)", en: "Inventory (A/B/C/E)" },
  workflow: { vi: "Quy trình học", en: "Educational workflow" },
  placeholderQuery: {
    vi: "merge sort / bubble sort / binary search",
    en: "merge sort / bubble sort / binary search",
  },
  placeholderTarget: { vi: "mục tiêu", en: "target" },
  targetTitle: { vi: "Mục tiêu Binary Search", en: "Binary Search target" },
  runBusy: { vi: "Đang chạy…", en: "Running…" },
  runIdle: { vi: "Giải thích + mô phỏng", en: "Explain + simulate" },
  enginesHint: {
    vi: "Engine sẵn: algo-merge-sort, algo-bubble-sort, algo-binary-search. M4.2: server/src/domains (quadratic, projectile, DNA, …) — inventory C. Three.js preview = bước sau.",
    en: "Engines live: algo-merge-sort, algo-bubble-sort, algo-binary-search. M4.2: server/src/domains (quadratic, projectile, DNA, …) — inventory C. Three.js preview = next step.",
  },
  demoMerge: { vi: "Demo Merge Sort", en: "Merge Sort demo" },
  demoBubble: { vi: "Demo Bubble Sort", en: "Bubble Sort demo" },
  demoBinary: { vi: "Demo Binary Search", en: "Binary Search demo" },
  teacherLevel: { vi: "Cấp độ dạy", en: "Teacher level" },
  known: { vi: "Đã biết", en: "Known" },
  assumed: { vi: "Giả định", en: "Assumed" },
  simplified: { vi: "Đơn giản hóa", en: "Simplified" },
  outOfScope: { vi: "Ngoài phạm vi", en: "Out of scope" },
  videoCompat: { vi: "Chủ đề tương thích video", en: "Video compat topic" },
  execution: { vi: "Chạy deterministic", en: "Deterministic execution" },
  noEngine: { vi: "Chưa có engine cho object này.", en: "No execution engine for this object." },
  notImplemented: { vi: "Chưa làm", en: "Not implemented yet" },
  domainsTitle: { vi: "Miền kiến thức", en: "Knowledge domains" },
  domainsCount: { vi: "{n} miền kiến thức", en: "{n} knowledge domains" },
  objectsTitle: { vi: "Object kiến thức đã seed", en: "Seeded knowledge objects" },
  objectsFoot: {
    vi: "Xuất reel TikTok tại Create (1 bảng · music_only · 15–120s · không hook). Lab Teacher/Graph + M4.2 domain producers giữ cho học — không phải product home.",
    en: "Export TikTok reels from Create (1 board · music_only · 15–120s · no hook). Teacher/Graph labs + M4.2 domain producers stay for learning — not the product home.",
  },
};

const DASHBOARD: Dict = {
  title: { vi: "Bảng Ops", en: "Ops Dashboard" },
  blurb: {
    vi: "Quota / provider / sản lượng ngày. Product MathBits:",
    en: "Quota / providers / daily output. MathBits product:",
  },
  productLink: { vi: "Trang chủ Create/Jobs", en: "Home · Create · Jobs" },
  productMeta: {
    vi: "1 bảng · 15–120s · music_only · không hook",
    en: "1 board · 15–120s · music_only · no hook",
  },
  linkCreate: { vi: "Tạo video", en: "Create" },
  linkJobs: { vi: "Công việc", en: "Jobs" },
  statsErr: { vi: "Không lấy được thống kê: {err}", en: "Stats unavailable: {err}" },
  totalVideos: { vi: "Tổng video", en: "Total Videos" },
  inProgress: { vi: "Đang chạy", en: "In Progress" },
  completed: { vi: "Hoàn thành", en: "Completed" },
  failed: { vi: "Lỗi", en: "Failed" },
  freeProviders: { vi: "Nhà cung cấp miễn phí", en: "Free Providers" },
  boardUnavailable: { vi: "Không lấy được bảng provider: {err}", en: "Provider board unavailable: {err}" },
  costMode: { vi: "Chế độ chi phí", en: "Cost mode" },
  dailyRemaining: { vi: "Còn lại hôm nay", en: "Daily remaining" },
  spending: { vi: "Chi tiêu", en: "Spending" },
  paused: { vi: "Tạm dừng", en: "Paused" },
};

const SETTINGS: Dict = {
  title: { vi: "Cài đặt hệ thống", en: "System Settings" },
  tabFree: { vi: "Free MathBits", en: "Free MathBits" },
  tabBrand: { vi: "Thương hiệu", en: "Brand" },
  tabSystem: { vi: "Hệ thống", en: "System" },
  langTitle: { vi: "Ngôn ngữ giao diện", en: "UI language" },
  langHelp: {
    vi: "Đổi VI/EN trên toàn site (Trang chủ, Công việc, Kiến thức, Cài đặt, Tạo video). Không đổi lời thoại video — Create vẫn chọn ngôn ngữ content riêng.",
    en: "Switch VI/EN across the site (Home, Jobs, Knowledge, Settings, Create). Does not change video narration — Create still picks content language separately.",
  },
  brandTitle: { vi: "Thương hiệu mặc định", en: "Default brand" },
  brandHelp: {
    vi: "Create chỉ dùng brand + niche (MathBits: 1 bảng · music_only · không hook).",
    en: "Create only uses brand + niche (MathBits: 1 board · music_only · no hook).",
  },
  brandNoHook: {
    vi: "Reel thuật toán không dùng hook/template — chỉ brand + niche cho Create.",
    en: "Algorithm reels skip hook/template — Create only uses brand + niche.",
  },
  freeBoard: { vi: "Bảng sản xuất MathBits ($0 free)", en: "MathBits $0 free board" },
  imageOrder: { vi: "Thứ tự ảnh", en: "Image order" },
  musicChain: { vi: "Chuỗi nhạc epic (music_only · không voice)", en: "Epic music chain (music_only · no voice)" },
  musicChainSteps: {
    vi: "Pixabay local → Epidemic MCP → lavfi · khớp motion",
    en: "Pixabay local → Epidemic MCP → lavfi · motion sync",
  },
  epidemicReady: { vi: "Epidemic MCP sẵn sàng", en: "Epidemic MCP ready" },
  epidemicMissing: {
    vi: "Chưa có key Epidemic — dùng local music / lavfi",
    en: "No Epidemic key — using local music / lavfi",
  },
  epidemicDisabled: {
    vi: "Key có nhưng EPIDEMIC_MUSIC đang tắt — bỏ qua Epidemic",
    en: "Key present but EPIDEMIC_MUSIC is off — Epidemic skipped",
  },
  epidemicPreview: {
    vi: "HQ download cần subscription; đang cho phép LQ preview",
    en: "HQ download needs subscription; LQ preview allowed",
  },
  epidemicKeyFile: { vi: "File key (1 dòng)", en: "Key file (one line)" },
  epidemicDocs: { vi: "Lấy MCP API key", en: "Get MCP API key" },
  epidemicRefresh: { vi: "Làm mới nhạc", en: "Refresh music" },
  epidemicFallback: {
    vi: "Ưu tiên Pixabay epic trong data/music (khớp motion); Epidemic tùy chọn; rồi lavfi.",
    en: "Prefer Pixabay epic in data/music (motion-synced); optional Epidemic; then lavfi.",
  },
  preferPollinations: { vi: "Ưu tiên Pollinations (chuỗi ảnh)", en: "Prefer Pollinations (image chain)" },
  costMode: { vi: "Chế độ chi phí", en: "Cost mode" },
  dailyOutput: { vi: "Sản lượng ngày", en: "Daily output" },
  dailyRemaining: { vi: "Còn lại hôm nay", en: "Daily remaining" },
  spending: { vi: "Chi tiêu", en: "Spending" },
  paused: { vi: "Tạm dừng", en: "Paused" },
  yes: { vi: "có", en: "yes" },
  no: { vi: "không", en: "no" },
  boardUnavailable: { vi: "Không lấy được bảng trạng thái", en: "Status board unavailable" },
  colProvider: { vi: "Nhà cung cấp", en: "Provider" },
  colCaps: { vi: "Khả năng", en: "Caps" },
  colTier: { vi: "Bậc", en: "Tier" },
  colStatus: { vi: "Trạng thái", en: "Status" },
  colKey: { vi: "Key", en: "Key" },
  colQuota: { vi: "Quota còn", en: "Quota left" },
  colLast: { vi: "Lần OK / lỗi", en: "Last OK / error" },
  nearLimit: { vi: "ảnh gần hết hạn mức", en: "image near limit" },
  keyMissing: { vi: "thiếu", en: "missing" },
  keySetup: { vi: "Cài key an toàn", en: "Secure key setup" },
  keySetupHelp: {
    vi: "Dán key một lần. Dashboard không hiện lại secret đầy đủ — chỉ fingerprint. Provider trả phí bị từ chối khi cost mode = free_only. Epidemic MCP key nằm ở file riêng (ô nhạc epic), không qua form này.",
    en: "Paste a key once. Dashboard never shows the full secret again — only a fingerprint. Paid providers are rejected while cost mode is free_only. Epidemic MCP key lives in its own file (epic music card), not this form.",
  },
  baseUrl: { vi: "Base URL", en: "Base URL" },
  apiKey: { vi: "API key", en: "API key" },
  keyPlaceholder: { vi: "Sẽ không hiện lại", en: "Will not be displayed again" },
  saveKey: { vi: "Lưu key đã mã hóa", en: "Save encrypted key" },
  loading: { vi: "Đang tải…", en: "Loading..." },
  colName: { vi: "Tên", en: "Name" },
  colType: { vi: "Loại", en: "Type" },
  systemTitle: { vi: "Hệ thống / Tự động hàng ngày", en: "System / Daily auto" },
  saveBrand: { vi: "Lưu thương hiệu mặc định", en: "Save default brand" },
  createDefaultsTitle: {
    vi: "Cấu hình sản xuất MathBits (Create + M4.2)",
    en: "MathBits production profile (Create + M4.2)",
  },
  createDefaultsDuration: {
    vi: "Thời lượng thủ công: 15–120s (mặc định 22s) · music_only · không hook / TTS / caption",
    en: "Manual duration: 15–120s (default 22s) · music_only · no hook / TTS / captions",
  },
  createDefaultsCatalog: {
    vi: "Danh mục môn lớp 6–12: 0 EXPERIMENTAL · mọi chủ đề đều có bảng mô phỏng thực (không dùng ảnh stock).",
    en: "Grades 6–12 catalog: 0 EXPERIMENTAL · every topic renders a real visual board (no stock fallback).",
  },
  createDefaultsOpenCreate: { vi: "Mở trang Tạo video", en: "Open Create" },
  createDefaultsOpenJobs: { vi: "Xem Công việc", en: "View Jobs" },
  resetDayBtn: { vi: "Refresh ngày mới", en: "Reset new day" },
  resetDayTitle: {
    vi: "Đặt lại sản lượng hôm nay về 0, bỏ tạm dừng và xóa cooldown để tạo video mới",
    en: "Reset today's produced count to 0, clear pause & cooldowns to produce new videos",
  },
  resetDayDone: {
    vi: "Đã refresh ngày mới — sẵn sàng tạo video",
    en: "New day refreshed — ready to produce videos",
  },
};

const CREATE: Dict = {
  title: { vi: "Tạo video — xuất TikTok", en: "Create — TikTok export" },
  blurbLead: { vi: "Một ý (thuật toán hoặc môn khoa học) →", en: "One idea (algorithm or science subject) →" },
  blurbStrong: { vi: "1 bảng mô phỏng + nhạc epic", en: "1 board simulation + epic music" },
  blurbTail: { vi: ". Không hook / không TTS / không caption.", en: ". No hook / TTS / captions." },
  metaLine: {
    vi: "MathBits · 15–120s · music_only · lớp 6–12 ·",
    en: "MathBits · 15–120s · music_only · grades 6–12 ·",
  },
  metaSim: { vi: "Mô phỏng trên Kiến thức", en: "Simulate on Knowledge" },
  metaDomains: {
    vi: "Chọn môn bên dưới (algo + M4.2).",
    en: "Pick a subject below (algo + M4.2).",
  },
  topics: { vi: "Chọn môn / chủ đề", en: "Pick subject / topic" },
  subjects: { vi: "Môn học", en: "Subjects" },
  subjectsHelp: {
    vi: "Chọn lớp 6–12 trước — chỉ hiện chủ đề phù hợp. Engine thật: algorithm_viz hoặc domain_viz (kèm nhãn thử nghiệm nếu chưa đủ mature).",
    en: "Pick grade 6–12 first — only fitting topics show. Real engines: algorithm_viz or domain_viz (experimental badge when not fully mature).",
  },
  subjectAll: { vi: "Tất cả", en: "All" },
  gradeLabel: { vi: "Đối tượng — lớp", en: "Audience — grade" },
  gradeHelp: {
    vi: "MathBits nhắm học sinh phổ thông Việt Nam lớp 6 → 12.",
    en: "MathBits targets Vietnamese secondary students grades 6 → 12.",
  },
  gradeEmpty: {
    vi: "Không có chủ đề cho lớp này trong bộ lọc môn hiện tại.",
    en: "No topics for this grade under the current subject filter.",
  },
  engineAlgo: { vi: "bảng thuật toán", en: "algorithm board" },
  engineDomain: { vi: "bảng miền", en: "domain board" },
  brandNiche: { vi: "Thương hiệu & niche", en: "Brand & niche" },
  brandLoading: { vi: "Đang tải brand…", en: "Loading brand…" },
  brand: { vi: "Thương hiệu", en: "Brand" },
  niche: { vi: "Niche", en: "Niche" },
  nicheSamples: { vi: "Mẫu trong niche", en: "Samples in niche" },
  topic: { vi: "Chủ đề", en: "Topic" },
  topicOptional: { vi: "(tuỳ chọn)", en: "(optional)" },
  contentLang: { vi: "Ngôn ngữ nội dung", en: "Content language" },
  contentLangHelp: {
    vi: "Nhãn trên bảng theo mục này; giao diện site dùng nút VI/EN phía trên.",
    en: "Board labels follow this; UI language is the VI/EN switch above.",
  },
  duration: { vi: "Thời lượng", en: "Duration" },
  durationUnit: { vi: "giây", en: "sec" },
  durationPresets: { vi: "Gợi ý nhanh", en: "Quick presets" },
  durationHelp: {
    vi: "Nhập tay 15–120 giây (mặc định 22). Server clamp cùng khoảng; preset chỉ là phím tắt.",
    en: "Type 15–120 seconds (default 22). Server clamps the same range; presets are shortcuts only.",
  },
  dur20: { vi: "20s — hơi nhanh", en: "20s — a bit fast" },
  dur22: { vi: "22s — mặc định (dễ đọc)", en: "22s — default (readable)" },
  dur25: { vi: "25s — chậm nhất", en: "25s — slowest" },
  submitIdle: { vi: "Produce — 1 bảng + nhạc", en: "Produce — 1 board + music" },
  submitBusy: { vi: "Đang gửi job…", en: "Sending job…" },
  linkDash: { vi: "← Bảng điều khiển", en: "← Dashboard" },
  linkJobs: { vi: "Công việc", en: "Jobs" },
  linkSettings: { vi: "Cài đặt", en: "Settings" },
  progress1: { vi: "Gửi job cho server", en: "Submit job to server" },
  progress2: {
    vi: "Algorithm Engine chạy từng bước (Merge / Bubble / Binary…)",
    en: "Algorithm Engine emits steps (Merge / Bubble / Binary…)",
  },
  progress3: { vi: "Simulation f(t) trên 1 board", en: "Simulation f(t) on 1 board" },
  progress4: {
    vi: "Render continuous + nhạc epic → QA",
    en: "Continuous render + epic music → QA",
  },
  progress5: { vi: "Xong — mở trang Jobs", en: "Done — open Jobs" },
  progressFoot: {
    vi: "Accept timeout {sec}s · render nền thường 3–5 phút. Đã chờ {elapsed}s — nếu treo, mở /jobs.",
    en: "Accept timeout {sec}s · background render usually 3–5 min. Waited {elapsed}s — if stuck, open /jobs.",
  },
  redirectedTopic: {
    vi: "“{from}” đã có video — job sẽ dùng chủ đề khác trong niche.",
    en: "“{from}” already has a video — job will pick another topic in the niche.",
  },
  startWithTopic: {
    vi: "Gửi job async — 1 board sim + nhạc epic (thường 3–5 phút)…",
    en: "Submitting async job — 1 board sim + epic music (usually 3–5 min)…",
  },
  startNoTopic: {
    vi: "Chưa có topic — tự chọn niche rồi job async…",
    en: "No topic — auto-pick niche then async job…",
  },
  jobAcceptedAuto: {
    vi: "Đã nhận job — topic tự chọn: “{topic}” · đang chạy nền ({status})",
    en: "Job accepted — auto topic: “{topic}” · running in background ({status})",
  },
  jobAccepted: {
    vi: "Đã nhận job — đang chạy nền ({status}). Theo dõi trang job.",
    en: "Job accepted — running in background ({status}). Follow on the job page.",
  },
  linkM43: { vi: "M4.3 Orchestrator (16 bước · có TTS/phụ đề)", en: "M4.3 Orchestrator (16 stages · TTS/subs)" },
};

const M43: Dict = {
  eyebrow: {
    vi: "M4.3 · Topic-to-Video Orchestrator (16 giai đoạn)",
    en: "M4.3 · Topic-to-Video Orchestrator (16 stages)",
  },
  title: {
    vi: "Điều phối sản xuất video giáo dục theo bằng chứng",
    en: "Evidence-traced Educational Video Orchestrator",
  },
  blurb: {
    vi: "Kết nối thật M3 KnowledgeService + M4.2 Domain Plugins + giọng đọc/phụ đề đồng bộ + M4.1.1 QC & SHA256. Chỉ hiển thị số bước thật — không thanh % giả.",
    en: "Connects real M3 KnowledgeService + M4.2 Domain Plugins + synchronized audio/subtitles + M4.1.1 QC & SHA256. Real stage counts only — no fake progress %.",
  },
  refresh: { vi: "Làm mới", en: "Refresh" },
  createTitle: { vi: "Tạo job sản xuất mới", en: "Create Production Job" },
  topicPlaceholder: {
    vi: "Nhập chủ đề (VD: Hàm bậc hai y = x² - 2x - 3, Chuyển động ném xiên, Nhân đôi DNA)",
    en: "Topic (e.g. Quadratic function y = x² - 2x - 3, Projectile motion, DNA replication)",
  },
  createBtn: { vi: "Tạo & Chạy", en: "Create & Start" },
  busyBtn: { vi: "Đang xử lý…", en: "Working…" },
  presets: { vi: "Gợi ý thực nghiệm", en: "Experiment presets" },
  domainsTitle: { vi: "Năng lực miền (trung thực từ M4.2)", en: "Domain Capabilities (honest M4.2 status)" },
  jobsTitle: { vi: "Danh sách job ({n})", en: "Jobs ({n})" },
  emptyJobs: { vi: "Chưa có job M4.3 nào.", en: "No M4.3 jobs yet." },
  selectPrompt: {
    vi: "Chọn một job bên trái hoặc tạo job M4.3 mới ở trên.",
    en: "Select a job on the left or create a new M4.3 job above.",
  },
  stagesTitle: { vi: "16 giai đoạn pipeline", en: "Pipeline Stages (16)" },
  traceTitle: { vi: "Truy vết nguồn & bằng chứng (M3 Knowledge)", en: "Research & Evidence Traceability (M3)" },
  artifactsTitle: { vi: "Danh mục Artifact & SHA256 ({n})", en: "Artifact Manifest & SHA256 ({n})" },
  videoTitle: { vi: "Video MP4 đầu ra", en: "Final Video Artifact" },
  warningsTitle: {
    vi: "Cảnh báo, hạng mục NOT_VERIFIED & Giới hạn",
    en: "Warnings, NOT_VERIFIED & Limitations",
  },
};

export const uiCopy = {
  nav: (lang: UiLang, key: keyof typeof NAV) => t(NAV, key, lang),
  home: (lang: UiLang, key: keyof typeof HOME, vars?: Record<string, string | number>) =>
    fill(t(HOME, key, lang), vars),
  jobs: (lang: UiLang, key: keyof typeof JOBS, vars?: Record<string, string | number>) =>
    fill(t(JOBS, key, lang), vars),
  knowledge: (lang: UiLang, key: keyof typeof KNOWLEDGE, vars?: Record<string, string | number>) =>
    fill(t(KNOWLEDGE, key, lang), vars),
  settings: (lang: UiLang, key: keyof typeof SETTINGS) => t(SETTINGS, key, lang),
  create: (lang: UiLang, key: keyof typeof CREATE, vars?: Record<string, string | number>) =>
    fill(t(CREATE, key, lang), vars),
  dashboard: (lang: UiLang, key: keyof typeof DASHBOARD, vars?: Record<string, string | number>) =>
    fill(t(DASHBOARD, key, lang), vars),
  m43: (lang: UiLang, key: keyof typeof M43, vars?: Record<string, string | number>) =>
    fill(t(M43, key, lang), vars),
};

function fill(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, "g"), String(v)),
    template
  );
}

export function primaryNav(lang: UiLang): Array<{ href: string; label: string }> {
  return [
    { href: "/", label: uiCopy.nav(lang, "home") },
    { href: "/create", label: uiCopy.nav(lang, "create") },
    { href: "/jobs", label: uiCopy.nav(lang, "jobs") },
    { href: "/knowledge", label: uiCopy.nav(lang, "knowledge") },
    { href: "/settings", label: uiCopy.nav(lang, "settings") },
  ];
}
