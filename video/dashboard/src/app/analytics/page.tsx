"use client";

import { useCallback, useEffect, useState } from "react";
import { formatAnalyticsCount } from "@/lib/analyticsFormat";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface AnalyticsSnapshot {
  id: string;
  published_post_id: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  captured_at: string;
}

interface Recommendation {
  kind?: string;
  type: string;
  message: string;
  impact: "high" | "medium" | "low";
  evidence?: string[];
  confidence?: number;
  source?: string;
}

export default function AnalyticsPage() {
  const [snapshots, setSnapshots] = useState<AnalyticsSnapshot[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [snapshotsRes, recsRes] = await Promise.all([
        fetch("/api/analytics/snapshots", { cache: "no-store" }),
        fetch("/api/analytics/recommendations", { cache: "no-store" }),
      ]);
      const snapsParsed = await parseFetchJson<AnalyticsSnapshot[] | { error?: string }>(
        snapshotsRes
      );
      const recsParsed = await parseFetchJson<{
        recommendations?: Recommendation[];
        error?: string;
      }>(recsRes);
      if (!snapsParsed.ok) {
        throw new Error(
          !Array.isArray(snapsParsed.data) && snapsParsed.data.error
            ? snapsParsed.data.error
            : `Failed to fetch analytics snapshots (${snapsParsed.status})`
        );
      }
      if (!recsParsed.ok) {
        throw new Error(
          recsParsed.data.error || `Failed to fetch recommendations (${recsParsed.status})`
        );
      }
      const snaps = Array.isArray(snapsParsed.data) ? snapsParsed.data : [];
      setSnapshots(snaps);
      setConnected(snaps.length > 0);
      setRecommendations(recsParsed.data.recommendations || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
      setSnapshots([]);
      setRecommendations([]);
      setConnected(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const totalViews = snapshots.reduce(
    (sum, s) => sum + (Number.isFinite(s.views) ? s.views : 0),
    0
  );
  const totalLikes = snapshots.reduce(
    (sum, s) => sum + (Number.isFinite(s.likes) ? s.likes : 0),
    0
  );
  const totalComments = snapshots.reduce(
    (sum, s) => sum + (Number.isFinite(s.comments) ? s.comments : 0),
    0
  );
  const totalShares = snapshots.reduce(
    (sum, s) => sum + (Number.isFinite(s.shares) ? s.shares : 0),
    0
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Analytics & Growth</h1>
        <p className="text-gray-400 mt-2">
          Real snapshot metrics only. Platform pull APIs are{" "}
          <span className="text-amber-300">NOT_CONNECTED</span> unless rows exist. For deep TECHNICAL /
          EDITORIAL / FACT analysis use{" "}
          <a className="text-emerald-400 underline" href="/analysis">
            Analysis Intelligence
          </a>
          .
        </p>
      </div>

      {error && (
        <div className="bg-red-900/40 border border-red-700 rounded-lg p-3 text-sm flex justify-between gap-4">
          <span>{error}</span>
          <button type="button" className="px-3 py-1 rounded bg-red-800 text-xs" onClick={() => void fetchData()}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading analytics…</div>
      ) : (
        <>
          <div className="text-xs text-amber-200/90 space-y-1">
            <div>
              Status: {connected ? "CONNECTED (DB snapshots)" : "NOT_CONNECTED — no snapshots yet"}
            </div>
            <div>
              Retention / growth tips without snapshots are{" "}
              <span className="font-semibold">HEURISTIC</span> — not REAL_METRIC. Import CSV or wait
              for publish snapshots before treating numbers as live.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {(
              [
                ["Total Views", totalViews],
                ["Total Likes", totalLikes],
                ["Total Comments", totalComments],
                ["Total Shares", totalShares],
              ] as const
            ).map(([label, val]) => (
              <div key={label} className="bg-gray-800 rounded-lg p-6 border border-gray-700">
                <div className="text-sm text-gray-400">{label}</div>
                <div className="text-3xl font-bold text-white">
                  {connected ? formatAnalyticsCount(val) : <span className="text-base text-amber-300">NOT_CONNECTED</span>}
                </div>
              </div>
            ))}
          </div>

          <section className="bg-gray-800 rounded-lg p-6 border border-gray-700">
            <h2 className="text-xl font-bold mb-4">Recommendations (RECOMMEND-only · evidence required)</h2>
            {recommendations.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                Empty — no evidence-backed recommendations. Publish + capture metrics or open Analysis.
              </div>
            ) : (
              <div className="space-y-3">
                {recommendations.map((rec, i) => (
                  <div key={i} className="bg-gray-700 rounded-lg p-4 flex items-start gap-4">
                    <span
                      className={`inline-block px-2 py-1 rounded text-xs font-medium ${
                        rec.impact === "high"
                          ? "bg-red-600"
                          : rec.impact === "medium"
                            ? "bg-yellow-600"
                            : "bg-green-600"
                      }`}
                    >
                      {(rec.kind || "RECOMMEND").toUpperCase()}
                    </span>
                    <div className="flex-1">
                      <div className="font-medium">{rec.message}</div>
                      <div className="text-sm text-gray-400 mt-1">{rec.type || rec.source}</div>
                      {rec.evidence && rec.evidence.length > 0 && (
                        <div className="text-xs text-gray-500 mt-1">evidence: {rec.evidence.join(" · ")}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-xl font-bold mb-4">Performance History</h2>
            {snapshots.length === 0 ? (
              <div className="text-center py-8 text-gray-400 border border-dashed border-gray-700 rounded-lg">
                Empty history — capture metrics or import via Analysis CSV. Zeros are not shown as live data.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-gray-700">
                      <th className="pb-3 font-medium">Post ID</th>
                      <th className="pb-3 font-medium">Views</th>
                      <th className="pb-3 font-medium">Likes</th>
                      <th className="pb-3 font-medium">Comments</th>
                      <th className="pb-3 font-medium">Shares</th>
                      <th className="pb-3 font-medium">Captured</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshots.map((snap) => (
                      <tr key={snap.id} className="border-b border-gray-800">
                        <td className="py-3 font-mono text-sm">{snap.published_post_id}</td>
                        <td className="py-3">{formatAnalyticsCount(snap.views)}</td>
                        <td className="py-3">{formatAnalyticsCount(snap.likes)}</td>
                        <td className="py-3">{formatAnalyticsCount(snap.comments)}</td>
                        <td className="py-3">{formatAnalyticsCount(snap.shares)}</td>
                        <td className="py-3 text-sm text-gray-400">
                          {Number.isFinite(Date.parse(snap.captured_at)) ? new Date(snap.captured_at).toLocaleString() : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
