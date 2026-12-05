"use client";

import { useState, useEffect } from "react";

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
  type: string;
  message: string;
  impact: "high" | "medium" | "low";
}

export default function AnalyticsPage() {
  const [snapshots, setSnapshots] = useState<AnalyticsSnapshot[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [snapshotsRes, recsRes] = await Promise.all([
        fetch("/api/analytics/snapshots"),
        fetch("/api/analytics/recommendations"),
      ]);
      if (!snapshotsRes.ok) throw new Error("Failed to fetch analytics");
      if (!recsRes.ok) throw new Error("Failed to fetch recommendations");
      const [snapshotsData, recsData] = await Promise.all([snapshotsRes.json(), recsRes.json()]);
      setSnapshots(snapshotsData);
      setRecommendations(recsData.recommendations || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const formatNumber = (num: number) => {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + "M";
    if (num >= 1000) return (num / 1000).toFixed(1) + "K";
    return num.toString();
  };

  const totalViews = snapshots.reduce((sum, s) => sum + s.views, 0);
  const totalLikes = snapshots.reduce((sum, s) => sum + s.likes, 0);
  const totalComments = snapshots.reduce((sum, s) => sum + s.comments, 0);
  const totalShares = snapshots.reduce((sum, s) => sum + s.shares, 0);

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-6">Analytics & Growth</h1>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
              <div className="text-sm text-gray-400">Total Views</div>
              <div className="text-3xl font-bold text-white">{formatNumber(totalViews)}</div>
            </div>
            <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
              <div className="text-sm text-gray-400">Total Likes</div>
              <div className="text-3xl font-bold text-white">{formatNumber(totalLikes)}</div>
            </div>
            <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
              <div className="text-sm text-gray-400">Total Comments</div>
              <div className="text-3xl font-bold text-white">{formatNumber(totalComments)}</div>
            </div>
            <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
              <div className="text-sm text-gray-400">Total Shares</div>
              <div className="text-3xl font-bold text-white">{formatNumber(totalShares)}</div>
            </div>
          </div>

          {/* Recommendations */}
          <section className="bg-gray-800 rounded-lg p-6 border border-gray-700 mb-8">
            <h2 className="text-xl font-bold mb-4">AI Growth Recommendations</h2>
            {recommendations.length === 0 ? (
              <div className="text-center py-8 text-gray-400">No recommendations yet. Publish videos to get insights.</div>
            ) : (
              <div className="space-y-3">
                {recommendations.map((rec, i) => (
                  <div key={i} className="bg-gray-700 rounded-lg p-4 flex items-start gap-4">
                    <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${rec.impact === "high" ? "bg-red-600" : rec.impact === "medium" ? "bg-yellow-600" : "bg-green-600"}`}>
                      {rec.impact.toUpperCase()}
                    </span>
                    <div className="flex-1">
                      <div className="font-medium">{rec.message}</div>
                      <div className="text-sm text-gray-400 mt-1">{rec.type}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Analytics History */}
          <section>
            <h2 className="text-xl font-bold mb-4">Performance History</h2>
            {loading ? (
              <div className="text-center py-8 text-gray-400">Loading...</div>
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
                        <td className="py-3">{formatNumber(snap.views)}</td>
                        <td className="py-3">{formatNumber(snap.likes)}</td>
                        <td className="py-3">{formatNumber(snap.comments)}</td>
                        <td className="py-3">{formatNumber(snap.shares)}</td>
                        <td className="py-3 text-sm text-gray-400">{new Date(snap.captured_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
