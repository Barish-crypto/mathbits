"use client";

/**
 * Lát cắt 7 — nhập chỉ số TikTok thủ công + bảng trung vị theo format.
 * Không cần credential TikTok, không đăng bài: số liệu lấy từ TikTok
 * Analytics rồi nhập tay theo mốc 24h/72h/7d. Khuyến nghị giữ/cắt/tăng
 * trọng số format chỉ xuất hiện khi đủ mẫu theo spec 14 ngày.
 */
import React, { useCallback, useEffect, useState } from "react";

type FormatId = "A" | "B" | "C";

interface Aggregate {
  format: FormatId;
  eligibleVideos: number;
  totalVideos: number;
  medianViews: number | null;
  medianCompletionRatePct: number | null;
  medianSaveSharePer1000: number | null;
  medianCommentsPer1000: number | null;
  medianFollowsPer1000: number | null;
}

interface Recommendation {
  decision: string;
  weights: Record<FormatId, number>;
  appliedWeights: Record<FormatId, number>;
  weightsEnabled: boolean;
  winner: FormatId | null;
  cut: FormatId[];
  reasons: string[];
  aggregates: Aggregate[];
}

const DECISION_LABEL: Record<string, string> = {
  insufficient_data: "Chưa đủ mẫu — giữ trọng số bằng nhau",
  insufficient_distribution: "Chưa đủ phân phối — chưa kết luận format",
  scale_winner: "Tăng tỉ lệ format thắng",
  keep_all: "Giữ cả ba format",
  cut_loser: "Giảm tỉ lệ format thua",
};

const inputCls =
  "w-full rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-500/60";
const labelCls = "block text-[11px] font-medium uppercase tracking-wider text-slate-400";

function num(value: number | null | undefined, suffix = ""): string {
  if (value === null || value === undefined) return "—";
  return `${Number(value.toFixed(1)).toLocaleString("vi-VN")}${suffix}`;
}

export function FormatMetricsPanel() {
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    jobId: "",
    videoId: "",
    format: "B" as FormatId,
    topic: "",
    publishedAt: "",
    checkpoint: "72h",
    views: "",
    completionRatePct: "",
    saves: "",
    shares: "",
    comments: "",
    follows: "",
  });

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/autonomous-creator/format-metrics", {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { recommendation?: Recommendation };
        error?: { message?: string };
      };
      if (!res.ok || !json.data?.recommendation) {
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      }
      setRecommendation(json.data.recommendation);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được chỉ số format");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const set = (key: keyof typeof form) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async () => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        format: form.format,
        checkpoint: form.checkpoint,
        publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : "",
        views: Number(form.views),
        saves: Number(form.saves || 0),
        shares: Number(form.shares || 0),
        comments: Number(form.comments || 0),
        follows: Number(form.follows || 0),
      };
      if (form.jobId.trim()) body.jobId = form.jobId.trim();
      if (form.videoId.trim()) body.videoId = form.videoId.trim();
      if (form.topic.trim()) body.topic = form.topic.trim();
      if (form.completionRatePct.trim()) {
        body.completionRatePct = Number(form.completionRatePct);
      }
      const res = await fetch("/api/v1/autonomous-creator/format-metrics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        data?: { recommendation?: Recommendation };
        error?: { message?: string };
      };
      if (!res.ok || !json.data?.recommendation) {
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      }
      setRecommendation(json.data.recommendation);
      setNotice("Đã ghi chỉ số. Khuyến nghị bên dưới đã cập nhật theo dữ liệu mới nhất.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ghi chỉ số thất bại");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      data-testid="m811-format-metrics"
      aria-label="Chỉ số TikTok theo format"
      className="ku-card rounded-2xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-slate-800/70">
        <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-300">
          Chỉ số TikTok → học format A/B/C
        </h2>
        <p className="text-xs text-slate-500">
          Nhập tay từ TikTok Analytics theo mốc 24h/72h/7d. Chỉ kết luận khi mỗi
          format có ≥6 video qua mốc 72h và trung vị view ≥500.
        </p>
      </div>

      <div className="px-6 py-4 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className={labelCls}>Job ID (tuỳ chọn)</label>
            <input className={inputCls} value={form.jobId} onChange={set("jobId")} placeholder="job_..." />
          </div>
          <div>
            <label className={labelCls}>Video ID</label>
            <input className={inputCls} value={form.videoId} onChange={set("videoId")} placeholder="id video đã đăng" />
          </div>
          <div>
            <label className={labelCls}>Format</label>
            <select className={inputCls} value={form.format} onChange={set("format")}>
              <option value="A">A — music_only</option>
              <option value="B">B — hook chữ</option>
              <option value="C">C — thoại + caption</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Mốc đo</label>
            <select className={inputCls} value={form.checkpoint} onChange={set("checkpoint")}>
              <option value="24h">24h</option>
              <option value="72h">72h</option>
              <option value="7d">7 ngày</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className={labelCls}>Chủ đề</label>
            <input className={inputCls} value={form.topic} onChange={set("topic")} placeholder="Binary Search 1.000.000 số" />
          </div>
          <div>
            <label className={labelCls}>Thời điểm đăng</label>
            <input type="datetime-local" className={inputCls} value={form.publishedAt} onChange={set("publishedAt")} />
          </div>
          <div>
            <label className={labelCls}>Views</label>
            <input type="number" min="0" className={inputCls} value={form.views} onChange={set("views")} />
          </div>
          <div>
            <label className={labelCls}>% xem hết</label>
            <input type="number" min="0" max="100" step="0.1" className={inputCls} value={form.completionRatePct} onChange={set("completionRatePct")} />
          </div>
          <div>
            <label className={labelCls}>Saves</label>
            <input type="number" min="0" className={inputCls} value={form.saves} onChange={set("saves")} />
          </div>
          <div>
            <label className={labelCls}>Shares</label>
            <input type="number" min="0" className={inputCls} value={form.shares} onChange={set("shares")} />
          </div>
          <div>
            <label className={labelCls}>Comments</label>
            <input type="number" min="0" className={inputCls} value={form.comments} onChange={set("comments")} />
          </div>
          <div>
            <label className={labelCls}>Follows</label>
            <input type="number" min="0" className={inputCls} value={form.follows} onChange={set("follows")} />
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void submit()}
          className="rounded-lg bg-cyan-600/80 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-50"
        >
          {busy ? "Đang ghi…" : "Ghi chỉ số"}
        </button>
        {notice && <p className="text-xs text-emerald-300">{notice}</p>}
        {error && <p className="text-xs text-rose-300">{error}</p>}

        {recommendation && (
          <div className="space-y-3">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-500">
                    <th className="py-2 pr-3">Format</th>
                    <th className="py-2 pr-3">Video ≥72h</th>
                    <th className="py-2 pr-3">Trung vị view</th>
                    <th className="py-2 pr-3">Trung vị % xem hết</th>
                    <th className="py-2 pr-3">(Save+Share)/1000</th>
                    <th className="py-2 pr-3">Comment/1000</th>
                    <th className="py-2 pr-3">Follow/1000</th>
                    <th className="py-2">Trọng số áp dụng</th>
                  </tr>
                </thead>
                <tbody>
                  {recommendation.aggregates.map((a) => (
                    <tr key={a.format} className="border-b border-slate-900">
                      <td className="py-2 pr-3 font-semibold text-white">{a.format}</td>
                      <td className="py-2 pr-3">{a.eligibleVideos}/{a.totalVideos}</td>
                      <td className="py-2 pr-3">{num(a.medianViews)}</td>
                      <td className="py-2 pr-3">{num(a.medianCompletionRatePct, "%")}</td>
                      <td className="py-2 pr-3">{num(a.medianSaveSharePer1000)}</td>
                      <td className="py-2 pr-3">{num(a.medianCommentsPer1000)}</td>
                      <td className="py-2 pr-3">{num(a.medianFollowsPer1000)}</td>
                      <td className="py-2">{recommendation.appliedWeights[a.format]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3">
              <p className="text-sm font-semibold text-white">
                Khuyến nghị: {DECISION_LABEL[recommendation.decision] ?? recommendation.decision}
                {recommendation.winner ? ` · thắng: ${recommendation.winner}` : ""}
                {recommendation.cut.length > 0 ? ` · giảm: ${recommendation.cut.join(", ")}` : ""}
                {!recommendation.weightsEnabled ? " · cờ trọng số đang tắt" : ""}
              </p>
              <ul className="mt-1 list-disc pl-5 text-xs leading-relaxed text-slate-400">
                {recommendation.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
