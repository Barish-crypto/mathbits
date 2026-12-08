"use client";

import { useState, useEffect } from "react";
import {
  type BrandPick,
  type BrandSummary,
  type ChannelBrand,
  defaultPickFromBrand,
  fetchBrand,
  fetchBrandPreference,
  fetchBrandSummaries,
  saveBrandPreference,
} from "@/lib/brands";
import { brandPreview } from "@/lib/brandPreview";
import { LangSwitch } from "@/components/LangSwitch";
import { parseFetchJson } from "@/lib/parseFetchJson";
import { ttsCircuitAlertLines } from "@/lib/ttsCircuitUi";
import { uiCopy } from "@/lib/uiLocale";
import { useUiLang } from "@/lib/useUiLang";

interface ProviderRow {
  id: string;
  name: string;
  type: string;
  base_url: string;
  is_active: number;
  created_at: string;
  has_api_key?: number;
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

interface CapQuota {
  capability: string;
  used: number;
  limitValue: number | null;
  remaining: number | null;
  cooldownUntil: string | null;
  nearExhaustion: boolean;
  lastError: string | null;
}

interface StatusProvider {
  id: string;
  name: string;
  capabilities: string[];
  costTier: string;
  status: string;
  keyConfigured: boolean;
  keyFingerprint: string | null;
  remainingQuotaHint: string | null;
  quotas?: CapQuota[];
  lastSuccessAt: string | null;
  lastError: string | null;
  allowedUnderCostMode: boolean;
  onboarding?: string;
}

interface TtsCircuit {
  open: boolean;
  openUntil: string | null;
  remainingMs: number;
  reason: "ip_rate" | "transient_exhausted" | null;
}

interface StatusBoard {
  costMode: string;
  daily: {
    produced: number;
    target: number;
    remaining?: number;
    spentCents: number;
    paused: boolean;
  };
  imageOrder?: string[];
  preferPollinations?: boolean;
  ttsCircuit?: TtsCircuit;
  providers: StatusProvider[];
}

export default function SettingsPage() {
  const [lang, setLang] = useUiLang();
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [budgets, setBudgets] = useState<BudgetPolicy[]>([]);
  const [board, setBoard] = useState<StatusBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"free" | "brand" | "providers" | "budgets" | "system">("free");
  const [keyProvider, setKeyProvider] = useState("freellmapi");
  const [keyValue, setKeyValue] = useState("");
  const [keyBaseUrl, setKeyBaseUrl] = useState("http://127.0.0.1:3040/v1");
  const [keyMsg, setKeyMsg] = useState("");
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoMsg, setAutoMsg] = useState("");
  const [brand, setBrand] = useState<ChannelBrand | null>(null);
  const [brandList, setBrandList] = useState<BrandSummary[]>([]);
  const [brandPick, setBrandPick] = useState<BrandPick | null>(null);
  const [brandMsg, setBrandMsg] = useState("");
  const [brandBusy, setBrandBusy] = useState(false);
  const [dailyPlan, setDailyPlan] = useState<{
    canProduce?: boolean;
    paused?: boolean;
    remaining?: number;
    target?: number;
    reason?: string;
    softCaps?: Record<string, unknown>;
  } | null>(null);
  const [dryRunJobId, setDryRunJobId] = useState("");
  const [dryRunBusy, setDryRunBusy] = useState(false);
  const [dryRunMsg, setDryRunMsg] = useState("");
  const [healthStamp, setHealthStamp] = useState<{
    status?: string;
    version?: string;
    commitShort?: string | null;
    branch?: string | null;
    dirty?: boolean;
    startedAt?: string;
  } | null>(null);
  const [healthMsg, setHealthMsg] = useState("");
  const [opsResources, setOpsResources] = useState<{
    freemem?: number;
    totalmem?: number;
    rss?: number;
    diskFreeMb?: number | null;
    diskSource?: string;
    diskReason?: string | null;
    uptime?: number;
    node?: string;
    gpuClaim?: string;
    preflightEnabled?: boolean;
  } | null>(null);
  const [opsMsg, setOpsMsg] = useState("");
  const [autonomousSnap, setAutonomousSnap] = useState<{
    emergencyStopped?: boolean;
    globalPaused?: boolean;
    autoLoopActive?: boolean;
    dbIntegrity?: { ok?: boolean; result?: string };
    workers?: unknown[];
    scheduler?: { remaining?: number; paused?: boolean; target?: number };
    hardware?: { cpuModel?: string; logicalCpus?: number };
  } | null>(null);
  const [autonomousMsg, setAutonomousMsg] = useState("");
  const [autonomousBusy, setAutonomousBusy] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const loadBrandPack = async () => {
    setBrandMsg("");
    try {
      const [summaries, brandWrap] = await Promise.all([
        fetchBrandSummaries().catch(() => [] as BrandSummary[]),
        fetchBrandPreference().catch(() => null),
      ]);
      setBrandList(summaries);
      if (brandWrap?.brand) {
        setBrand(brandWrap.brand);
        setBrandPick(defaultPickFromBrand(brandWrap.brand, brandWrap.preference));
        return;
      }
      const preferredId =
        brandWrap?.preference?.brandId || summaries[0]?.id || "xam-nhung-co-tam";
      const pack = await fetchBrand(preferredId);
      setBrand(pack);
      setBrandPick(defaultPickFromBrand(pack, brandWrap?.preference || null));
    } catch (e) {
      setBrand(null);
      setBrandPick(null);
      setBrandList([]);
      setBrandMsg(
        e instanceof Error
          ? `${e.message} — kiểm tra BE đã restart trên nhánh brand (GET /api/brands).`
          : "Không tải được brand pack"
      );
    }
  };

  const fetchData = async () => {
    // Brand pack must load even when providers/budgets fail — Brand tab is independent.
    const brandPromise = loadBrandPack();
    try {
      const [providersRes, budgetsRes, statusRes] = await Promise.all([
        fetch("/api/settings/providers", { cache: "no-store" }),
        fetch("/api/settings/budgets", { cache: "no-store" }),
        fetch("/api/providers/status", { cache: "no-store" }),
      ]);
      const providersParsed = await parseFetchJson<ProviderRow[] | { error?: string }>(providersRes);
      const budgetsParsed = await parseFetchJson<BudgetPolicy[] | { error?: string }>(budgetsRes);
      if (!providersParsed.ok) {
        throw new Error(
          !Array.isArray(providersParsed.data) && providersParsed.data.error
            ? providersParsed.data.error
            : `Failed to fetch providers (${providersParsed.status})`
        );
      }
      if (!budgetsParsed.ok) {
        throw new Error(
          !Array.isArray(budgetsParsed.data) && budgetsParsed.data.error
            ? budgetsParsed.data.error
            : `Failed to fetch budgets (${budgetsParsed.status})`
        );
      }
      setProviders(Array.isArray(providersParsed.data) ? providersParsed.data : []);
      setBudgets(Array.isArray(budgetsParsed.data) ? budgetsParsed.data : []);
      if (statusRes.ok) {
        const boardParsed = await parseFetchJson<StatusBoard>(statusRes);
        if (boardParsed.ok) setBoard(boardParsed.data);
        else setBoard(null);
      } else {
        setBoard(null);
      }
      setError("");
    } catch (e) {
      setProviders([]);
      setBudgets([]);
      setBoard(null);
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      await brandPromise;
      setLoading(false);
    }
  };

  const submitKey = async () => {
    setKeyMsg("");
    const res = await fetch("/api/providers/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        providerId: keyProvider,
        apiKey: keyValue,
        baseUrl: keyBaseUrl || undefined,
      }),
    });
    const { ok, status, data } = await parseFetchJson<{
      error?: string;
      keyFingerprint?: string;
    }>(res);
    if (!ok) {
      setKeyMsg(data.error || `HTTP ${status}`);
      return;
    }
    setKeyValue("");
    setKeyMsg(`Saved fingerprint ${data.keyFingerprint}`);
    await fetchData();
  };

  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <h1 className="text-3xl font-bold">{uiCopy.settings(lang, "title")}</h1>
        <div className="rounded-lg border border-gray-700 bg-gray-800/60 p-3 space-y-2 max-w-md">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">{uiCopy.settings(lang, "langTitle")}</span>
            <LangSwitch lang={lang} onChange={setLang} />
          </div>
          <p className="text-xs text-gray-400">{uiCopy.settings(lang, "langHelp")}</p>
        </div>
      </div>

      {error && <div className="bg-red-900/30 border border-red-600 rounded-lg p-4 text-red-300 mb-6">{error}</div>}

      <div className="mb-6 border-b border-gray-700">
        <nav className="flex gap-4 flex-wrap" role="tablist">
          {(
            [
              ["free", uiCopy.settings(lang, "tabFree")],
              ["brand", uiCopy.settings(lang, "tabBrand")],
              ["providers", uiCopy.settings(lang, "tabProviders")],
              ["budgets", uiCopy.settings(lang, "tabBudgets")],
              ["system", uiCopy.settings(lang, "tabSystem")],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`px-4 py-2 rounded-t-lg font-medium ${activeTab === id ? "bg-teal-600 text-white" : "text-gray-400 hover:text-white"}`}
              role="tab"
              aria-selected={activeTab === id}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === "free" && (
        <section className="space-y-6">
          <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h2 className="text-xl font-bold">{uiCopy.settings(lang, "freeBoard")}</h2>
              {board?.preferPollinations ? (
                <span className="text-xs text-orange-300">
                  {uiCopy.settings(lang, "preferPollinations")}
                </span>
              ) : null}
            </div>
            {board ? (
              <>
                <p className="text-xs text-gray-500 font-mono mb-4">
                  image order: {(board.imageOrder || []).join(" → ") || "—"}
                </p>
                {(() => {
                  const ttsAlert = ttsCircuitAlertLines(board.ttsCircuit);
                  if (!ttsAlert) return null;
                  return (
                    <div className="mb-4 rounded-lg border border-orange-700/70 bg-orange-950/40 px-4 py-3 text-sm text-orange-100">
                      <div className="font-medium">{ttsAlert.title}</div>
                      <div className="mt-1 text-xs text-orange-200/90">{ttsAlert.detail}</div>
                    </div>
                  );
                })()}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6 text-sm">
                  <div className="bg-gray-700 rounded p-3">
                    <div className="text-gray-400">{uiCopy.settings(lang, "costMode")}</div>
                    <div className="font-bold">{board.costMode}</div>
                  </div>
                  <div className="bg-gray-700 rounded p-3">
                    <div className="text-gray-400">{uiCopy.settings(lang, "dailyOutput")}</div>
                    <div className="font-bold">
                      {Number.isFinite(board.daily.produced) && Number.isFinite(board.daily.target)
                        ? `${board.daily.produced}/${board.daily.target}`
                        : "—"}
                    </div>
                  </div>
                  <div className="bg-gray-700 rounded p-3">
                    <div className="text-gray-400">{uiCopy.settings(lang, "dailyRemaining")}</div>
                    <div className="font-bold text-emerald-300">
                      {Number.isFinite(board.daily.remaining)
                        ? board.daily.remaining
                        : Number.isFinite(board.daily.target) &&
                            Number.isFinite(board.daily.produced)
                          ? Math.max(0, board.daily.target - board.daily.produced)
                          : "—"}
                    </div>
                  </div>
                  <div className="bg-gray-700 rounded p-3">
                    <div className="text-gray-400">{uiCopy.settings(lang, "spending")}</div>
                    <div className="font-bold">
                      {Number.isFinite(board.daily.spentCents)
                        ? `$${(board.daily.spentCents / 100).toFixed(2)}`
                        : "—"}
                    </div>
                  </div>
                  <div className="bg-gray-700 rounded p-3">
                    <div className="text-gray-400">{uiCopy.settings(lang, "paused")}</div>
                    <div className="font-bold">
                      {board.daily.paused
                        ? uiCopy.settings(lang, "yes")
                        : uiCopy.settings(lang, "no")}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-gray-400 mb-4">{uiCopy.settings(lang, "boardUnavailable")}</p>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="pb-2">{uiCopy.settings(lang, "colProvider")}</th>
                    <th className="pb-2">{uiCopy.settings(lang, "colCaps")}</th>
                    <th className="pb-2">{uiCopy.settings(lang, "colTier")}</th>
                    <th className="pb-2">{uiCopy.settings(lang, "colStatus")}</th>
                    <th className="pb-2">{uiCopy.settings(lang, "colKey")}</th>
                    <th className="pb-2">{uiCopy.settings(lang, "colQuota")}</th>
                    <th className="pb-2">{uiCopy.settings(lang, "colLast")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(board?.providers || []).map((p) => {
                    const imageQ = p.quotas?.find((q) => q.capability === "image");
                    return (
                      <tr key={p.id} className="border-b border-gray-800 align-top">
                        <td className="py-2 font-medium">{p.name}</td>
                        <td className="py-2 text-gray-400">{p.capabilities.join(", ")}</td>
                        <td className="py-2">{p.costTier}</td>
                        <td className="py-2">
                          <span
                            className={`px-2 py-1 rounded text-xs ${
                              p.status === "ready"
                                ? "bg-green-700"
                                : p.status === "cooldown" || p.status === "exhausted"
                                  ? "bg-orange-700"
                                  : p.status === "needs_key" || p.status === "needs_registration"
                                    ? "bg-yellow-700"
                                    : "bg-gray-600"
                            }`}
                          >
                            {p.status}
                          </span>
                          {imageQ?.nearExhaustion ? (
                            <div className="text-xs text-orange-300 mt-1">
                              {uiCopy.settings(lang, "nearLimit")}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-2 font-mono text-xs">
                          {p.keyFingerprint || (p.keyConfigured ? "n/a" : "missing")}
                        </td>
                        <td className="py-2 font-mono text-xs">
                          {p.remainingQuotaHint ?? "—"}
                          {imageQ?.cooldownUntil && Number.isFinite(Date.parse(imageQ.cooldownUntil)) && Date.parse(imageQ.cooldownUntil) > Date.now() ? (
                            <div className="text-orange-300 mt-1">
                              cooldown {new Date(imageQ.cooldownUntil).toLocaleString("vi-VN")}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-2 text-xs text-gray-400">
                          {p.lastSuccessAt && Number.isFinite(Date.parse(p.lastSuccessAt)) ? new Date(p.lastSuccessAt).toLocaleString("vi-VN") : "—"}
                          {p.lastError ? <div className="text-red-400">{p.lastError}</div> : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
            <h2 className="text-xl font-bold mb-4">{uiCopy.settings(lang, "keySetup")}</h2>
            <p className="text-gray-400 text-sm mb-4">{uiCopy.settings(lang, "keySetupHelp")}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm mb-1">{uiCopy.settings(lang, "colProvider")}</label>
                <select
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2"
                  value={keyProvider}
                  onChange={(e) => setKeyProvider(e.target.value)}
                >
                  <option value="freellmapi">FreeLLMAPI</option>
                  <option value="gemini">Gemini (trial — needs COST_MODE=allow_trial)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm mb-1">{uiCopy.settings(lang, "baseUrl")}</label>
                <input
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2"
                  value={keyBaseUrl}
                  onChange={(e) => setKeyBaseUrl(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm mb-1">{uiCopy.settings(lang, "apiKey")}</label>
                <input
                  type="password"
                  autoComplete="off"
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2"
                  value={keyValue}
                  onChange={(e) => setKeyValue(e.target.value)}
                  placeholder={uiCopy.settings(lang, "keyPlaceholder")}
                />
              </div>
            </div>
            <button
              onClick={submitKey}
              className="mt-4 bg-blue-600 hover:bg-blue-700 rounded-lg px-5 py-2 font-medium"
            >
              {uiCopy.settings(lang, "saveKey")}
            </button>
            {keyMsg ? <p className="mt-3 text-sm text-gray-300">{keyMsg}</p> : null}
          </div>
        </section>
      )}

      {activeTab === "brand" && (
        <section className="bg-gray-800 rounded-lg p-6 border border-gray-700 space-y-4">
          <div>
            <h2 className="text-xl font-bold">{uiCopy.settings(lang, "brandTitle")}</h2>
            <p className="text-sm text-gray-400 mt-1">{uiCopy.settings(lang, "brandHelp")}</p>
          </div>
          {!brand || !brandPick ? (
            <div className="space-y-3">
              <p className="text-gray-400">
                {brandMsg ? "Chưa tải được brand pack." : "Đang tải brand pack…"}
              </p>
              {brandMsg && <p className="text-sm text-red-300">{brandMsg}</p>}
              <button
                type="button"
                className="px-4 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-sm"
                onClick={() => void loadBrandPack()}
              >
                Thử lại
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm text-blue-200">
                {brand.displayName} — {brand.tagline}
              </p>
              {(() => {
                const preview = brandPreview(brand);
                if (!preview) return null;
                return (
                  <div className="rounded-lg border border-gray-600 bg-gray-900/50 p-3 text-xs text-gray-300 space-y-1">
                    <div>
                      Visual: {preview.visual} · Language: {preview.language}
                    </div>
                    <div>{preview.counts}</div>
                    <div className="text-gray-400">{preview.tagline}</div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm mb-1" htmlFor="settings-brand">
                    Brand
                  </label>
                  <select
                    id="settings-brand"
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2"
                    value={brandPick.brandId}
                    onChange={async (e) => {
                      const pack = await fetchBrand(e.target.value);
                      setBrand(pack);
                      setBrandPick(defaultPickFromBrand(pack));
                    }}
                  >
                    {(brandList.length
                      ? brandList
                      : [{ id: brand.id, displayName: brand.displayName }]
                    ).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.displayName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm mb-1" htmlFor="settings-niche">
                    Niche
                  </label>
                  <select
                    id="settings-niche"
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2"
                    value={brandPick.nicheId}
                    onChange={(e) => setBrandPick({ ...brandPick, nicheId: e.target.value })}
                  >
                    {brand.niches.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.labelVi}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="text-xs text-gray-400 space-y-1">
                <p>
                  Tone: {brand.tone.energy} · {brand.tone.voice[0]}
                </p>
                <p className="text-gray-500">{uiCopy.settings(lang, "brandNoHook")}</p>
              </div>
              <button
                type="button"
                disabled={brandBusy}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-sm"
                onClick={async () => {
                  setBrandBusy(true);
                  setBrandMsg("");
                  try {
                    // Keep pack defaults for unused hook/template fields (API still accepts them).
                    const saved = await saveBrandPreference(brandPick);
                    if (saved.brand) {
                      setBrand(saved.brand);
                      setBrandPick(defaultPickFromBrand(saved.brand, saved.preference));
                    }
                    setBrandMsg(
                      `Đã lưu · ${saved.preference.brandId} / niche ${saved.preference.nicheId}`
                    );
                  } catch (e) {
                    setBrandMsg(e instanceof Error ? e.message : String(e));
                  } finally {
                    setBrandBusy(false);
                  }
                }}
              >
                Lưu brand preference
              </button>
              {brandMsg && <p className="text-sm text-blue-200">{brandMsg}</p>}
            </>
          )}
        </section>
      )}

      {activeTab === "providers" && (
        <section className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <h2 className="text-xl font-bold mb-4">{uiCopy.settings(lang, "providersTitle")}</h2>
          {loading ? (
            <div className="text-center py-8 text-gray-400">{uiCopy.settings(lang, "loading")}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="pb-3 font-medium">ID</th>
                    <th className="pb-3 font-medium">{uiCopy.settings(lang, "colName")}</th>
                    <th className="pb-3 font-medium">{uiCopy.settings(lang, "colType")}</th>
                    <th className="pb-3 font-medium">{uiCopy.settings(lang, "baseUrl")}</th>
                    <th className="pb-3 font-medium">{uiCopy.settings(lang, "colKey")}</th>
                    <th className="pb-3 font-medium">{uiCopy.settings(lang, "colStatus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {providers.map((p) => (
                    <tr key={p.id} className="border-b border-gray-800">
                      <td className="py-3 font-mono text-sm">{p.id}</td>
                      <td className="py-3 font-medium">{p.name}</td>
                      <td className="py-3 capitalize">{p.type}</td>
                      <td className="py-3 text-sm text-gray-400">{p.base_url}</td>
                      <td className="py-3">{p.has_api_key ? "set" : "—"}</td>
                      <td className="py-3">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${p.is_active ? "bg-green-600" : "bg-gray-600"}`}>
                          {p.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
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
          <h2 className="text-xl font-bold mb-4">{uiCopy.settings(lang, "budgetsTitle")}</h2>
          <p className="text-sm text-gray-400 mb-4">{uiCopy.settings(lang, "budgetsHelp")}</p>
          {loading ? (
            <div className="text-center py-8 text-gray-400">{uiCopy.settings(lang, "loading")}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="pb-3 font-medium">{uiCopy.settings(lang, "colName")}</th>
                    <th className="pb-3 font-medium">{uiCopy.settings(lang, "colLimit")}</th>
                    <th className="pb-3 font-medium">{uiCopy.settings(lang, "colStatus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {budgets.map((b) => (
                    <tr key={b.id} className="border-b border-gray-800">
                      <td className="py-3">{b.name || "—"}</td>
                      <td className="py-3">
                        {Number.isFinite(b.limit_cents)
                          ? `$${(b.limit_cents / 100).toFixed(2)}`
                          : "—"}
                      </td>
                      <td className="py-3">{b.is_active ? "Active" : "Inactive"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === "system" && (
        <section className="bg-gray-800 rounded-lg p-6 border border-gray-700 space-y-4">
          <h2 className="text-xl font-bold">{uiCopy.settings(lang, "systemTitle")}</h2>
          <p className="text-gray-400 text-sm">
            COST_MODE=free_only · daily target ~20 · spentCents must stay $0 · no TikTok publish.
            Soft caps: see <code className="text-gray-300">docs/FREE_IMAGE_SOFT_CAPS.md</code>.
            Background loop: set <code className="text-gray-300">DAILY_AUTO_PRODUCE=1</code> (interval{" "}
            <code className="text-gray-300">DAILY_AUTO_INTERVAL_MS</code>, default 30m) — skips/pauses when
            quota exhausted.
          </p>
          <div className="rounded-lg border border-gray-700 bg-gray-900/40 p-3 text-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">Backend /health stamp</h3>
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-xs"
                onClick={async () => {
                  setHealthMsg("");
                  try {
                    const res = await fetch("/api/health", { cache: "no-store" });
                    const { ok, status, data } = await parseFetchJson<{
                      error?: string;
                      dirty?: boolean;
                      status?: string;
                      version?: string;
                      commitShort?: string | null;
                      branch?: string | null;
                      startedAt?: string;
                    }>(res);
                    if (!ok) throw new Error(data?.error || `HTTP ${status}`);
                    setHealthStamp(data);
                    setHealthMsg(
                      data?.dirty
                        ? "BE reachable · working tree dirty"
                        : "BE reachable"
                    );
                  } catch (e) {
                    setHealthStamp(null);
                    setHealthMsg(e instanceof Error ? e.message : String(e));
                  }
                }}
              >
                Refresh health
              </button>
            </div>
            {healthStamp ? (
              <dl className="grid gap-1 font-mono text-xs text-gray-300 sm:grid-cols-2">
                <div>status: {healthStamp.status || "—"}</div>
                <div>version: {healthStamp.version || "—"}</div>
                <div>commit: {healthStamp.commitShort || "—"}</div>
                <div>branch: {healthStamp.branch || "—"}</div>
                <div>dirty: {String(healthStamp.dirty ?? "—")}</div>
                <div>
                  started:{" "}
                  {(() => {
                    if (!healthStamp.startedAt) return "—";
                    const t = new Date(healthStamp.startedAt).getTime();
                    return Number.isFinite(t) ? new Date(t).toLocaleString("vi-VN") : "—";
                  })()}
                </div>
              </dl>
            ) : (
              <p className="text-xs text-gray-500">Chưa probe — bấm Refresh health.</p>
            )}
            {healthMsg && <p className="text-xs text-blue-200">{healthMsg}</p>}
          </div>
          <div className="rounded-lg border border-gray-700 bg-gray-900/40 p-3 text-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">Host resources (/api/ops/resources)</h3>
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-xs"
                onClick={async () => {
                  setOpsMsg("");
                  try {
                    const res = await fetch("/api/ops/resources", { cache: "no-store" });
                    const { ok, status, data } = await parseFetchJson<{
                      error?: string;
                      freemem?: number;
                      totalmem?: number;
                      rss?: number;
                      diskFreeMb?: number | null;
                      diskSource?: string;
                      diskReason?: string | null;
                      uptime?: number;
                      node?: string;
                      gpuClaim?: string;
                      preflightEnabled?: boolean;
                    }>(res);
                    if (!ok) throw new Error(data?.error || `HTTP ${status}`);
                    setOpsResources(data);
                    setOpsMsg("Live readings from BE");
                  } catch (e) {
                    setOpsResources(null);
                    setOpsMsg(e instanceof Error ? e.message : String(e));
                  }
                }}
              >
                Refresh resources
              </button>
            </div>
            {opsResources ? (
              <dl className="grid gap-1 font-mono text-xs text-gray-300 sm:grid-cols-2">
                <div>
                  freemem:{" "}
                  {Number.isFinite(opsResources.freemem)
                    ? `${(opsResources.freemem! / (1024 * 1024)).toFixed(0)} MB`
                    : "—"}
                </div>
                <div>
                  totalmem:{" "}
                  {Number.isFinite(opsResources.totalmem)
                    ? `${(opsResources.totalmem! / (1024 * 1024)).toFixed(0)} MB`
                    : "—"}
                </div>
                <div>
                  rss:{" "}
                  {Number.isFinite(opsResources.rss)
                    ? `${(opsResources.rss! / (1024 * 1024)).toFixed(0)} MB`
                    : "—"}
                </div>
                <div>
                  disk free:{" "}
                  {opsResources.diskFreeMb != null && Number.isFinite(opsResources.diskFreeMb)
                    ? `${opsResources.diskFreeMb.toFixed(0)} MB`
                    : opsResources.diskReason || "unknown"}
                </div>
                <div>disk source: {opsResources.diskSource || "—"}</div>
                <div>
                  uptime:{" "}
                  {Number.isFinite(opsResources.uptime)
                    ? `${Math.floor(opsResources.uptime!)}s`
                    : "—"}
                </div>
                <div>node: {opsResources.node || "—"}</div>
                <div>gpuClaim: {opsResources.gpuClaim || "—"}</div>
                <div>preflight: {String(opsResources.preflightEnabled ?? "—")}</div>
              </dl>
            ) : (
              <p className="text-xs text-gray-500">Chưa probe — bấm Refresh resources.</p>
            )}
            {opsMsg && <p className="text-xs text-blue-200">{opsMsg}</p>}
          </div>

          <div className="rounded-lg border border-gray-700 bg-gray-900/40 p-3 text-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">Autonomous Ops (/api/ops/autonomous)</h3>
              <button
                type="button"
                disabled={autonomousBusy}
                className="px-3 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-xs"
                onClick={async () => {
                  setAutonomousBusy(true);
                  setAutonomousMsg("");
                  try {
                    const res = await fetch("/api/ops/autonomous", { cache: "no-store" });
                    const { ok, status, data } = await parseFetchJson<{
                      error?: string;
                      emergencyStopped?: boolean;
                      globalPaused?: boolean;
                      autoLoopActive?: boolean;
                      dbIntegrity?: { ok?: boolean; result?: string };
                      workers?: unknown[];
                      scheduler?: { remaining?: number; paused?: boolean; target?: number };
                      hardware?: { cpuModel?: string; logicalCpus?: number };
                    }>(res);
                    if (!ok) throw new Error(data?.error || `HTTP ${status}`);
                    setAutonomousSnap(data);
                    setAutonomousMsg("Live snapshot from BE");
                  } catch (e) {
                    setAutonomousSnap(null);
                    setAutonomousMsg(e instanceof Error ? e.message : String(e));
                  } finally {
                    setAutonomousBusy(false);
                  }
                }}
              >
                Refresh
              </button>
            </div>
            <p className="text-xs text-gray-500">
              Control plane for pause / emergency stop / backup verify. Heal demos with{" "}
              <code className="text-gray-300">mocked=true</code> are labeled mocked — never claimed as
              real recovery. Jobs page stays monitor-only.
            </p>
            {autonomousSnap ? (
              <dl className="grid gap-1 font-mono text-xs text-gray-300 sm:grid-cols-2">
                <div>emergencyStopped: {String(autonomousSnap.emergencyStopped ?? "—")}</div>
                <div>globalPaused: {String(autonomousSnap.globalPaused ?? "—")}</div>
                <div>autoLoopActive: {String(autonomousSnap.autoLoopActive ?? "—")}</div>
                <div>
                  dbIntegrity.ok:{" "}
                  {autonomousSnap.dbIntegrity?.ok == null
                    ? "—"
                    : String(autonomousSnap.dbIntegrity.ok)}
                </div>
                <div>
                  workers:{" "}
                  {Array.isArray(autonomousSnap.workers) ? autonomousSnap.workers.length : "—"}
                </div>
                <div>
                  scheduler.remaining:{" "}
                  {typeof autonomousSnap.scheduler?.remaining === "number" &&
                  Number.isFinite(autonomousSnap.scheduler.remaining)
                    ? autonomousSnap.scheduler.remaining
                    : "—"}
                </div>
                <div className="sm:col-span-2">
                  cpu: {autonomousSnap.hardware?.cpuModel || "—"} (
                  {autonomousSnap.hardware?.logicalCpus ?? "—"} logical)
                </div>
              </dl>
            ) : (
              <p className="text-xs text-gray-500">Chưa probe — bấm Refresh.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["Pause", "/api/ops/pause", false],
                  ["Resume", "/api/ops/resume", false],
                  ["Emergency Stop", "/api/ops/emergency-stop", true],
                  ["Clear Emergency", "/api/ops/emergency-clear", false],
                  ["Backup Verify", "/api/ops/backup-verify", false],
                ] as const
              ).map(([label, endpoint, needsConfirm]) => (
                <button
                  key={endpoint}
                  type="button"
                  disabled={autonomousBusy}
                  className={`px-3 py-1.5 rounded-lg text-xs disabled:opacity-50 ${
                    needsConfirm
                      ? "bg-red-800 hover:bg-red-700"
                      : "bg-gray-700 hover:bg-gray-600"
                  }`}
                  onClick={async () => {
                    if (
                      needsConfirm &&
                      !window.confirm(
                        "Emergency Stop will pause quota, stop auto-loop, and kill tracked children. Continue?"
                      )
                    ) {
                      return;
                    }
                    setAutonomousBusy(true);
                    setAutonomousMsg("");
                    try {
                      const res = await fetch(endpoint, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(
                          endpoint === "/api/ops/resume"
                            ? { restartAutoLoop: false }
                            : endpoint === "/api/ops/emergency-stop"
                              ? { reason: "dashboard_settings" }
                              : {}
                        ),
                      });
                      const { ok, status, data } = await parseFetchJson<Record<string, unknown> & {
                        error?: string;
                        emergencyStopped?: boolean;
                        integrity?: { ok?: boolean };
                      }>(res);
                      if (!ok) throw new Error(data?.error || `HTTP ${status}`);
                      if (endpoint === "/api/ops/backup-verify") {
                        setAutonomousMsg(
                          `Backup verify · integrity.ok=${String(
                            (data as { integrity?: { ok?: boolean } }).integrity?.ok ?? "—"
                          )}`
                        );
                      } else {
                        setAutonomousSnap(data as typeof autonomousSnap);
                        setAutonomousMsg(`${label} ok`);
                      }
                    } catch (e) {
                      setAutonomousMsg(e instanceof Error ? e.message : String(e));
                    } finally {
                      setAutonomousBusy(false);
                    }
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {autonomousMsg && <p className="text-xs text-blue-200">{autonomousMsg}</p>}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={autoBusy}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-sm"
              onClick={async () => {
                setAutoBusy(true);
                setAutoMsg("");
                setDailyPlan(null);
                try {
                  const res = await fetch("/api/scheduler/daily", { cache: "no-store" });
                  const { ok, status, data } = await parseFetchJson<{
                    canProduce?: boolean;
                    remaining?: number;
                    target?: number;
                    reason?: string;
                    error?: string;
                  }>(res);
                  if (!ok) throw new Error(data.error || `HTTP ${status}`);
                  setDailyPlan(data);
                  const rem =
                    typeof data.remaining === "number" && Number.isFinite(data.remaining)
                      ? data.remaining
                      : "—";
                  const tgt =
                    typeof data.target === "number" && Number.isFinite(data.target) ? data.target : "—";
                  setAutoMsg(
                    data.canProduce
                      ? `Ready — remaining ${rem}/${tgt}`
                      : `Paused/blocked — ${data.reason || "see plan"}`
                  );
                } catch (e) {
                  setDailyPlan(null);
                  setAutoMsg(e instanceof Error ? e.message : String(e));
                } finally {
                  setAutoBusy(false);
                }
              }}
            >
              Refresh daily plan
            </button>
            <button
              type="button"
              disabled={autoBusy}
              className="px-4 py-2 rounded-lg bg-green-700 hover:bg-green-600 disabled:opacity-50 text-sm"
              onClick={async () => {
                setAutoBusy(true);
                setAutoMsg("Running 1 auto video (free 9-agent)…");
                try {
                  const res = await fetch("/api/scheduler/daily/run", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ count: 1, language: "vi" }),
                  });
                  const { ok, status, data } = await parseFetchJson<{
                    error?: string;
                    produced?: string[];
                    plan?: typeof dailyPlan;
                    skippedReason?: string;
                  }>(res);
                  if (!ok) throw new Error(data.error || `HTTP ${status}`);
                  const n = (data.produced || []).length;
                  setDailyPlan(data.plan || null);
                  setAutoMsg(
                    n
                      ? `Produced ${n}: ${(data.produced || [])[0] || ""}`
                      : `No produce — ${data.skippedReason || data.plan?.reason || "paused"}`
                  );
                } catch (e) {
                  setDailyPlan(null);
                  setAutoMsg(e instanceof Error ? e.message : String(e));
                } finally {
                  setAutoBusy(false);
                }
              }}
            >
              Run 1 auto video
            </button>
            <button
              type="button"
              disabled={autoBusy}
              className="px-4 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-sm"
              onClick={async () => {
                setAutoBusy(true);
                setAutoMsg("");
                try {
                  const res = await fetch("/api/scheduler/daily/resume", { method: "POST" });
                  const { ok, status, data } = await parseFetchJson<{
                    resumed?: boolean;
                    plan?: typeof dailyPlan;
                    error?: string;
                  }>(res);
                  if (!ok) throw new Error(data.error || `HTTP ${status}`);
                  setDailyPlan(data.plan || null);
                  setAutoMsg(
                    data.resumed
                      ? "Resumed daily produce"
                      : `Still paused — ${data.plan?.reason || "target reached? Use Extend +5"}`
                  );
                } catch (e) {
                  setDailyPlan(null);
                  setAutoMsg(e instanceof Error ? e.message : String(e));
                } finally {
                  setAutoBusy(false);
                }
              }}
              >
              Resume if paused
            </button>
            <button
              type="button"
              disabled={autoBusy}
              className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-600 disabled:opacity-50 text-sm"
              title="Raise daily target by 5 and clear pause (still $0 free_only)"
              onClick={async () => {
                setAutoBusy(true);
                setAutoMsg("");
                try {
                  const res = await fetch("/api/scheduler/daily/resume", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ extendBy: 5 }),
                  });
                  const { ok, status, data } = await parseFetchJson<{
                    resumed?: boolean;
                    extendedBy?: number;
                    plan?: typeof dailyPlan;
                    error?: string;
                  }>(res);
                  if (!ok) throw new Error(data.error || `HTTP ${status}`);
                  setDailyPlan(data.plan || null);
                  const rem =
                    typeof data.plan?.remaining === "number" && Number.isFinite(data.plan.remaining)
                      ? data.plan.remaining
                      : "—";
                  const tgt =
                    typeof data.plan?.target === "number" && Number.isFinite(data.plan.target)
                      ? data.plan.target
                      : "—";
                  const ext =
                    typeof data.extendedBy === "number" && Number.isFinite(data.extendedBy)
                      ? data.extendedBy
                      : 5;
                  setAutoMsg(
                    data.resumed
                      ? `Extended +${ext} → remaining ${rem}/${tgt}`
                      : `Extend applied but still blocked — ${data.plan?.reason || "see plan"}`
                  );
                } catch (e) {
                  setDailyPlan(null);
                  setAutoMsg(e instanceof Error ? e.message : String(e));
                } finally {
                  setAutoBusy(false);
                }
              }}
            >
              Extend +5 & resume
            </button>
          </div>
          {autoMsg && <p className="text-sm text-blue-200">{autoMsg}</p>}
          {dailyPlan && (
            <pre className="text-xs text-gray-400 overflow-auto bg-gray-900/50 p-3 rounded-lg">
              {JSON.stringify(dailyPlan, null, 2)}
            </pre>
          )}

          <div className="border-t border-gray-700 pt-4 space-y-3">
            <h3 className="text-lg font-semibold">Publisher dry-run</h3>
            <p className="text-sm text-gray-400">
              Gọi <code className="text-gray-300">POST /api/publish</code> với{" "}
              <code className="text-gray-300">dryRun=true</code>. Free path không bao giờ post
              TikTok — kỳ vọng <code className="text-gray-300">success=false</code>.
            </p>
            <label className="block text-sm text-gray-400">
              Video job ID
              <input
                className="mt-1 w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 font-mono text-sm text-white"
                value={dryRunJobId}
                onChange={(e) => setDryRunJobId(e.target.value)}
                placeholder="job-free-…"
              />
            </label>
            <button
              type="button"
              disabled={dryRunBusy || !dryRunJobId.trim()}
              className="px-4 py-2 rounded-lg bg-slate-600 hover:bg-slate-500 disabled:opacity-50 text-sm"
              onClick={async () => {
                setDryRunBusy(true);
                setDryRunMsg("");
                try {
                  const { buildPublisherDryRunBody, interpretPublisherDryRun } = await import(
                    "@/lib/publisherDryRun"
                  );
                  const res = await fetch("/api/publish", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(buildPublisherDryRunBody(dryRunJobId)),
                  });
                  const { ok, status, data } = await parseFetchJson<Record<string, unknown> & {
                    error?: string;
                  }>(res);
                  const view = interpretPublisherDryRun(data, ok);
                  if (!view.ok) {
                    throw new Error(data?.error || view.summary || `HTTP ${status}`);
                  }
                  setDryRunMsg(view.summary + (view.reason ? ` · ${view.reason}` : ""));
                } catch (e) {
                  setDryRunMsg(e instanceof Error ? e.message : String(e));
                } finally {
                  setDryRunBusy(false);
                }
              }}
            >
              {dryRunBusy ? "Dry-running…" : "Dry-run publish (no TikTok)"}
            </button>
            {dryRunMsg && <p className="text-sm text-blue-200">{dryRunMsg}</p>}
          </div>
        </section>
      )}
    </main>
  );
}
