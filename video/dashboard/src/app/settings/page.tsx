"use client";

import { useState, useEffect } from "react";

interface Provider {
  id: string;
  name: string;
  type: string;
  base_url: string;
  is_active: number;
  created_at: string;
}

interface BudgetPolicy {
  id: string;
  scope: string;
  name: string;
  limit_cents: number;
  warning_threshold: number;
  is_active: number;
  created_at: string;
}

export default function SettingsPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [budgets, setBudgets] = useState<BudgetPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"providers" | "budgets" | "system">("providers");

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [providersRes, budgetsRes] = await Promise.all([
        fetch("/api/settings/providers"),
        fetch("/api/settings/budgets"),
      ]);
      if (!providersRes.ok) throw new Error("Failed to fetch providers");
      if (!budgetsRes.ok) throw new Error("Failed to fetch budgets");
      const [providersData, budgetsData] = await Promise.all([providersRes.json(), budgetsRes.json()]);
      setProviders(providersData);
      setBudgets(budgetsData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (cents: number) => {
    return "$" + (cents / 100).toFixed(2);
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-6">System Settings</h1>

      {error && <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">{error}</div>}

      <div className="mb-6 border-b border-gray-700">
        <nav className="flex gap-4" role="tablist">
          <button
            onClick={() => setActiveTab("providers")}
            className={`px-4 py-2 rounded-t-lg font-medium ${activeTab === "providers" ? "bg-blue-600 text-white" : "text-gray-400 hover:text-white"}`}
            role="tab"
            aria-selected={activeTab === "providers"}
          >
            AI Providers
          </button>
          <button
            onClick={() => setActiveTab("budgets")}
            className={`px-4 py-2 rounded-t-lg font-medium ${activeTab === "budgets" ? "bg-blue-600 text-white" : "text-gray-400 hover:text-white"}`}
            role="tab"
            aria-selected={activeTab === "budgets"}
          >
            Budget Policies
          </button>
          <button
            onClick={() => setActiveTab("system")}
            className={`px-4 py-2 rounded-t-lg font-medium ${activeTab === "system" ? "bg-blue-600 text-white" : "text-gray-400 hover:text-white"}`}
            role="tab"
            aria-selected={activeTab === "system"}
          >
            System
          </button>
        </nav>
      </div>

      {activeTab === "providers" && (
        <section className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <h2 className="text-xl font-bold mb-4">AI Providers</h2>
          {loading ? (
            <div className="text-center py-8 text-gray-400">Loading...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="pb-3 font-medium">ID</th>
                    <th className="pb-3 font-medium">Name</th>
                    <th className="pb-3 font-medium">Type</th>
                    <th className="pb-3 font-medium">Base URL</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {providers.map((p) => (
                    <tr key={p.id} className="border-b border-gray-800">
                      <td className="py-3 font-mono text-sm">{p.id}</td>
                      <td className="py-3 font-medium">{p.name}</td>
                      <td className="py-3 capitalize">{p.type}</td>
                      <td className="py-3 text-sm text-gray-400">{p.base_url}</td>
                      <td className="py-3">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${p.is_active ? "bg-green-600" : "bg-gray-600"}`}>
                          {p.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-3 text-sm text-gray-400">{new Date(p.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === "budgets" && (
        <section className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <h2 className="text-xl font-bold mb-4">Budget Policies</h2>
          {loading ? (
            <div className="text-center py-8 text-gray-400">Loading...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="pb-3 font-medium">ID</th>
                    <th className="pb-3 font-medium">Scope</th>
                    <th className="pb-3 font-medium">Name</th>
                    <th className="pb-3 font-medium">Limit</th>
                    <th className="pb-3 font-medium">Warning Threshold</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {budgets.map((b) => (
                    <tr key={b.id} className="border-b border-gray-800">
                      <td className="py-3 font-mono text-sm">{b.id}</td>
                      <td className="py-3 capitalize">{b.scope}</td>
                      <td className="py-3">{b.name || "—"}</td>
                      <td className="py-3">${(b.limit_cents / 100).toFixed(2)}</td>
                      <td className="py-3">{(b.warning_threshold * 100).toFixed(0)}%</td>
                      <td className="py-3">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${b.is_active ? "bg-green-600" : "bg-gray-600"}`}>
                          {b.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-3 text-sm text-gray-400">{new Date(b.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === "system" && (
        <section className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <h2 className="text-xl font-bold mb-4">System Controls</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-gray-700 rounded-lg p-6">
              <h3 className="font-bold mb-4">Emergency Stop</h3>
              <p className="text-gray-400 mb-4">Halt all video production immediately.</p>
              <button className="bg-red-600 hover:bg-red-700 rounded-lg px-6 py-3 font-medium w-full">
                Emergency Stop
              </button>
            </div>
            <div className="bg-gray-700 rounded-lg p-6">
              <h3 className="font-bold mb-4">Pause All Production</h3>
              <p className="text-gray-400 mb-4">Pause all active workflows. Can be resumed later.</p>
              <button className="bg-yellow-600 hover:bg-yellow-700 rounded-lg px-6 py-3 font-medium w-full">
                Pause All
              </button>
            </div>
            <div className="bg-gray-700 rounded-lg p-6">
              <h3 className="font-bold mb-4">Resume Production</h3>
              <p className="text-gray-400 mb-4">Resume all paused workflows.</p>
              <button className="bg-green-600 hover:bg-green-700 rounded-lg px-6 py-3 font-medium w-full">
                Resume All
              </button>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-gray-700 rounded-lg p-6">
              <h3 className="font-bold mb-4">Concurrency Limits</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Max Concurrent Render Jobs</label>
                  <input type="number" defaultValue="2" className="w-full bg-gray-600 border border-gray-500 rounded-lg px-4 py-2" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Max Concurrent Workflows</label>
                  <input type="number" defaultValue="5" className="w-full bg-gray-600 border border-gray-500 rounded-lg px-4 py-2" />
                </div>
              </div>
            </div>
            <div className="bg-gray-700 rounded-lg p-6">
              <h3 className="font-bold mb-4">Cost Limits</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Daily Budget (USD)</label>
                  <input type="number" defaultValue="50" className="w-full bg-gray-600 border border-gray-500 rounded-lg px-4 py-2" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Per Video Budget (USD)</label>
                  <input type="number" defaultValue="5" className="w-full bg-gray-600 border border-gray-500 rounded-lg px-4 py-2" />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
