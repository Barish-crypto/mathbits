"use client";

import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface PackageSummary {
  id: string;
  createdAt: string;
  topic: string;
  mode: string;
  characterCount: number;
}

interface StatusPayload {
  milestone?: string;
  engineVersion?: string;
  packageVersion?: string;
  agentCount?: number;
  evidenceStatuses?: string[];
  features?: Record<string, unknown>;
  recentPackages?: PackageSummary[];
  agentMapping?: Record<string, string>;
  error?: string;
}

interface PackageDetail {
  id: string;
  engineVersion: string;
  createdAt: string;
  seedTopic: string;
  mode: string;
  faceless: boolean;
  characters: Array<{
    characterId: string;
    identity: { name: string; voiceId?: string; status: string };
    appearance: {
      description: string;
      outfit?: string;
      appearanceHash: string;
      visualSimilarityStatus: string;
      visualSimilarityScore: null;
      status: string;
    };
    locked: boolean;
  }>;
  worldBible: {
    world: { worldId: string; name: string; theme: string; status: string };
    locations: Array<{ locationId: string; name: string; m19LayerIds: string[] }>;
    props: Array<{ propId: string; name: string; m19AssetId?: string }>;
    relationships: Array<{ id: string; kind: string; fromId: string; toId: string }>;
  };
  worldStates: Array<{ sceneNumber: number; presentCharacterIds: string[]; locationId?: string }>;
  validation: {
    ok: boolean;
    appearanceSimilarityStatus: string;
    appearanceSimilarityScore: null;
    honestyNote: string;
    findings: Array<{ code: string; severity: string; message: string }>;
  };
  characterProfiles: Array<{ name: string; characterId: string; description: string }>;
  limitations: string[];
  spendCents: number;
}

const SCENARIOS = [
  { label: "Educational host", topic: "study habits that actually stick", mode: "2d" },
  { label: "Futuristic", topic: "everyday AI agents in 2027", mode: "mixed" },
  { label: "Nature", topic: "forest canopy after rain", mode: "2d" },
  { label: "True3D bind", topic: "minimal desk lamp unboxing", mode: "true3d" },
];

export default function ContinuityWorkspacePage() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [packages, setPackages] = useState<PackageSummary[]>([]);
  const [selected, setSelected] = useState<PackageDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(false);
  const [bindNote, setBindNote] = useState("");
  const [topic, setTopic] = useState("study habits that actually stick");
  const [mode, setMode] = useState("2d");
  const [faceless, setFaceless] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const st = await fetch("/api/continuity/status", { cache: "no-store" });
      const stParsed = await parseFetchJson<StatusPayload>(st);
      if (!stParsed.ok) throw new Error(stParsed.data?.error || `status ${stParsed.status}`);
      setStatus(stParsed.data);
      const list = await fetch("/api/continuity/packages", { cache: "no-store" });
      const listParsed = await parseFetchJson<{ packages?: PackageSummary[]; error?: string }>(list);
      if (!listParsed.ok) throw new Error(listParsed.data?.error || `packages ${listParsed.status}`);
      setPackages(listParsed.data.packages || stParsed.data.recentPackages || []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openPackage = async (id: string) => {
    try {
      const res = await fetch(`/api/continuity/packages/${id}`, { cache: "no-store" });
      const parsed = await parseFetchJson<{ package?: PackageDetail; error?: string }>(res);
      if (!parsed.ok || !parsed.data.package) {
        throw new Error(parsed.data?.error || `package ${parsed.status}`);
      }
      setSelected(parsed.data.package);
      setBindNote("");
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const resolve = async () => {
    setResolving(true);
    try {
      const res = await fetch("/api/continuity/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          mode,
          faceless,
          language: "en",
          sceneCount: 3,
          usePromptIntelligence: true,
          autoCorrect: true,
        }),
      });
      const parsed = await parseFetchJson<{ package?: { id: string }; error?: string }>(res);
      if (!parsed.ok || !parsed.data.package?.id) {
        throw new Error(parsed.data?.error || `resolve ${parsed.status}`);
      }
      await refresh();
      await openPackage(parsed.data.package.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setResolving(false);
    }
  };

  const bindScene = async () => {
    if (!selected?.id) return;
    try {
      const res = await fetch("/api/continuity/bind-scene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ continuityPackageId: selected.id, sceneIndex: 1 }),
      });
      const parsed = await parseFetchJson<{
        bind?: { sceneIdHint: string; objectBinds: unknown[]; honestyNote: string };
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data.bind) {
        throw new Error(parsed.data?.error || `bind-scene ${parsed.status}`);
      }
      setBindNote(
        `${parsed.data.bind.sceneIdHint} · ${parsed.data.bind.objectBinds.length} binds · ${parsed.data.bind.honestyNote}`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-slate-100">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Intelligence · M23</p>
        <h1 className="text-3xl font-semibold text-white">Character & World Continuity</h1>
        <p className="max-w-3xl text-sm text-slate-300">
          Stable character/world bibles, location/prop IDs, relationship graphs, and validation —
          mapped onto the existing 9 pipeline agents. Vision similarity is honestly UNAVAILABLE; 2D refs are
          not 3D proofs.
        </p>
      </header>

      {loading && <p className="text-sm text-slate-400">Loading continuity status…</p>}
      {error && (
        <p className="rounded border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      {status && (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Engine" value={status.engineVersion || "—"} />
          <Stat label="Agents" value={String(status.agentCount ?? "—")} />
          <Stat
            label="Vision similarity"
            value={status.features?.visionSimilarity === true ? "on" : "UNAVAILABLE"}
          />
          <Stat
            label="Evidence"
            value={(status.evidenceStatuses || []).slice(0, 3).join(", ") || "—"}
          />
        </section>
      )}

      <section className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/50 p-4">
        <h2 className="text-lg font-medium text-white">Resolve continuity</h2>
        <div className="flex flex-wrap gap-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.label}
              type="button"
              className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:border-slate-400"
              onClick={() => {
                setTopic(s.topic);
                setMode(s.mode);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <label className="block text-sm text-slate-300">
          Topic
          <input
            className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-3 py-2 text-white"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2 text-slate-300">
            Mode
            <select
              className="rounded border border-slate-600 bg-slate-950 px-2 py-1 text-white"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="2d">2d</option>
              <option value="mixed">mixed</option>
              <option value="true3d">true3d</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            <input
              type="checkbox"
              checked={faceless}
              onChange={(e) => setFaceless(e.target.checked)}
            />
            Faceless (brand only)
          </label>
          <button
            type="button"
            disabled={resolving || !topic.trim()}
            onClick={() => void resolve()}
            className="rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {resolving ? "Resolving…" : "Resolve"}
          </button>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-lg font-medium text-white">Recent packages</h2>
          {!packages.length && (
            <p className="text-sm text-slate-400">
              No packages yet. Resolve above or POST /api/continuity/resolve.
            </p>
          )}
          <ul className="space-y-2">
            {packages.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => void openPackage(p.id)}
                  className="w-full rounded border border-slate-700 bg-slate-950/60 px-3 py-2 text-left text-sm hover:border-slate-500"
                >
                  <div className="font-medium text-white">{p.topic}</div>
                  <div className="text-xs text-slate-400">
                    {p.mode} · {p.characterCount} characters · {p.createdAt}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3 rounded-lg border border-slate-700 bg-slate-900/40 p-4">
          <h2 className="text-lg font-medium text-white">Package detail</h2>
          {!selected && <p className="text-sm text-slate-400">Select a package to inspect.</p>}
          {selected && (
            <div className="space-y-3 text-sm text-slate-200">
              <p>
                <span className="text-slate-400">World:</span> {selected.worldBible.world.name} (
                {selected.worldBible.world.theme}) · {selected.worldBible.world.worldId}
              </p>
              <p>
                <span className="text-slate-400">Characters:</span>{" "}
                {selected.characters.map((c) => c.identity.name).join(", ") || "(faceless)"}
              </p>
              {selected.characters[0] && (
                <p className="text-xs text-slate-400">
                  appearanceHash={selected.characters[0].appearance.appearanceHash} ·
                  similarity=
                  {selected.characters[0].appearance.visualSimilarityStatus} /
                  {String(selected.characters[0].appearance.visualSimilarityScore)}
                </p>
              )}
              <p>
                <span className="text-slate-400">Validation:</span>{" "}
                {selected.validation.ok ? "ok" : "issues"} · findings=
                {selected.validation.findings.length}
              </p>
              <p className="text-xs text-slate-500">{selected.validation.honestyNote}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void bindScene()}
                  className="rounded bg-sky-700 px-3 py-1.5 text-xs font-medium text-white"
                >
                  Bind → M19 scene
                </button>
              </div>
              {bindNote && <p className="text-xs text-teal-300">{bindNote}</p>}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-slate-700 bg-slate-950/50 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className="truncate text-sm text-white">{value}</div>
    </div>
  );
}
