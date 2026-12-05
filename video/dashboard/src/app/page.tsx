"use client";

import { useEffect, useState } from "react";

type Stats = {
  totalVideos: number;
  inProgress: number;
  completed: number;
  failed: number;
};

export default function Home() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/stats");
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        if (!cancelled) setStats(data as Stats);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const cards = [
    { label: "Total Videos", value: stats?.totalVideos ?? "—", color: "bg-blue-600" },
    { label: "In Progress", value: stats?.inProgress ?? "—", color: "bg-yellow-600" },
    { label: "Completed", value: stats?.completed ?? "—", color: "bg-green-600" },
    { label: "Failed", value: stats?.failed ?? "—", color: "bg-red-600" },
  ];

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-6">AI Reel Factory</h1>
      <p className="text-gray-400 mb-8">Personal AI Video Studio — live job counts from SQLite</p>
      {error ? <p className="text-red-400 mb-4 text-sm">Stats unavailable: {error}</p> : null}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((stat) => (
          <div key={stat.label} className={`${stat.color} rounded-lg p-4`}>
            <div className="text-sm opacity-80">{stat.label}</div>
            <div className="text-2xl font-bold">{stat.value}</div>
          </div>
        ))}
      </div>
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <a href="/create" className="bg-blue-600 hover:bg-blue-700 rounded-lg p-4 text-center font-medium">
          Create New Video
        </a>
        <a href="/jobs" className="bg-gray-700 hover:bg-gray-600 rounded-lg p-4 text-center font-medium">
          View Jobs
        </a>
      </div>
    </main>
  );
}
