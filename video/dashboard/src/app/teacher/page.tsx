"use client";

import { useEffect, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

type TeacherStatus = {
  milestone: string;
  engineVersion: string;
  strategies: string[];
  features: Record<string, boolean>;
};

type Session = {
  sessionId: string;
  learnerId: string;
  topic: string;
  phase: string;
  level: number;
  strategy: string;
  plan?: {
    objectives: string[];
    sections: Array<{ title: string; body: string; origin: string }>;
    questions: Array<{ id: string; prompt: string; kind: string }>;
    uncertaintyNotes: string[];
    estimatedTotalMinutes: number;
  };
  progress: {
    assessmentsAttempted: number;
    demonstratedMasteryConcepts: string[];
    conceptsStudied: string[];
  };
};

type TurnResult = {
  session: Session;
  message: string;
  evaluation?: { verdict: string; feedback: string };
  misconceptions?: Array<{ errorPattern: string; correctiveExplanation: string }>;
  sources: Array<{ label: string; ref: string; status?: string }>;
  offline: boolean;
};

export default function TeacherStudioPage() {
  const [status, setStatus] = useState<TeacherStatus | null>(null);
  const [topic, setTopic] = useState("Giải thích Gradient Descent từ cơ bản đến chuyên sâu");
  const [level, setLevel] = useState(2);
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState<string>("");
  const [sources, setSources] = useState<TurnResult["sources"]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/teacher/status", { cache: "no-store" });
        const { ok, status: http, data } = await parseFetchJson<TeacherStatus & { error?: string }>(
          res
        );
        if (!ok) throw new Error(data?.error || `HTTP ${http}`);
        if (!cancelled) setStatus(data as TeacherStatus);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const start = async () => {
    setBusy(true);
    setError(null);
    setFeedback("");
    try {
      const res = await fetch("/api/teacher/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, level }),
      });
      const { ok, status: http, data } = await parseFetchJson<{
        session?: Session;
        error?: string;
        message?: string;
      }>(res);
      if (!ok) throw new Error(data?.message || data?.error || `HTTP ${http}`);
      setSession(data.session || null);

      const planRes = await fetch(
        `/api/teacher/sessions/${encodeURIComponent(data.session!.sessionId)}/plan`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      const planned = await parseFetchJson<TurnResult & { error?: string; message?: string }>(
        planRes
      );
      if (!planned.ok) throw new Error(planned.data?.message || planned.data?.error || "plan failed");
      setSession(planned.data.session);
      setMessage(planned.data.message);
      setSources(planned.data.sources || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const teach = async () => {
    if (!session) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/teacher/sessions/${encodeURIComponent(session.sessionId)}/teach`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      const { ok, data } = await parseFetchJson<TurnResult & { message?: string; error?: string }>(
        res
      );
      if (!ok) throw new Error(data?.message || data?.error || "teach failed");
      setSession(data.session);
      setMessage(data.message);
      setSources(data.sources || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (questionId: string) => {
    if (!session) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/teacher/sessions/${encodeURIComponent(session.sessionId)}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId, answer: answers[questionId] || "" }),
        }
      );
      const { ok, data } = await parseFetchJson<TurnResult & { message?: string; error?: string }>(
        res
      );
      if (!ok) throw new Error(data?.message || data?.error || "answer failed");
      setSession(data.session);
      setFeedback(
        [
          data.evaluation ? `${data.evaluation.verdict}: ${data.evaluation.feedback}` : data.message,
          ...(data.misconceptions || []).map(
            (m) => `Misconception: ${m.errorPattern} — ${m.correctiveExplanation}`
          ),
        ].join("\n")
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 ku-fade-in">
      <header className="space-y-2 max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.22em] text-ku-accentText">M30.4 AI Teacher</p>
        <h1 className="ku-display text-3xl sm:text-4xl text-ku-text">AI Teacher</h1>
        <p className="text-ku-muted">
          Grounded teaching: Knowledge Graph prerequisites, research evidence notes, adaptive levels,
          practice evaluation, and misconception remediation. No fake mastery meters.
        </p>
      </header>

      {error && (
        <div className="rounded-lg border border-red-800 bg-red-950/40 px-4 py-3 text-red-200 text-sm">
          {error}
        </div>
      )}

      {status && (
        <div className="text-sm text-gray-400">
          {status.milestone} · {status.engineVersion} · strategies={status.strategies.length} ·
          offlineDeterministic={String(status.features.offlineDeterministic)}
        </div>
      )}

      <section className="rounded-xl border border-gray-700 bg-gray-800/40 p-4 space-y-3">
        <label className="block text-xs text-gray-500">Ask Teacher / Learn a topic</label>
        <textarea
          className="w-full min-h-[72px] rounded-lg bg-gray-900 border border-gray-600 px-3 py-2 text-white"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <div className="flex flex-wrap gap-3 items-center">
          <label className="text-sm text-gray-400">
            Level{" "}
            <select
              className="ml-2 bg-gray-900 border border-gray-600 rounded px-2 py-1"
              value={level}
              onChange={(e) => setLevel(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={start}
            className="rounded-lg bg-ku-accent text-ku-bg hover:brightness-110 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold min-h-[44px]"
          >
            {busy ? "Working…" : "Start lesson plan"}
          </button>
          {session && (
            <button
              type="button"
              disabled={busy}
              onClick={teach}
              className="rounded-lg bg-gray-700 hover:bg-gray-600 px-4 py-2 text-sm text-white"
            >
              Continue teaching / practice
            </button>
          )}
        </div>
      </section>

      {session && (
        <section className="rounded-xl border border-gray-700 p-4 space-y-2 text-sm">
          <div className="text-white font-medium">
            Session {session.sessionId} · phase={session.phase} · strategy={session.strategy}
          </div>
          <div className="text-xs text-gray-500">
            learner={session.learnerId} · assessed={session.progress.assessmentsAttempted} ·
            demonstratedMastery=
            {session.progress.demonstratedMasteryConcepts.join(", ") || "(none yet — needs repeated evidence)"}
          </div>
          {session.plan && (
            <div className="text-gray-300">
              Objectives: {session.plan.objectives.join(" · ")} · ~{session.plan.estimatedTotalMinutes}
              min (estimate)
            </div>
          )}
        </section>
      )}

      {message && (
        <section className="rounded-xl border border-gray-700 bg-gray-900/50 p-4">
          <h2 className="text-white font-medium mb-2">Lesson / guidance</h2>
          <pre className="whitespace-pre-wrap text-sm text-gray-300 font-sans max-h-[28rem] overflow-auto">
            {message}
          </pre>
          {sources.length > 0 && (
            <ul className="mt-3 text-xs text-emerald-400/80 space-y-1">
              {sources.map((s, i) => (
                <li key={`${s.ref}-${i}`}>
                  [{s.status || "ref"}] {s.label}: {s.ref}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {session?.plan?.questions && (
        <section className="rounded-xl border border-gray-700 p-4 space-y-4">
          <h2 className="text-white font-medium">Practice</h2>
          {session.plan.questions.map((q) => (
            <div key={q.id} className="space-y-2 border-t border-gray-800 pt-3">
              <div className="text-sm text-gray-300">
                <span className="text-xs text-gray-500">{q.kind}</span> {q.prompt}
              </div>
              <textarea
                className="w-full rounded-lg bg-gray-900 border border-gray-600 px-3 py-2 text-sm text-white"
                rows={3}
                value={answers[q.id] || ""}
                onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => submit(q.id)}
                className="rounded-lg bg-ku-accent/90 text-ku-bg hover:brightness-110 px-3 py-2 text-xs font-semibold min-h-[40px]"
              >
                Submit answer
              </button>
            </div>
          ))}
          {feedback && (
            <pre className="whitespace-pre-wrap text-xs text-amber-200/90 font-sans border-t border-gray-800 pt-3">
              {feedback}
            </pre>
          )}
        </section>
      )}

      {session?.plan?.uncertaintyNotes && (
        <section className="text-xs text-amber-300/80 space-y-1">
          {session.plan.uncertaintyNotes.map((n) => (
            <div key={n}>• {n}</div>
          ))}
        </section>
      )}
    </div>
  );
}
