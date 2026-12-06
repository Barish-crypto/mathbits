"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { ttsCircuitAlertLines, type TtsCircuitSnap } from "@/lib/ttsCircuitUi";

type AudioStatus = {
  audioScorePass: number;
  features: Record<string, boolean>;
  providers: Record<string, Record<string, unknown>>;
  ttsCircuit?: TtsCircuitSnap;
  discoveredFreeLlmAudio?: { note: string; models: string[] };
};

type VoicePlan = {
  persona: string;
  voiceId: string;
  mood: string;
  ratePercent: number;
  ttsText: string;
  providerPreference: string[];
  emphasisHints: string[];
};

export default function AudioPage() {
  const [status, setStatus] = useState<AudioStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [topic, setTopic] = useState("Giải thích WebAssembly cho beginners");
  const [script, setScript] = useState(
    "Bạn có biết WASM giúp vòng lặp nặng chạy nhanh hơn JavaScript không? Đây là ba tình huống thực tế."
  );
  const [plan, setPlan] = useState<VoicePlan | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/audio/status", { cache: "no-store" });
        const { ok, status, data } = await parseFetchJson<AudioStatus & { error?: string }>(res);
        if (!ok) throw new Error(data?.error || `HTTP ${status}`);
        if (!cancelled) setStatus(data as AudioStatus);
      } catch (e) {
        if (!cancelled) {
          setStatus(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const runPlan = async () => {
    setBusy(true);
    setError(null);
    setPlan(null);
    try {
      const res = await fetch("/api/audio/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, script, language: "vi", category: "tech_explainer" }),
      });
      const { ok, status, data } = await parseFetchJson<{ plan?: VoicePlan; error?: string }>(res);
      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
      setPlan(data.plan as VoicePlan);
    } catch (e) {
      setPlan(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Audio Intelligence</h1>
        <p className="text-gray-400 mt-2">
          Voice selection, free TTS providers, mood BGM, ducking/loudnorm gates, and subtitle sync diagnostics.
        </p>
      </div>

      {error && (
        <div className="bg-red-900/40 border border-red-700 rounded-lg p-3 text-sm">{error}</div>
      )}

      {status && (
        <>
          {(() => {
            const alert = ttsCircuitAlertLines(status.ttsCircuit);
            return alert ? (
              <div className="rounded-lg border border-orange-700/70 bg-orange-950/40 px-4 py-3 text-sm text-orange-100">
                <div className="font-medium">{alert.title}</div>
                <div className="mt-1 text-xs text-orange-200/90">{alert.detail}</div>
              </div>
            ) : null;
          })()}
          <section className="grid md:grid-cols-3 gap-4">
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-sm text-gray-400">Audio pass threshold</div>
              <div className="text-2xl font-semibold mt-1">
                {typeof status.audioScorePass === "number" && Number.isFinite(status.audioScorePass)
                  ? status.audioScorePass
                  : "—"}
              </div>
              <div className="text-xs text-gray-500 mt-2">Fail = not production success</div>
            </div>
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-sm text-gray-400">Ducking / loudnorm</div>
              <div className="text-2xl font-semibold mt-1 text-emerald-400">
                {status.features.ducking && status.features.loudnorm ? "On" : "Partial"}
              </div>
              <div className="text-xs text-gray-500 mt-2">
                word timestamps {status.features.wordTimestamps ? "on" : "off"}
              </div>
            </div>
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-sm text-gray-400">ElevenLabs</div>
              <div className="text-2xl font-semibold mt-1 text-amber-400">Blocked</div>
              <div className="text-xs text-gray-500 mt-2">free_only — never auto-selected</div>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">TTS / audio providers</h2>
            <div className="space-y-2 text-sm">
              {Object.entries(status.providers).map(([id, p]) => (
                <div key={id} className="bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2">
                  <div className="font-medium">{id}</div>
                  <div className="text-gray-400 text-xs mt-1">
                    {JSON.stringify(p).slice(0, 280)}
                    {JSON.stringify(p).length > 280 ? "…" : ""}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {status.discoveredFreeLlmAudio && (
            <section>
              <h2 className="text-xl font-semibold mb-2">FreeLLM audio discovery</h2>
              <p className="text-sm text-gray-400 mb-2">{status.discoveredFreeLlmAudio.note}</p>
              <div className="flex flex-wrap gap-2 text-xs">
                {(status.discoveredFreeLlmAudio.models || []).map((m) => (
                  <span key={m} className="bg-gray-800 border border-gray-600 rounded px-2 py-1">
                    {m}
                  </span>
                ))}
                {!status.discoveredFreeLlmAudio.models?.length && (
                  <span className="text-gray-500">No audio-tagged ready models (speech still via /audio/speech)</span>
                )}
              </div>
            </section>
          )}
        </>
      )}

      <section className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-3">
        <h2 className="text-xl font-semibold">Voice plan preview</h2>
        <input
          className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Topic"
        />
        <textarea
          className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 min-h-[100px]"
          value={script}
          onChange={(e) => setScript(e.target.value)}
          placeholder="Spoken script"
        />
        <button
          type="button"
          onClick={runPlan}
          disabled={busy}
          className="bg-sky-700 hover:bg-sky-600 disabled:opacity-50 rounded-lg px-4 py-2 font-medium"
        >
          {busy ? "Planning…" : "Plan voice"}
        </button>
        {plan && (
          <div className="bg-gray-900/70 rounded-lg p-3 border border-gray-700 text-sm space-y-1">
            <div>
              <span className="text-gray-400">persona/mood:</span> {plan.persona} · {plan.mood}
            </div>
            <div>
              <span className="text-gray-400">voice:</span> {plan.voiceId} · rate{" "}
              {typeof plan.ratePercent === "number" && Number.isFinite(plan.ratePercent)
                ? `${plan.ratePercent}%`
                : "—"}
            </div>
            <div>
              <span className="text-gray-400">providers:</span> {plan.providerPreference.join(" → ")}
            </div>
            <div>
              <span className="text-gray-400">emphasis:</span> {plan.emphasisHints.join(", ") || "—"}
            </div>
            <div className="text-gray-300 mt-2">{plan.ttsText}</div>
          </div>
        )}
      </section>
    </div>
  );
}
