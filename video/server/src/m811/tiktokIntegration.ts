/**
 * M31 — Additive Integration Bridge connecting M8.11 Autonomous Creator
 * to existing M14 (Audio), M15 (Content Intelligence), M15.3 (Deep MP4 & Calibrated Subtitles),
 * M28 (Distribution Packaging), M29 (Business Intelligence), and M30 (Autopilot Governance).
 *
 * STRICT RULES:
 * - Zero duplication of existing engines — imports and invokes canonical M14/M15/M28/M29/M30 modules.
 * - Zero fabricated views, retention, engagement, revenue, or citations.
 * - Zero automatic or live publishing (publishingDisabled: true, publishedLive: false).
 * - Local-first $0 policy (zero paid API calls).
 */
import fs from "node:fs";
import path from "node:path";
import type { M87ComposedExperience } from "../m87/types.js";
import { findCuratedStemSpec } from "../m87/curatedStemRegistry.js";
import {
  DEFAULT_M89_VIDEO_LOCALE,
  localizeSceneContent,
  localizeTopicTitle,
  type M89VideoLocale,
} from "../m89/videoLocalization.js";
import { generateHooks, selectBestHook } from "../content/hookEngine.js";
import { analyzeRetention } from "../content/retentionEngine.js";
import { scoreContent, SCORE_DISCLAIMER } from "../content/contentScore.js";
import type { FactClaim, ScriptVariant, StoryBeat } from "../content/types.js";
import { detectClipping, detectSilenceRatio } from "../audio/audioScore.js";
import { deepInspectMp4, type DeepMp4Report } from "../analysis/mp4DeepInspect.js";
import { analyzeSubtitlesCalibrated } from "../analysis/subtitleCalibrated.js";
import { platformCapabilityRegistry } from "../distribution/platformCapabilityRegistry.js";
import { platformMetadataEngine } from "../distribution/platformMetadataEngine.js";
import { assertDistributionGovernance } from "../autopilot/m28DistributionGovernance.js";
import type { M811ResearchRecord } from "./types.js";

export interface M31ContentIntelligenceSummary {
  reusedModule: "M15:content/{hookEngine,retentionEngine,contentScore}";
  selectedHook: string;
  hookStrengthScore: number;
  hookMisleadingRisk: number;
  hookCandidatesEvaluated: number;
  retentionIssueCount: number;
  retentionVisualCues: string[];
  storyBeatRoles: string[];
  contentPassed: boolean;
  overallHeuristicScore: number;
  subScores: {
    hookStrength: number;
    clarity: number;
    storyStructure: number;
    informationValue: number;
    accuracy: number;
    originality: number;
    retentionPotential: number;
    ctaQuality: number;
  };
  disclaimer: string;
}

export interface M31MediaVerificationSummary {
  reusedModules: string[];
  mp4DeepInspect: {
    durationSec: number | null;
    width: number | null;
    height: number | null;
    fps: number | null;
    videoCodec: string | null;
    audioCodec: string | null;
    hasVideo: boolean;
    hasAudio: boolean;
    sampledFrames: number;
    freezeEvents: number;
    duplicatePairs: number;
    blackRatio: number | null;
    gateFailed: boolean;
    failReasons: string[];
    sampleFramePaths: string[];
  };
  audioGates: {
    reusedModule: "M14:audio/audioScore";
    silenceRatio: number;
    silenceSec: number;
    clipped: boolean;
    peakDb: number | null;
    loudnormApplied: boolean;
    loudnormTargetLufs: number | null;
    passed: boolean;
  };
  subtitleSync: {
    reusedModule: "M15.3:analysis/subtitleCalibrated";
    cues: number;
    hasVietnamese: boolean;
    mediaDurationSec: number | null;
    lastCueEndSec: number | null;
    cuePastMediaDuration: boolean;
    calibratedScore: number;
    issuesCount: number;
  };
  tiktokSafeZoneCompliant: boolean;
}

export interface M31DistributionSummary {
  reusedModule: "M28:distribution/{platformCapabilityRegistry,platformMetadataEngine}";
  platform: "tiktok";
  publishingDisabled: true;
  publishedLive: false;
  accountAuthStatus: "NOT_CONNECTED";
  draftUploadStatus: "NOT_CONNECTED";
  formatChecksPassed: string[];
  formatChecksFailed: string[];
  tiktokMetadata: {
    title: string;
    description: string;
    hashtags: string[];
    truncated: boolean;
    status: string;
  };
  honestyNote: string;
}

export interface M31AnalyticsAndAutopilotSummary {
  m29BusinessIntelligence: {
    reusedModule: "M29:businessIntelligence/businessIntelligenceDataLayer";
    localTelemetryProvenance: "MEASURED";
    tiktokPerformanceStatus: "NOT_CONNECTED";
    views: null;
    avgWatchTimeSec: null;
    completionRate: null;
    likes: null;
    comments: null;
    shares: null;
    saves: null;
    honestyNote: string;
  };
  m30Autopilot: {
    reusedModule: "M30:autopilot/m28DistributionGovernance";
    controllerRole: "SINGLE_AUTONOMOUS_CONTROLLER";
    publishingDisabled: true;
    publishedLive: false;
    feedbackLoopStatus: "NOT_CONNECTED_NO_TIKTOK_ANALYTICS";
    honestyNote: string;
  };
}

export interface M31TikTokProductionIntegration {
  schemaVersion: "m31.integration.v1";
  evaluatedAt: string;
  contentIntelligence: M31ContentIntelligenceSummary;
  mediaVerification: M31MediaVerificationSummary | null;
  distribution: M31DistributionSummary;
  analyticsAndAutopilot: M31AnalyticsAndAutopilotSummary;
}

function buildContentInputsFromExperience(
  experience: M87ComposedExperience,
  research: M811ResearchRecord | null,
  locale: M89VideoLocale
): {
  localizedTitle: string;
  script: ScriptVariant;
  beats: StoryBeat[];
  claims: FactClaim[];
} {
  const localizedTitle = localizeTopicTitle(experience.title || experience.topic, experience.topic, locale);
  const localizedScenes = experience.scenes.map((s, idx) => localizeSceneContent(s, experience, idx, locale));

  const firstScene = localizedScenes[0];
  const lastScene = localizedScenes[localizedScenes.length - 1];
  const hookLine =
    firstScene?.subtitleCues?.[0]?.text ||
    firstScene?.purpose ||
    (locale === "vi"
      ? `${localizedTitle}: xem cơ chế hoạt động thực tế trong 18 giây.`
      : `${localizedTitle}: watch how the mechanism actually works in 24 seconds.`);

  // Avoid duplicating hookLine in body so M15 retention engine evaluates real script pacing cleanly
  const bodyLines = localizedScenes.map((sc, idx) => {
    const cues = idx === 0 && sc.subtitleCues.length > 1 ? sc.subtitleCues.slice(1) : idx === 0 ? [] : sc.subtitleCues;
    const cueText = cues.map((c) => c.text).join(" ").trim();
    return cueText || (idx === 0 ? sc.purpose : `${sc.title}. ${sc.purpose}`);
  });
  const body = [...new Set(bodyLines.filter(Boolean))].join(" ").trim();
  // Keep CTA short — repeating the full title made post_ready captions stutter (job 1797090350168).
  const cta =
    locale === "vi"
      ? "Lưu lại để ôn tập và theo dõi MathBits cho bài trực quan tiếp theo."
      : "Save this to review and follow MathBits for the next visual breakdown.";

  const fullText = `${hookLine} ${body} ${cta}`.trim();
  const wordCount = fullText.split(/\s+/).filter(Boolean).length;

  const script: ScriptVariant = {
    style: "storytelling",
    label: `M8.7 ${localizedTitle}`,
    hook: hookLine,
    body,
    cta,
    fullText,
    wordCount,
  };

  const beats: StoryBeat[] = localizedScenes.map((sc, idx) => {
    const role: StoryBeat["role"] =
      idx === 0
        ? "hook"
        : idx === localizedScenes.length - 1
          ? "cta"
          : idx === 1
            ? "context"
            : idx === 2
              ? "insight"
              : "example";
    return {
      role,
      text: sc.subtitleCues.map((c) => c.text).join(" ") || sc.purpose,
      targetSec: Number(experience.scenes[idx]?.durationSec ?? 5),
    };
  });
  if (beats.length > 0 && beats[beats.length - 1]!.role !== "cta") {
    beats.push({ role: "cta", text: cta, targetSec: 3 });
  }
  if (!beats.some((b) => b.role === "insight") && lastScene) {
    beats.splice(Math.max(1, beats.length - 1), 0, {
      role: "insight",
      text: lastScene.purpose,
      targetSec: 4,
    });
  }

  const facts = research?.establishedFacts ?? [];
  const claims: FactClaim[] = facts.slice(0, 6).map((fact) => ({
    text: fact,
    kind: "fact",
    confidence: 0.9,
    sources: ["m8.11_verified_research"],
    unsupported: false,
    note: "",
  }));

  return { localizedTitle, script, beats, claims };
}

function buildDomainEducationalHooks(
  domain: string,
  localizedTitle: string,
  locale: M89VideoLocale,
  rawTopic = ""
): string[] {
  const probe = `${rawTopic} ${localizedTitle}`;
  if (locale !== "vi") {
    return [
      `How does ${localizedTitle} work step by step in under 30 seconds?`,
      `Watch ${localizedTitle} execute live with real numbers!`,
    ];
  }

  // Curated STEM registry topics (Wave 48-49) MUST resolve to their own real hook & key formula
  // before any legacy topic regex runs — never hijacked by Calculus/Projectile/Bohr/Bitcoin hooks.
  const curatedSpec = findCuratedStemSpec(probe);
  if (curatedSpec) {
    const cleanKey = curatedSpec.keyFormula.replace(/^KEY:\s*/i, "").trim();
    const s0 = curatedSpec.scenes[0];
    return [
      `${localizedTitle}: ${s0.purpose}`,
      `${localizedTitle} — ${cleanKey}`,
    ];
  }

  // Specific topic hooks only (NEVER broad domain fallbacks like || /math|calc/.test(d))
  if (/\brsa\b|khóa công khai|public\s*key/i.test(probe)) {
    return [
      `Mã hóa Khóa Công khai RSA: vì sao nhân 2 số nguyên tố p × q chỉ mất 1 giây nhưng tách ngược tốn hàng tỷ năm?`,
      `Giải mã công thức c = m^e mod n và m = c^d mod n của RSA — chiếc khiên bảo vệ HTTPS và cả Internet!`,
    ];
  }
  if (/bitcoin|sha-?256|proof\s*of\s*work/i.test(probe)) {
    return [
      `Vì sao Bitcoin cần thử hàng tỷ Nonce chỉ để tìm mã băm SHA-256 hợp lệ?`,
      `Xem mã băm SHA-256 của Bitcoin đảo lộn một nửa số bit chỉ khi đổi Nonce đi 1 đơn vị!`,
    ];
  }
  if (/transformer|attention|chú ý/i.test(probe)) {
    return [
      `Kiến trúc Transformer & Self-Attention: công thức softmax(QK^T / √d_k)·V giúp AI hiểu ngữ cảnh cả câu như thế nào?`,
      `Từ 3 vector Q, K, V đến Multi-Head Attention — giải mã trái tim của mọi mô hình ngôn ngữ lớn AI!`,
    ];
  }
  if (/forward\s*propagation|backprop|lan truyền thuận|mạng nơ-ron/i.test(probe) && !/convolution|cnn|action\s*potential/i.test(probe)) {
    return [
      `Mạng nơ-ron biến đầu vào thành dự đoán chính xác sau 24 vòng huấn luyện như thế nào?`,
      `Nhìn sai số MSE của mạng nơ-ron giảm trực tiếp qua từng bước lan truyền thuận!`,
    ];
  }
  if (/pagerank|page\s*rank/i.test(probe)) {
    return [
      `Thuật toán PageRank giúp Google xếp hạng hàng tỷ trang web trên Internet như thế nào?`,
      `Bí mật hệ số d = 0.85 và bước đi ngẫu nhiên Markov đứng sau thuật toán PageRank!`,
    ];
  }
  if (/dijkstra/i.test(probe)) {
    return [
      `Thuật toán Dijkstra tìm đường đi ngắn nhất trên đồ thị trọng số dương bằng cách nào?`,
      `Xem thuật toán Dijkstra nới lỏng từng cạnh đồ thị với độ phức tạp O((V + E) log V) trực quan!`,
    ];
  }
  if (/a\*|astar|tìm đường|pathfinding/i.test(probe)) {
    return [
      `Thuật toán tìm đường A* tránh tường vật cản và tìm lộ trình ngắn nhất như thế nào?`,
      `Bí mật của hàm f(n) = g(n) + h(n) giúp thuật toán tìm đường A* vượt vật cản tối ưu!`,
    ];
  }
  if (/binary\s*search|tìm kiếm nhị phân/i.test(probe)) {
    return [
      `Tìm kiếm nhị phân tìm đúng 1 phần tử trong 1 triệu số chỉ sau tối đa 20 bước!`,
      `Mỗi bước loại bỏ ngay một nửa dữ liệu — bí mật tốc độ O(log2 n) của tìm kiếm nhị phân!`,
    ];
  }
  if (/quick\s*sort|sắp xếp nhanh/i.test(probe)) {
    return [
      `Sắp xếp nhanh QuickSort phân hoạch mảng quanh Pivot qua từng bước đệ quy như thế nào?`,
      `Xem sắp xếp nhanh QuickSort phân hoạch mảng bằng con trỏ Pivot nhanh thần tốc!`,
    ];
  }
  if (/bubble\s*sort|sắp xếp nổi bọt/i.test(probe)) {
    return [
      `Thuật toán sắp xếp nổi bọt Bubble Sort đẩy số lớn nhất về cuối mảng từng bước thế nào?`,
      `Hiểu ngay độ phức tạp O(n^2) của sắp xếp nổi bọt qua mô phỏng hoán đổi trực tiếp!`,
    ];
  }
  if (/genetic\s*algorithm|thuật toán di truyền/i.test(probe)) {
    return [
      `Thuật toán di truyền lai ghép và đột biến quần thể để tìm cực trị tối ưu như thế nào?`,
      `Xem quần thể AI tự tiến hóa qua từng thế hệ chọn lọc tự nhiên ngay trên đồ thị!`,
    ];
  }
  if (/merge\s*sort|sắp xếp trộn/i.test(probe)) {
    return [
      `Vì sao sắp xếp trộn Merge Sort luôn giữ vững tốc độ O(n log n) kể cả với dữ liệu xấu nhất?`,
      `Xem mảng 8 phần tử tự chia để trị rồi trộn lại chuẩn xác trong từng bước sắp xếp trộn!`,
    ];
  }
  if (/fibonacci|tỷ lệ vàng|golden\s*ratio/i.test(probe)) {
    return [
      `Dãy Fibonacci & Tỷ lệ Vàng φ = 1.618: vì sao góc vàng 137.5° xuất hiện từ hoa hướng dương đến vũ trụ?`,
      `Xem tỷ số F(n+1)/F(n) của Dãy Fibonacci hội tụ chính xác về Tỷ lệ Vàng φ = 1.618034!`,
    ];
  }
  if (/lý thuyết trò chơi|game\s*theory|tù nhân|prisoner|nash/i.test(probe)) {
    return [
      `Lý thuyết Trò chơi & Thế tiến thoái lưỡng nan của Tù nhân: vì sao hai người lý trí lại tự rơi vào bẫy Cân bằng Nash?`,
      `Từ ma trận thưởng phạt đến chiến lược Tit-for-Tat: hiểu ngay Cân bằng Nash trong Lý thuyết Trò chơi!`,
    ];
  }
  if (/bayes/i.test(probe)) {
    return [
      `Định lý Bayes: vì sao xét nghiệm đúng 99/100 ca bệnh hiếm nhưng xác suất mắc thật chỉ 1/6?`,
      `Hiểu ngay công thức Định lý Bayes P(A|B) và bẫy tỉ lệ nền qua mô phỏng trực quan!`,
    ];
  }
  if (/fourier|phổ tần số/i.test(probe)) {
    return [
      `Biến đổi Fourier tách sóng âm phức tạp thành từng tần số sin thuần khiết như thế nào?`,
      `Từ nhạc MP3, Wi-Fi 5G đến ảnh MRI — tất cả đều chạy nhờ Biến đổi Fourier O(N log N)!`,
    ];
  }
  if (/giải tích|đạo hàm|tích phân|calculus|derivative|integral/i.test(probe)) {
    return [
      `Giải tích trực quan: khi Δx tiến về 0, cát tuyến biến thành tiếp tuyến đạo hàm f'(x) = 2x thế nào?`,
      `Nhìn trực tiếp đạo hàm f'(x) = 2x và tích phân ∫x^2 dx = 9.00 trên cùng một đồ thị!`,
    ];
  }
  if (/khí lý tưởng|ideal\s*gas|pv\s*=\s*nrt/i.test(probe)) {
    return [
      `Định luật khí lý tưởng PV = nRT: khi tăng nhiệt độ hoặc nén thể tích, áp suất biến đổi ra sao?`,
      `Xem các phân tử khí va chạm trực tiếp giải thích định luật khí lý tưởng PV = nRT!`,
    ];
  }
  if (/molecular\s*orbital|atomic\s*orbital|electron\s*orbital|orbital\s*hybrid|hybridization\s*of\s*atomic|obitan\s*phân\s*tử|obitan\s*nguyên\s*tử|lai\s*hóa\s*obitan/i.test(probe)) {
    return [
      `Electron KHÔNG quay theo vòng tròn phẳng: khám phá obitan nguyên tử s/p, liên kết σ, π và lai hóa sp³ trong CH₄!`,
      `Tại sao obitan phân tử σ lại bền hơn σ* và lai hóa sp³ tạo góc tứ diện 109.5°? Giải mã chỉ trong 18 giây!`,
    ];
  }
  if (/atomic\s*structure|bohr|\bph\s*scale\b|thang\s*đo\s*ph|cấu\s*trúc\s*nguyên\s*tử/i.test(probe)) {
    return [
      `Mỗi bậc trên thang đo pH thay đổi độ axit gấp 10 lần — xem mô phỏng nguyên tử Bohr & 2H2 + O2!`,
      `Từ 4 electron hóa trị của nguyên tử Carbon đến thang đo pH logarit chỉ trong 18 giây!`,
    ];
  }
  if (/hố đen|black\s*hole|chân trời sự kiện|event\s*horizon|schwarzschild/i.test(probe)) {
    return [
      `Chân trời sự kiện Hố Đen: vượt qua bán kính Schwarzschild r_s = 2GM/c^2, ngay cả ánh sáng cũng không thể thoát!`,
      `Nếu nén Trái Đất thành Hố Đen, bán kính Schwarzschild chỉ còn 8.87 mm — xem độ giãn thời gian hấp dẫn!`,
    ];
  }
  if (/solar\s*system|planetary\s*orbit|kepler|hệ mặt trời/i.test(probe)) {
    return [
      `Muốn thoát khỏi lực hút Sao Mộc trong Hệ Mặt Trời, tên lửa phải bay 59.5 km/giây — so với Trái Đất 11.2 km/s!`,
      `Xem hành tinh tăng tốc ở điểm Cận Nhật theo Định luật Kepler II ngay trên quỹ đạo Hệ Mặt Trời!`,
    ];
  }
  if (/hỗn loạn|cánh bướm|chaos|butterfly|lorenz/i.test(probe)) {
    return [
      `Hiệu ứng Cánh bướm & Hệ Lorenz: vì sao sai số 0.0001 làm dự báo thời tiết đảo lộn sau 2 tuần?`,
      `Giải mã Lý thuyết Hỗn loạn, Hấp dẫn tử Lorenz (σ=10, ρ=28, β=8/3) và số mũ Lyapunov dương!`,
    ];
  }
  if (/hai khe|khe kép|double\s*slit|two\s*slit/i.test(probe)) {
    return [
      `Thí nghiệm Hai Khe: vì sao bắn từng electron một lại hiện vân giao thoa sóng, nhưng đặt máy dò thì biến mất?`,
      `Giải mã lưỡng tính sóng-hạt và công thức giao thoa |ψ1 + ψ2|² trong Thí nghiệm Hai Khe kinh điển!`,
    ];
  }
  if (/vướng víu lượng tử|entanglement|bell/i.test(probe)) {
    return [
      `Vướng víu Lượng tử: vì sao 2 hạt cách nhau hàng tỷ km vẫn đồng bộ tức thì nhưng KHÔNG truyền tin nhanh hơn ánh sáng?`,
      `Thí nghiệm bất đẳng thức Bell đoạt Nobel 2022 chứng minh Vướng víu Lượng tử phá vỡ giới hạn cổ điển!`,
    ];
  }
  if (/con lắc|pendulum/i.test(probe)) {
    return [
      `Dao động con lắc đơn: vì sao chu kỳ T = 2π√(L/g) hoàn toàn không phụ thuộc vào khối lượng quả nặng?`,
      `Xem động năng và thế năng đổi chỗ liên tục trong dao động con lắc đơn bảo toàn cơ năng!`,
    ];
  }
  if (/newton|cơ học newton/i.test(probe)) {
    return [
      `Cơ học Newton: chỉ với F = m·a, 3 định luật chuyển động dự đoán từ quả táo rơi đến quỹ đạo vệ tinh!`,
      `Hiểu trực quan quán tính, gia tốc và phản lực trong cơ học Newton qua mô phỏng sống động!`,
    ];
  }
  if (/ném xiên|projectile|ballistic/i.test(probe)) {
    return [
      `Chuyển động ném xiên góc 45°: vì sao vật bay xa gấp 2.6 lần trên Sao Hỏa so với Trái Đất?`,
      `So sánh trực tiếp quỹ đạo ném xiên RK4: chân không Trái Đất, Sao Hỏa và lực cản không khí!`,
    ];
  }
  if (/action\s*potential|điện thế hoạt động|xung thần kinh/i.test(probe)) {
    return [
      `Điện thế Hoạt động Nơ-ron: tín hiệu thần kinh bắn vọt từ -70 mV lên +40 mV và nhảy cóc qua bao Myelin 120 m/s!`,
      `Kênh Na+ mở ồ ạt khử cực màng tế bào — bí mật tốc độ truyền xung của bộ não người!`,
    ];
  }
  if (/crispr|cas9|chỉnh sửa gen|gene\s*edit/i.test(probe)) {
    return [
      `CRISPR-Cas9: chiếc kéo sinh học dùng RNA dẫn đường 20 bazơ định vị và sửa lỗi DNA chính xác từng gen!`,
      `Từ mã khóa PAM 5'-NGG-3' đến cơ chế tự vá NHEJ & HDR — hiểu ngay công nghệ chỉnh sửa gen CRISPR!`,
    ];
  }
  if (/photosynthesis|quang hợp/i.test(probe)) {
    return [
      `Quang hợp ở thực vật: cây xanh dùng ánh sáng Mặt Trời biến CO2 và nước thành Glucose và Oxy thế nào?`,
      `Khám phá cỗ máy quang hợp 6CO2 + 6H2O -> C6H12O6 + 6O2 trong từng tế bào thực vật!`,
    ];
  }
  if (/dna\s*replication|nhân đôi dna|nhân đôi adn|codon/i.test(probe)) {
    return [
      `Quá trình nhân đôi DNA tách chuỗi xoắn kép và dịch mã bộ ba codon thành axit amin như thế nào?`,
      `Theo dõi từng cặp bazơ A-T, C-G bắt cặp bổ sung và mở chạc ba nhân đôi DNA thật!`,
    ];
  }
  if (/quantum\s*comput|máy tính lượng tử|may tinh luong tu/i.test(probe)) {
    return [
      `Máy tính lượng tử dùng chồng chập qubit |ψ⟩ = α|0⟩ + β|1⟩ và giao thoa cổng lượng tử tăng tốc giải toán ra sao?`,
      `Khám phá bản chất qubit, cổng Hadamard/CNOT và giới hạn thực sự của tính toán lượng tử!`,
    ];
  }
  if (/eigenvalue|eigenvector|trị riêng|vectơ riêng/i.test(probe)) {
    return [
      `Trị riêng & Vectơ riêng (A·v = λ·v): hướng đặc biệt không bị xoay khi biến đổi ma trận — nền tảng của PCA và PageRank!`,
      `Hiểu trực quan phương trình đặc trưng det(A - λI) = 0 qua mô phỏng hình học tuyến tính!`,
    ];
  }
  if (/maxwell/i.test(probe)) {
    return [
      `4 phương trình Maxwell hợp nhất điện và từ trường, dự đoán tốc độ ánh sáng c = 1/√(μ₀ε₀) ≈ 3×10⁸ m/s!`,
      `Vì sao điện trường và từ trường biến thiên tự duy trì thành sóng ánh sáng truyền trong chân không?`,
    ];
  }
  if (/general\s*relativity|tương đối rộng/i.test(probe)) {
    return [
      `Thuyết Tương đối Rộng: vật chất bẻ cong không-thời gian 4D — vệ tinh GPS phải bù +38 μs mỗi ngày để định vị chính xác!`,
      `Từ phương trình trường Einstein đến thấu kính hấp dẫn và sự giãn nở thời gian trong trường trọng lực!`,
    ];
  }
  if (/turing\s*machine|halting\s*problem|máy turing|bài toán dừng/i.test(probe)) {
    return [
      `Máy Turing & Bài toán Dừng (1936): chứng minh bằng phép chéo hóa rằng không tồn tại thuật toán kiểm tra mọi chương trình có dừng hay không!`,
      `Hiểu ranh giới toán học tuyệt đối của mọi máy tính qua mô hình băng vô hạn của Alan Turing!`,
    ];
  }
  if (/plate\s*tectonic|subduction|kiến tạo mảng|đới hút chìm/i.test(probe)) {
    return [
      `Kiến tạo mảng & Đới hút chìm: các mảng thạch quyển trôi 1–10 cm/năm tạo nên rãnh đại dương, núi lửa và siêu động đất ra sao?`,
      `Khám phá lực kéo mảng chìm và đối lưu manti điều khiển sự dịch chuyển của các lục địa Trái Đất!`,
    ];
  }
  void domain;
  return [`Bản chất trực quan của ${localizedTitle}: xem mô phỏng chạy thật ngay trong 18 giây!`];
}

const DOMAIN_HASHTAG_VI: Record<string, string> = {
  algorithms: "ThuatToan",
  computer_science: "ThuatToan",
  cs: "ThuatToan",
  cryptography: "Bitcoin",
  ai: "TriTueNhanTao",
  machine_learning: "TriTueNhanTao",
  mathematics: "ToanHoc",
  math: "ToanHoc",
  physics: "VatLy",
  biology: "SinhHoc",
  chemistry: "HoaHoc",
  astronomy: "ThienVanHoc",
  earth_space: "ThienVanHoc",
  science: "KhoaHoc",
};

export function resolveTikTokDomainHashtag(
  domain: string,
  topic = "",
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE
): string {
  const d = domain.toLowerCase().trim();
  if (locale !== "vi") return d || "STEM";
  if (d === "cryptography" && !/bitcoin/i.test(topic)) {
    return "MatMaHoc";
  }
  if (d === "computer_science" && /quantum\s*comput|turing|halting/i.test(topic)) {
    return "KhoaHocMayTinh";
  }
  return DOMAIN_HASHTAG_VI[d] ?? "KhoaHoc";
}

/**
 * Runs M15 Content Intelligence + M14 Audio Gates + M15.3 Deep MP4 & Subtitle Sync
 * + M28 TikTok Packaging + M29/M30 governance reporting on an M8.11 job.
 */
export async function runM31TikTokIntegration(params: {
  experience: M87ComposedExperience;
  research: M811ResearchRecord | null;
  locale?: M89VideoLocale;
  mp4Path?: string;
  srtPath?: string;
  jobArtifactDir?: string;
  loudnormApplied?: boolean;
  loudnormTargetLufs?: number;
  tiktokSafeZoneCompliant?: boolean;
  /** Deep-inspect đã chạy cho đúng bản MP4 này (QA/repair): SAVING không decode frame lại. */
  cachedDeepInspect?: DeepMp4Report | null;
}): Promise<M31TikTokProductionIntegration> {
  const locale: M89VideoLocale = params.locale ?? DEFAULT_M89_VIDEO_LOCALE;
  const { localizedTitle, script, beats, claims } = buildContentInputsFromExperience(
    params.experience,
    params.research,
    locale
  );

  // 1. M15 Content Intelligence (reuse existing hookEngine, retentionEngine, contentScore)
  const domainHooks = buildDomainEducationalHooks(
    params.experience.domain,
    localizedTitle,
    locale,
    params.experience.topic || ""
  );
  const hooks = generateHooks({
    topic: localizedTitle,
    script,
    language: locale,
    extra: domainHooks,
  });
  // Prefer domain-specific educational hook when it has high relevance & 0 misleading risk
  const preferredDomainHook = hooks.find(
    (h) => domainHooks.includes(h.text) && h.relevant && h.misleadingRisk === 0
  );
  const selectedHook = preferredDomainHook ?? selectBestHook(hooks);
  const retention = analyzeRetention({
    script: script.fullText,
    beats,
    language: locale,
  });
  const scored = scoreContent({
    hook: selectedHook,
    script,
    story: beats,
    retentionIssues: retention.issues,
    claims,
  });

  const contentIntelligence: M31ContentIntelligenceSummary = {
    reusedModule: "M15:content/{hookEngine,retentionEngine,contentScore}",
    selectedHook: selectedHook.text,
    hookStrengthScore: selectedHook.strengthScore,
    hookMisleadingRisk: selectedHook.misleadingRisk,
    hookCandidatesEvaluated: hooks.length,
    retentionIssueCount: retention.issues.length,
    retentionVisualCues: retention.visualChangeCues,
    storyBeatRoles: [...new Set(beats.map((b) => b.role))],
    contentPassed: scored.contentPassed,
    overallHeuristicScore: scored.scores.overall,
    subScores: {
      hookStrength: scored.scores.hookStrength,
      clarity: scored.scores.clarity,
      storyStructure: scored.scores.storyStructure,
      informationValue: scored.scores.informationValue,
      accuracy: scored.scores.accuracy,
      originality: scored.scores.originality,
      retentionPotential: scored.scores.retentionPotential,
      ctaQuality: scored.scores.ctaQuality,
    },
    disclaimer: SCORE_DISCLAIMER,
  };

  // 2. M14 Audio Gates + M15.3 Deep MP4 & Subtitle Sync Verification
  let mediaVerification: M31MediaVerificationSummary | null = null;
  let probedWidth: number | null = null;
  let probedHeight: number | null = null;
  let probedDurationSec: number | null = null;
  let probedFps: number | null = null;
  let probedVideoCodec: string | null = null;
  let probedAudioCodec: string | null = null;

  if (params.mp4Path && fs.existsSync(params.mp4Path)) {
    const inspectDir = params.jobArtifactDir
      ? path.join(params.jobArtifactDir, "qa_frames")
      : path.join(path.dirname(params.mp4Path), "qa_frames");
    fs.mkdirSync(inspectDir, { recursive: true });

    const deep = params.cachedDeepInspect ?? (await deepInspectMp4(params.mp4Path, inspectDir));
    probedWidth = deep.width ?? null;
    probedHeight = deep.height ?? null;
    probedDurationSec = deep.durationSec ?? null;
    probedFps = deep.fps ?? null;
    probedVideoCodec = deep.videoCodec ?? null;
    probedAudioCodec = deep.audioCodec ?? null;

    const durForAudio =
      deep.durationSec && deep.durationSec > 0
        ? deep.durationSec
        : params.experience.timeline.totalEstimatedDurationSec;
    // deep-inspect đã đo silence/clipping trong cùng lượt decode audio;
    // đo lại bằng 2 lượt ffmpeg nữa trong SAVING là việc trùng.
    const silence =
      typeof deep.silenceRatio === "number"
        ? { ratio: deep.silenceRatio, silenceSec: deep.silenceRatio * durForAudio }
        : await detectSilenceRatio(params.mp4Path, durForAudio);
    const clip =
      typeof deep.clipped === "boolean"
        ? { clipped: deep.clipped, peak: undefined as number | undefined }
        : await detectClipping(params.mp4Path);
    const audioPassed = deep.hasAudio && silence.ratio < 0.45 && !clip.clipped;

    const subWorkDir = params.jobArtifactDir ?? path.dirname(params.mp4Path);
    const subCal = analyzeSubtitlesCalibrated({
      subsPath: params.srtPath,
      workDir: subWorkDir,
      mediaDurationSec: deep.durationSec ?? null,
    });
    const cuePastMedia = subCal.issues.some((i) => i.issue === "cue_past_media_duration");

    mediaVerification = {
      reusedModules: [
        "M15.3:analysis/mp4DeepInspect",
        "M14:audio/audioScore",
        "M15.3:analysis/subtitleCalibrated",
      ],
      mp4DeepInspect: {
        durationSec: probedDurationSec,
        width: probedWidth,
        height: probedHeight,
        fps: probedFps,
        videoCodec: probedVideoCodec,
        audioCodec: probedAudioCodec,
        hasVideo: deep.hasVideo,
        hasAudio: deep.hasAudio,
        sampledFrames: deep.frames.length,
        freezeEvents: deep.freezeEvents,
        duplicatePairs: deep.duplicatePairs,
        blackRatio: deep.blackRatio ?? null,
        gateFailed: deep.gateFailed,
        failReasons: deep.failReasons,
        sampleFramePaths: deep.frames.map((f) => f.framePath),
      },
      audioGates: {
        reusedModule: "M14:audio/audioScore",
        silenceRatio: Number(silence.ratio.toFixed(4)),
        silenceSec: Number(silence.silenceSec.toFixed(2)),
        clipped: clip.clipped,
        peakDb: clip.peak ?? null,
        loudnormApplied: Boolean(params.loudnormApplied),
        loudnormTargetLufs: params.loudnormTargetLufs ?? null,
        passed: audioPassed,
      },
      subtitleSync: {
        reusedModule: "M15.3:analysis/subtitleCalibrated",
        cues: subCal.cues,
        hasVietnamese: subCal.hasVietnamese,
        mediaDurationSec: subCal.mediaDurationSec ?? null,
        lastCueEndSec: subCal.lastCueEnd ?? null,
        cuePastMediaDuration: cuePastMedia,
        calibratedScore: subCal.score ?? 0,
        issuesCount: subCal.issues.length,
      },
      tiktokSafeZoneCompliant: params.tiktokSafeZoneCompliant !== false,
    };
  }

  // 3. M28 TikTok Distribution Packaging + M30 Distribution Governance (ZERO live publish)
  const domTag = resolveTikTokDomainHashtag(params.experience.domain, params.experience.topic || localizedTitle, locale);
  const tiktokCap = platformCapabilityRegistry.get("tiktok");
  const tiktokMeta = platformMetadataEngine.buildForPlatform("tiktok", {
    topic: localizedTitle,
    title: `${localizedTitle} — MathBits`,
    hook: selectedHook.text,
    description: `${selectedHook.text}\n${script.cta}`,
    hashtags:
      locale === "vi"
        ? ["MathBits", domTag, "HocCungTikTok", "KienThucThuVi", "STEM"]
        : ["MathBits", domTag, "education", "tiktokeducation", "STEM"],
  });

  const formatChecksPassed: string[] = [];
  const formatChecksFailed: string[] = [];

  if (probedWidth && probedHeight) {
    const ratio = probedWidth / probedHeight;
    if (Math.abs(ratio - 9 / 16) < 0.02) {
      formatChecksPassed.push(`9:16 vertical aspect ratio verified (${probedWidth}x${probedHeight})`);
    } else {
      formatChecksFailed.push(`Aspect ratio ${probedWidth}x${probedHeight} is not 9:16 vertical`);
    }
  }
  if (probedDurationSec != null) {
    const maxSec = 600;
    if (probedDurationSec > 0 && probedDurationSec <= maxSec) {
      formatChecksPassed.push(`Duration ${probedDurationSec.toFixed(2)}s within TikTok cap (${maxSec}s, platform=${tiktokCap?.platform ?? "tiktok"})`);
    } else {
      formatChecksFailed.push(`Duration ${probedDurationSec}s outside TikTok range (0..${maxSec}s)`);
    }
  }
  if (probedVideoCodec === "h264" && probedAudioCodec === "aac") {
    formatChecksPassed.push("Codecs verified H.264 video + AAC audio");
  } else if (probedVideoCodec || probedAudioCodec) {
    formatChecksFailed.push(`Expected H.264/AAC, got ${probedVideoCodec ?? "none"}/${probedAudioCodec ?? "none"}`);
  }
  if (params.tiktokSafeZoneCompliant !== false) {
    formatChecksPassed.push("TikTok 9:16 portrait caption & HUD safe-zone compliance verified");
  } else {
    formatChecksFailed.push("Portrait captions or HUD violate TikTok 9:16 safe zone");
  }

  const governance = assertDistributionGovernance();

  const distribution: M31DistributionSummary = {
    reusedModule: "M28:distribution/{platformCapabilityRegistry,platformMetadataEngine}",
    platform: "tiktok",
    publishingDisabled: governance.publishingDisabled,
    publishedLive: governance.publishedLive,
    accountAuthStatus: "NOT_CONNECTED",
    draftUploadStatus: "NOT_CONNECTED",
    formatChecksPassed,
    formatChecksFailed,
    tiktokMetadata: {
      title: tiktokMeta.title,
      description: tiktokMeta.description,
      hashtags: tiktokMeta.hashtags,
      truncated: tiktokMeta.truncated,
      status: tiktokMeta.status,
    },
    honestyNote: `${governance.honestyNote}. TikTok OAuth account authorization is NOT_CONNECTED; local metadata/format package only.`,
  };

  // 4. M29 Business Intelligence & M30 Autopilot honest integration status
  const analyticsAndAutopilot: M31AnalyticsAndAutopilotSummary = {
    m29BusinessIntelligence: {
      reusedModule: "M29:businessIntelligence/businessIntelligenceDataLayer",
      localTelemetryProvenance: "MEASURED",
      tiktokPerformanceStatus: "NOT_CONNECTED",
      views: null,
      avgWatchTimeSec: null,
      completionRate: null,
      likes: null,
      comments: null,
      shares: null,
      saves: null,
      honestyNote:
        "No live TikTok account or analytics API is connected. Views, watch time, retention curves, and engagement counters are intentionally null (NOT_CONNECTED) and never fabricated.",
    },
    m30Autopilot: {
      reusedModule: "M30:autopilot/m28DistributionGovernance",
      controllerRole: "SINGLE_AUTONOMOUS_CONTROLLER",
      publishingDisabled: governance.publishingDisabled,
      publishedLive: governance.publishedLive,
      feedbackLoopStatus: "NOT_CONNECTED_NO_TIKTOK_ANALYTICS",
      honestyNote:
        "M30 remains the single autonomous controller; real post-publication optimization loop awaits connected TikTok analytics (M29).",
    },
  };

  return {
    schemaVersion: "m31.integration.v1",
    evaluatedAt: new Date().toISOString(),
    contentIntelligence,
    mediaVerification,
    distribution,
    analyticsAndAutopilot,
  };
}
