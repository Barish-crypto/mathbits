"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

interface StatusPayload {
  milestone?: string;
  agentCount?: number;
  defaultMode?: string;
  publishingDisabled?: boolean;
  financialOpsDisabled?: boolean;
  spendCents?: number;
  fabricatedMetrics?: boolean;
  loopActive?: boolean;
  dailyTargetHonesty?: string;
  policy?: {
    mode?: string;
    dailyTarget?: number;
    dailyTargetIsClaim?: boolean;
  };
  features?: Record<string, boolean>;
  error?: string;
}

interface WorkspacePayload {
  policy?: {
    mode?: string;
    dailyTarget?: number;
    dailyTargetIsClaim?: boolean;
    dailyTargetHonesty?: string;
  };
  loopActive?: boolean;
  ops?: { globalPaused?: boolean; emergencyStopped?: boolean };
  recentPackages?: Array<{ id: string; createdAt: string; topic?: string; fixture?: boolean }>;
  lastTick?: {
    id?: string;
    mode?: string;
    studioStatus?: string | null;
    permission?: { allowed?: boolean; reason?: string };
    distributionGovernance?: { publishedLive?: boolean; publishingDisabled?: boolean };
  };
  publishingDisabled?: boolean;
  financialOpsDisabled?: boolean;
  spendCents?: number;
  fabricatedMetrics?: boolean;
  dailyTargetHonesty?: string;
  freeProduceEntry?: string;
  error?: string;
}

export default function AutopilotPage() {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [topic, setTopic] = useState("m30 assisted creative slot");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const [stRes, wsRes] = await Promise.all([
      fetch("/api/autopilot/status", { cache: "no-store" }),
      fetch("/api/autopilot/workspace", { cache: "no-store" }),
    ]);
    const st = await parseFetchJson<StatusPayload & { error?: string }>(stRes);
    const ws = await parseFetchJson<WorkspacePayload & { error?: string }>(wsRes);
    if (!st.ok) throw new Error(st.data.error || "status failed");
    if (!ws.ok) throw new Error(ws.data.error || "workspace failed");
    setStatus(st.data);
    setWorkspace(ws.data);
  }, []);

  useEffect(() => {
    void refresh().catch((e) => setError(String(e.message || e)));
  }, [refresh]);

  async function runPlan() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/autopilot/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, mode: "ASSISTED" }),
      });
      const body = await parseFetchJson<{ error?: string; plan?: { id?: string; slots?: unknown[] } }>(res);
      if (!body.ok) throw new Error(body.data.error || "plan failed");
      setMessage(`Plan ${body.data.plan?.id || "?"} · slots ${body.data.plan?.slots?.length ?? 0}`);
      await refresh();
    } catch (e) {
      setError(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  }

  async function runTick(approve: boolean) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/autopilot/tick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: `${topic} ${Date.now().toString(36)}`,
          mode: "ASSISTED",
          approve,
          dryRunStudio: true,
          runBiFeedback: false,
          composeCreative: true,
        }),
      });
      const body = await parseFetchJson<{
        error?: string;
        tick?: { id?: string; studioStatus?: string | null; permission?: { allowed?: boolean; reason?: string } };
      }>(res);
      if (!body.ok) throw new Error(body.data.error || "tick failed");
      setMessage(
        `Tick ${body.data.tick?.id || "?"} · studio ${body.data.tick?.studioStatus || "n/a"} · ${
          body.data.tick?.permission?.allowed ? "allowed" : body.data.tick?.permission?.reason || "denied"
        }`
      );
      await refresh();
    } catch (e) {
      setError(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  }

  async function setLoop(action: "start" | "stop") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/autopilot/loop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = await parseFetchJson<{ error?: string; loopActive?: boolean; honestyNote?: string }>(res);
      if (!body.ok) throw new Error(body.data.error || "loop failed");
      setMessage(body.data.honestyNote || `loopActive=${String(body.data.loopActive)}`);
      await refresh();
    } catch (e) {
      setError(String((e as Error).message || e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 text-sm">
      <header className="space-y-2">
        <p className="text-zinc-500 text-xs uppercase tracking-wide">M30 Creative Autopilot</p>
        <h1 className="text-2xl text-zinc-50 font-semibold">Autopilot Control Center</h1>
        <p className="text-zinc-400 max-w-3xl">
          Default ASSISTED. Publishing disabled. Financial ops disabled. $0. Reuses M26 orchestration /
          M25 learning / M29 BI — does not replace free-produce.
        </p>
        <div className="flex flex-wrap gap-3 text-xs">
          <Link href="/creator-studio" className="text-cyan-300 underline">
            Creator Studio
          </Link>
          <Link href="/create" className="text-cyan-300 underline">
            Free-produce Create
          </Link>
          <Link href="/studio" className="text-cyan-300 underline">
            Autonomous Studio
          </Link>
        </div>
      </header>

      {error ? <p className="text-rose-300">{error}</p> : null}
      {message ? <p className="text-emerald-300/90">{message}</p> : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Mode" value={String(status?.policy?.mode || status?.defaultMode || "ASSISTED")} />
        <Metric label="Agents" value={String(status?.agentCount ?? 12)} />
        <Metric label="Publish" value={status?.publishingDisabled === false ? "ENABLED" : "DISABLED"} />
        <Metric label="Finance" value={status?.financialOpsDisabled === false ? "ENABLED" : "DISABLED"} />
        <Metric label="Spend" value={`$${status?.spendCents ?? 0}`} />
        <Metric
          label="Daily target"
          value={String(status?.policy?.dailyTarget ?? workspace?.policy?.dailyTarget ?? 20)}
        />
        <Metric label="Loop" value={String(workspace?.loopActive ?? status?.loopActive ?? false)} />
        <Metric label="Fabricated" value={String(status?.fabricatedMetrics ?? false)} />
      </section>

      <p className="text-amber-200/90 text-xs">
        {workspace?.dailyTargetHonesty ||
          status?.dailyTargetHonesty ||
          "dailyTarget is a configurable quota hint — not a sustained capacity claim"}
      </p>

      <section className="rounded border border-zinc-800 bg-zinc-900/40 p-4 space-y-3">
        <h2 className="text-zinc-100 font-medium">ASSISTED controls</h2>
        <label className="block space-y-1">
          <span className="text-zinc-400">Topic</span>
          <input
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void runPlan()}
            className="rounded bg-zinc-100 px-3 py-2 text-zinc-900 disabled:opacity-50"
          >
            Plan
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runTick(false)}
            className="rounded border border-zinc-600 px-3 py-2 text-zinc-100 disabled:opacity-50"
          >
            Tick (no approve)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runTick(true)}
            className="rounded border border-cyan-700 px-3 py-2 text-cyan-100 disabled:opacity-50"
          >
            Tick + approve (dry-run studio)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void setLoop("start")}
            className="rounded border border-zinc-600 px-3 py-2 text-zinc-100 disabled:opacity-50"
          >
            Loop start
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void setLoop("stop")}
            className="rounded border border-zinc-600 px-3 py-2 text-zinc-100 disabled:opacity-50"
          >
            Loop stop
          </button>
        </div>
      </section>

      <section className="rounded border border-zinc-800 bg-zinc-900/40 p-4 space-y-2">
        <h2 className="text-zinc-100 font-medium">Ops / last tick</h2>
        <p className="text-zinc-400">
          paused={String(workspace?.ops?.globalPaused ?? false)} · emergency=
          {String(workspace?.ops?.emergencyStopped ?? false)}
        </p>
        <p className="text-zinc-400">
          last tick: {workspace?.lastTick?.id || "—"} · {workspace?.lastTick?.studioStatus || "n/a"} ·
          publishLive=
          {String(workspace?.lastTick?.distributionGovernance?.publishedLive ?? false)}
        </p>
        <ul className="space-y-1 text-zinc-500">
          {(workspace?.recentPackages || []).slice(0, 8).map((p) => (
            <li key={p.id}>
              {p.id} · {p.topic || "?"} · {p.createdAt}
              {p.fixture ? " · fixture" : ""}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-zinc-800 bg-zinc-950/60 p-3">
      <div className="text-zinc-500">{label}</div>
      <div className="text-lg text-zinc-100">{value}</div>
    </div>
  );
}
