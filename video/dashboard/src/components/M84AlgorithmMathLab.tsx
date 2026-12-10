"use client";

import { useEffect, useMemo, useState } from "react";
import { parseFetchJson } from "@/lib/parseFetchJson";

type LabTab = "sorting" | "graph" | "datastructures" | "math" | "calculus" | "crypto";

interface TraceStep {
  stepIndex: number;
  operation: string;
  variables: Record<string, unknown>;
  comparisons: number;
  assignments: number;
  mutations: number;
  state: Record<string, unknown>;
  explanation: string;
  conceptId: string;
}

interface ExecResult {
  executionId: string;
  algorithmId: string;
  name: string;
  verified: boolean;
  verificationNotes: string[];
  output: Record<string, unknown>;
  trace: TraceStep[];
  totalSteps: number;
  comparisons: number;
  assignments: number;
  mutations: number;
  durationMs: number;
  complexity: { timeBest: string; timeAverage: string; timeWorst: string; space: string; notes: string };
}

interface PlotPoint {
  x: number;
  y: number;
  y2?: number;
}

export function M84AlgorithmMathLab() {
  const [tab, setTab] = useState<LabTab>("sorting");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sorting state
  const [sortAlgo, setSortAlgo] = useState("merge_sort");
  const [sortInput, setSortInput] = useState("38, 27, 43, 3, 9, 82, 10");
  const [execResult, setExecResult] = useState<ExecResult | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [comparison, setComparison] = useState<Record<string, unknown> | null>(null);
  const [benchmark, setBenchmark] = useState<Record<string, unknown> | null>(null);

  // Graph state
  const [graphAlgo, setGraphAlgo] = useState("dijkstra");
  const [graphResult, setGraphResult] = useState<ExecResult | null>(null);

  // Data Structures state (BST + Hash Table)
  const [bstInput, setBstInput] = useState("50, 30, 70, 20, 40, 60, 80");
  const [bstResult, setBstResult] = useState<ExecResult | null>(null);
  const [hashKeys, setHashKeys] = useState("alpha, beta, gamma, delta, hash, nonce, block");
  const [hashBuckets, setHashBuckets] = useState(7);
  const [hashResult, setHashResult] = useState<ExecResult | null>(null);

  // Math & Expression state
  const [exprInput, setExprInput] = useState("x^2 - 3*x + 2");
  const [exprX, setExprX] = useState(2.5);
  const [exprResult, setExprResult] = useState<{
    value: number;
    parserType: string;
    steps: Array<{ step: number; operation: string; value: number }>;
    plot?: PlotPoint[];
  } | null>(null);

  // Calculus state
  const [calcMode, setCalcMode] = useState<"derivative_visualization" | "integral_visualization">("derivative_visualization");
  const [calcExpr, setCalcExpr] = useState("x^3 - 3*x");
  const [calcParam, setCalcParam] = useState(1.5);
  const [calcResult, setCalcResult] = useState<{
    formula: string;
    result: Record<string, unknown>;
    plotData?: { points: PlotPoint[] };
    numericalVerification: { verified: boolean; note: string };
  } | null>(null);

  // Crypto state
  const [cryptoText, setCryptoText] = useState("MathBits Bitcoin Lab");
  const [cryptoNonce, setCryptoNonce] = useState(0);
  const [cryptoDiff, setCryptoDiff] = useState(2);
  const [cryptoResult, setCryptoResult] = useState<Record<string, unknown> | null>(null);
  const [exportInfo, setExportInfo] = useState<string | null>(null);

  const callApi = async <T,>(url: string, body: Record<string, unknown>): Promise<T> => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const parsed = await parseFetchJson<{ success?: boolean; data?: T; error?: { message?: string } }>(res);
      if (!parsed.ok || !parsed.data?.success) {
        throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
      }
      return parsed.data.data as T;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      throw e;
    } finally {
      setBusy(false);
    }
  };

  const runSorting = async () => {
    const arr = sortInput.split(",").map((s) => Number(s.trim())).filter(Number.isFinite);
    const data = await callApi<ExecResult>("/api/v1/lab/algorithms/execute", {
      algorithmId: sortAlgo,
      input: { array: arr },
    });
    setExecResult(data);
    setStepIdx(0);
    setPlaying(false);
  };

  const runSortCompare = async () => {
    const arr = sortInput.split(",").map((s) => Number(s.trim())).filter(Number.isFinite);
    const cmp = await callApi<Record<string, unknown>>("/api/v1/lab/algorithms/compare", {
      algorithmIds: ["bubble_sort", "merge_sort", "quick_sort"],
      input: { array: arr },
    });
    setComparison(cmp);
    const bench = await callApi<Record<string, unknown>>("/api/v1/lab/algorithms/benchmark", {
      algorithmIds: ["bubble_sort", "merge_sort", "quick_sort"],
      sizes: [10, 25, 50, 100],
      seed: 2026,
    });
    setBenchmark(bench);
  };

  const runGraph = async () => {
    const data = await callApi<ExecResult>("/api/v1/lab/algorithms/execute", {
      algorithmId: graphAlgo,
      input: {},
    });
    setGraphResult(data);
  };

  const runDataStructures = async () => {
    const bstArr = bstInput.split(",").map((s) => Number(s.trim())).filter(Number.isFinite);
    const bst = await callApi<ExecResult>("/api/v1/lab/algorithms/execute", {
      algorithmId: "ds_bst",
      input: { insert: bstArr, search: bstArr[bstArr.length - 1] ?? 50 },
    });
    setBstResult(bst);
    const hKeys = hashKeys.split(",").map((s) => s.trim()).filter(Boolean);
    const hash = await callApi<ExecResult>("/api/v1/lab/algorithms/execute", {
      algorithmId: "ds_hash_table",
      input: { bucketCount: hashBuckets, keys: hKeys },
    });
    setHashResult(hash);
  };

  const runSafeExpression = async () => {
    const data = await callApi<NonNullable<typeof exprResult>>("/api/v1/lab/expression/evaluate", {
      expression: exprInput,
      variables: { x: exprX },
      includePlot: true,
    });
    setExprResult(data);
  };

  const runCalculus = async () => {
    const inputs =
      calcMode === "derivative_visualization"
        ? { expression: calcExpr, x: calcParam }
        : { expression: calcExpr, a: 0, b: Math.max(1, calcParam), intervals: 30 };
    const data = await callApi<NonNullable<typeof calcResult>>("/api/v1/lab/math/evaluate", {
      moduleId: calcMode,
      inputs,
    });
    setCalcResult(data);
  };

  const runCrypto = async () => {
    const data = await callApi<Record<string, unknown>>("/api/v1/lab/crypto/inspect", {
      inputText: cryptoText,
      nonce: cryptoNonce,
      difficultyZeros: cryptoDiff,
    });
    setCryptoResult(data);
  };

  const saveAndExport = async (format: "json" | "csv") => {
    const saved = await callApi<{ experimentId: string }>("/api/v1/lab/experiments", {
      name: `M8.4 ${tab} experiment`,
      kind: tab === "crypto" ? "crypto" : tab === "math" || tab === "calculus" ? "math" : "algorithm",
      algorithmIds: [sortAlgo],
      input: { tab, sortInput, exprInput },
      resultSummary: {
        verified: execResult?.verified ?? true,
        comparisons: execResult?.comparisons ?? 0,
      },
    });
    const res = await fetch(`/api/v1/lab/experiments/${saved.experimentId}/export?format=${format}`);
    const parsed = await parseFetchJson<{ data?: { filename?: string; body?: string } }>(res);
    setExportInfo(`Exported ${parsed.data?.data?.filename ?? saved.experimentId} (${(parsed.data?.data?.body?.length ?? 0)} bytes)`);
  };

  useEffect(() => {
    if (!playing || !execResult) return;
    const id = setInterval(() => {
      setStepIdx((cur) => {
        if (cur + 1 >= execResult.trace.length) {
          setPlaying(false);
          return cur;
        }
        return cur + 1;
      });
    }, 350);
    return () => clearInterval(id);
  }, [playing, execResult]);

  const activeStep = execResult?.trace[stepIdx] ?? null;
  const activeBarArray = useMemo(() => {
    const raw = (activeStep?.state?.array ?? (execResult?.output as { sorted?: number[] })?.sorted) as number[] | undefined;
    return Array.isArray(raw) ? raw : [];
  }, [activeStep, execResult]);

  const bstNodes = ((bstResult?.output as { nodes?: Array<{ key: number; x: number; y: number; parentKey: number | null }> })?.nodes ?? []);

  const renderSvgPlot = (points: PlotPoint[], shadeArea = false) => {
    if (!points.length) return null;
    const minX = Math.min(...points.map((p) => p.x));
    const maxX = Math.max(...points.map((p) => p.x));
    const ys = points.flatMap((p) => (p.y2 !== undefined ? [p.y, p.y2] : [p.y]));
    const minY = Math.min(...ys, 0);
    const maxY = Math.max(...ys, 1);
    const sx = (x: number) => 30 + ((x - minX) / Math.max(1e-6, maxX - minX)) * 520;
    const sy = (y: number) => 195 - ((y - minY) / Math.max(1e-6, maxY - minY)) * 170;
    const poly = points.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
    const poly2 = points.some((p) => p.y2 !== undefined)
      ? points.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y2 ?? p.y).toFixed(1)}`).join(" ")
      : null;
    const zeroY = sy(0);
    const areaPath = shadeArea
      ? `M ${sx(points[0]!.x).toFixed(1)} ${zeroY.toFixed(1)} ` +
        points.map((p) => `L ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(" ") +
        ` L ${sx(points[points.length - 1]!.x).toFixed(1)} ${zeroY.toFixed(1)} Z`
      : null;

    return (
      <svg viewBox="0 0 580 220" className="w-full h-56 bg-gray-950 rounded-lg border border-gray-800">
        <line x1="30" y1={zeroY} x2="550" y2={zeroY} stroke="#374151" strokeDasharray="4 4" />
        {areaPath && <path d={areaPath} fill="rgba(56, 189, 248, 0.25)" />}
        <polyline fill="none" stroke="#38bdf8" strokeWidth="2.5" points={poly} />
        {poly2 && <polyline fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="5 3" points={poly2} />}
      </svg>
    );
  };

  return (
    <section className="bg-gray-900/90 border border-indigo-700/60 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs uppercase tracking-wider text-indigo-400 font-semibold">
            M8.4 · Real Computational Laboratory (36 Algorithms + 5 Math Domains + Safe AST Parser)
          </span>
          <h2 className="text-2xl font-bold mt-1">Interactive Algorithm &amp; Mathematics Lab</h2>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => saveAndExport("json")} disabled={busy} className="text-xs bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded px-3 py-1.5">
            Export JSON
          </button>
          <button type="button" onClick={() => saveAndExport("csv")} disabled={busy} className="text-xs bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded px-3 py-1.5">
            Export CSV
          </button>
        </div>
      </div>

      {exportInfo && <div className="text-xs text-emerald-400 bg-emerald-950/40 border border-emerald-800 rounded px-3 py-2">{exportInfo}</div>}
      {error && <div className="text-xs text-red-300 bg-red-950/50 border border-red-700 rounded px-3 py-2">{error}</div>}

      <div className="flex flex-wrap gap-2 border-b border-gray-800 pb-3">
        {(
          [
            ["sorting", "1. Sorting & Complexity"],
            ["graph", "2. Graph Search"],
            ["datastructures", "3. BST & Hash Table"],
            ["math", "4. Safe Expression & Plot"],
            ["calculus", "5. Calculus Lab"],
            ["crypto", "6. Bitcoin Cryptography"],
          ] as Array<[LabTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              tab === id ? "bg-indigo-600 text-white" : "bg-gray-800 text-gray-300 hover:bg-gray-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "sorting" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 items-center">
            <select value={sortAlgo} onChange={(e) => setSortAlgo(e.target.value)} className="bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm">
              <option value="bubble_sort">Bubble Sort</option>
              <option value="selection_sort">Selection Sort</option>
              <option value="insertion_sort">Insertion Sort</option>
              <option value="merge_sort">Merge Sort</option>
              <option value="quick_sort">Quick Sort</option>
              <option value="heap_sort">Heap Sort</option>
            </select>
            <input value={sortInput} onChange={(e) => setSortInput(e.target.value)} className="flex-1 min-w-[200px] bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm" />
            <button type="button" onClick={runSorting} disabled={busy} className="bg-indigo-600 hover:bg-indigo-500 rounded px-4 py-2 text-sm font-medium">
              Execute Real Trace
            </button>
            <button type="button" onClick={runSortCompare} disabled={busy} className="bg-emerald-700 hover:bg-emerald-600 rounded px-4 py-2 text-sm font-medium">
              Compare &amp; Benchmark
            </button>
          </div>

          {execResult && (
            <div className="space-y-3 bg-gray-950/70 rounded-xl p-4 border border-gray-800">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-300">
                <span>
                  <strong>{execResult.name}</strong> · Verified: <strong className="text-emerald-400">{String(execResult.verified)}</strong> · Comparisons: {execResult.comparisons} · Mutations: {execResult.mutations} · Time: {execResult.durationMs}ms
                </span>
                <span>Worst: {execResult.complexity.timeWorst} · Space: {execResult.complexity.space}</span>
              </div>

              <div className="flex items-end gap-2 h-36 bg-gray-900 rounded-lg p-3 border border-gray-800">
                {activeBarArray.map((val, i) => {
                  const maxAbs = Math.max(1, ...activeBarArray.map((x) => Math.abs(x)));
                  const hPct = Math.max(14, Math.round((Math.abs(val) / maxAbs) * 100));
                  const active = Array.isArray(activeStep?.state?.active) && (activeStep.state.active as number[]).includes(i);
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
                      <div
                        className={`w-full rounded-t transition-all ${active ? "bg-amber-400" : "bg-sky-500"}`}
                        style={{ height: `${hPct}%` }}
                      />
                      <span className="text-[11px] text-gray-300 mt-1">{val}</span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setStepIdx(0)} className="px-2.5 py-1 bg-gray-800 rounded text-xs">Reset</button>
                <button type="button" onClick={() => setStepIdx((s) => Math.max(0, s - 1))} className="px-2.5 py-1 bg-gray-800 rounded text-xs">Step Back</button>
                <button type="button" onClick={() => setPlaying((p) => !p)} className="px-3 py-1 bg-indigo-600 rounded text-xs">{playing ? "Pause" : "Play"}</button>
                <button type="button" onClick={() => setStepIdx((s) => Math.min(execResult.trace.length - 1, s + 1))} className="px-2.5 py-1 bg-gray-800 rounded text-xs">Step Forward</button>
                <span className="text-xs text-gray-400 ml-2">
                  Step {stepIdx + 1}/{execResult.trace.length}: {activeStep?.explanation}
                </span>
              </div>
            </div>
          )}

          {comparison && (
            <pre className="text-xs bg-gray-950 p-3 rounded-lg border border-gray-800 overflow-x-auto max-h-56">
              {JSON.stringify({ comparison, benchmark }, null, 2)}
            </pre>
          )}
        </div>
      )}

      {tab === "graph" && (
        <div className="space-y-3">
          <div className="flex gap-3">
            <select value={graphAlgo} onChange={(e) => setGraphAlgo(e.target.value)} className="bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm">
              <option value="bfs">Breadth-First Search (BFS)</option>
              <option value="dfs">Depth-First Search (DFS)</option>
              <option value="a_star">A* Heuristic Search (M8.2)</option>
              <option value="dijkstra">Dijkstra Shortest Path</option>
              <option value="bellman_ford">Bellman-Ford (Negative Weights)</option>
              <option value="kruskal">Kruskal Minimum Spanning Tree</option>
              <option value="topological_sort">Topological Sort (Kahn)</option>
            </select>
            <button type="button" onClick={runGraph} disabled={busy} className="bg-indigo-600 hover:bg-indigo-500 rounded px-4 py-2 text-sm font-medium">
              Execute Graph Algorithm
            </button>
          </div>
          {graphResult && (
            <pre className="text-xs bg-gray-950 p-3 rounded-lg border border-gray-800 overflow-x-auto max-h-64">
              {JSON.stringify({ name: graphResult.name, verified: graphResult.verified, notes: graphResult.verificationNotes, output: graphResult.output, steps: graphResult.trace.slice(0, 8) }, null, 2)}
            </pre>
          )}
        </div>
      )}

      {tab === "datastructures" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <input value={bstInput} onChange={(e) => setBstInput(e.target.value)} className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm" placeholder="BST keys" />
            <input value={hashKeys} onChange={(e) => setHashKeys(e.target.value)} className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm" placeholder="Hash keys" />
            <input type="number" min={2} max={16} value={hashBuckets} onChange={(e) => setHashBuckets(Number(e.target.value))} className="w-20 bg-gray-800 border border-gray-700 rounded px-2 py-2 text-sm" />
            <button type="button" onClick={runDataStructures} disabled={busy} className="bg-indigo-600 hover:bg-indigo-500 rounded px-4 py-2 text-sm font-medium">
              Build BST &amp; Hash Table
            </button>
          </div>
          {bstNodes.length > 0 && (
            <svg viewBox="0 0 600 260" className="w-full h-60 bg-gray-950 rounded-lg border border-gray-800">
              {bstNodes.map((n) => {
                const parent = bstNodes.find((p) => p.key === n.parentKey);
                return parent ? (
                  <line key={`e-${n.key}`} x1={parent.x} y1={parent.y} x2={n.x} y2={n.y} stroke="#6366f1" strokeWidth="2" />
                ) : null;
              })}
              {bstNodes.map((n) => (
                <g key={`n-${n.key}`}>
                  <circle cx={n.x} cy={n.y} r="18" fill="#1e1b4b" stroke="#818cf8" strokeWidth="2" />
                  <text x={n.x} y={n.y + 4} textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="bold">{n.key}</text>
                </g>
              ))}
            </svg>
          )}
          {hashResult && (
            <pre className="text-xs bg-gray-950 p-3 rounded-lg border border-gray-800 overflow-x-auto">
              {JSON.stringify(hashResult.output, null, 2)}
            </pre>
          )}
        </div>
      )}

      {tab === "math" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <input value={exprInput} onChange={(e) => setExprInput(e.target.value)} className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm font-mono" />
            <input type="number" step="0.5" value={exprX} onChange={(e) => setExprX(Number(e.target.value))} className="w-24 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm" />
            <button type="button" onClick={runSafeExpression} disabled={busy} className="bg-indigo-600 hover:bg-indigo-500 rounded px-4 py-2 text-sm font-medium">
              Evaluate Safe AST &amp; Plot
            </button>
          </div>
          {exprResult && (
            <div className="space-y-3">
              <div className="text-sm text-emerald-300">
                f({exprX}) = <strong>{exprResult.value}</strong> · Parser: <code>{exprResult.parserType}</code> (zero eval/Function)
              </div>
              {exprResult.plot && renderSvgPlot(exprResult.plot, false)}
            </div>
          )}
        </div>
      )}

      {tab === "calculus" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <select value={calcMode} onChange={(e) => setCalcMode(e.target.value as typeof calcMode)} className="bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm">
              <option value="derivative_visualization">Derivative &amp; Tangent Line</option>
              <option value="integral_visualization">Definite Integral Area (Simpson)</option>
            </select>
            <input value={calcExpr} onChange={(e) => setCalcExpr(e.target.value)} className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm font-mono" />
            <input type="number" step="0.5" value={calcParam} onChange={(e) => setCalcParam(Number(e.target.value))} className="w-24 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm" />
            <button type="button" onClick={runCalculus} disabled={busy} className="bg-indigo-600 hover:bg-indigo-500 rounded px-4 py-2 text-sm font-medium">
              Compute &amp; Plot
            </button>
          </div>
          {calcResult && (
            <div className="space-y-3">
              <div className="text-xs text-sky-300">{calcResult.formula} · {JSON.stringify(calcResult.result)}</div>
              {calcResult.plotData?.points && renderSvgPlot(calcResult.plotData.points, calcMode === "integral_visualization")}
            </div>
          )}
        </div>
      )}

      {tab === "crypto" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <input value={cryptoText} onChange={(e) => setCryptoText(e.target.value)} className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm" />
            <input type="number" min={0} value={cryptoNonce} onChange={(e) => setCryptoNonce(Number(e.target.value))} className="w-28 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm" />
            <input type="number" min={1} max={4} value={cryptoDiff} onChange={(e) => setCryptoDiff(Number(e.target.value))} className="w-20 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm" />
            <button type="button" onClick={runCrypto} disabled={busy} className="bg-indigo-600 hover:bg-indigo-500 rounded px-4 py-2 text-sm font-medium">
              Inspect SHA-256, Merkle &amp; RSA
            </button>
          </div>
          {cryptoResult && (
            <pre className="text-xs bg-gray-950 p-3 rounded-lg border border-gray-800 overflow-x-auto max-h-72">
              {JSON.stringify(cryptoResult, null, 2)}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}
