/**
 * M8.11 Revenue Mode — dual path:
 *  (1) Funnel: Valid 9:16 CREATE shorts → link-in-bio → digital product
 *  (3) SaaS: sell the video factory via plans + render credits
 *
 * Honesty: Stripe is NOT live-charged here. Local ledger only until
 * M811_STRIPE_* is wired. Never invent TikTok/AdSense revenue numbers.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.resolve(MODULE_DIR, "../../data/m811_revenue");

export type SaasPlanId = "free" | "starter" | "pro";

export interface SaasPlan {
  id: SaasPlanId;
  name: string;
  priceUsd: number;
  creditsPerMonth: number;
}

export interface FunnelConfig {
  enabled: boolean;
  productName: string;
  /** Empty until operator sets M811_FUNNEL_PRODUCT_URL or PATCH config. */
  productUrl: string;
  ctaVi: string;
  ctaEn: string;
  bioHintVi: string;
  bioHintEn: string;
  utmSource: string;
}

export interface SaasConfig {
  enabled: boolean;
  /** When true, create is rejected at 0 credits. Default false so factory keeps working. */
  enforceCredits: boolean;
  stripeConnected: boolean;
  defaultPlanId: SaasPlanId;
  plans: SaasPlan[];
}

export interface RevenueConfig {
  schemaVersion: 1;
  funnel: FunnelConfig;
  saas: SaasConfig;
  updatedAt: string;
}

export interface TenantRevenueState {
  tenantId: string;
  planId: SaasPlanId;
  creditsRemaining: number;
  creditsUsedThisPeriod: number;
  periodStartIso: string;
  updatedAt: string;
}

export type RevenueLedgerKind =
  | "funnel_impression"
  | "funnel_click"
  | "funnel_sale"
  | "saas_credit_consume"
  | "saas_credit_refund"
  | "saas_plan_change"
  | "saas_credit_grant";

export interface RevenueLedgerEvent {
  ts: string;
  kind: RevenueLedgerKind;
  tenantId: string;
  jobId?: string;
  amountUsd?: number;
  creditsDelta?: number;
  note?: string;
  meta?: Record<string, unknown>;
}

export interface FunnelCaptionPack {
  enabled: boolean;
  productConfigured: boolean;
  productName: string;
  productUrl: string;
  ctaLine: string;
  bioHint: string;
  trackingUrl: string | null;
  captionSuffix: string;
  hashtags: string[];
  /** Honest operator hint for review / Singularity apply waves */
  reviewHint?: string | null;
}

export interface RevenueStatusSnapshot {
  mode: "funnel+saas";
  honestLabel: string;
  funnel: {
    enabled: boolean;
    productConfigured: boolean;
    productName: string;
    productUrl: string;
    ctaVi: string;
  };
  saas: {
    enabled: boolean;
    enforceCredits: boolean;
    stripeConnected: boolean;
    liveChargesEnabled: false;
    planId: SaasPlanId;
    planName: string;
    priceUsd: number;
    creditsRemaining: number;
    creditsUsedThisPeriod: number;
    creditsPerMonth: number;
  };
  ledger: {
    funnelImpressions: number;
    funnelClicks: number;
    funnelSales: number;
    funnelRevenueUsdRecorded: number;
    saasCreditsConsumed: number;
  };
  nextActions: string[];
}

const DEFAULT_PLANS: SaasPlan[] = [
  { id: "free", name: "Free", priceUsd: 0, creditsPerMonth: 30 },
  { id: "starter", name: "Starter", priceUsd: 19, creditsPerMonth: 120 },
  { id: "pro", name: "Pro", priceUsd: 49, creditsPerMonth: 500 },
];

function nowIso(): string {
  return new Date().toISOString();
}

function envFlag(name: string): boolean {
  const v = (process.env[name] || "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

function defaultConfig(): RevenueConfig {
  const productUrl = (process.env.M811_FUNNEL_PRODUCT_URL || "").trim();
  return {
    schemaVersion: 1,
    funnel: {
      enabled: !envFlag("M811_FUNNEL_DISABLED"),
      productName: (process.env.M811_FUNNEL_PRODUCT_NAME || "MathBits STEM Pack").trim(),
      productUrl,
      ctaVi: "Muốn học sâu hơn? Link trong bio 👇",
      ctaEn: "Want the full pack? Link in bio 👇",
      bioHintVi: "Dán link sản phẩm vào TikTok / YouTube bio trước khi đăng.",
      bioHintEn: "Paste the product link into TikTok / YouTube bio before posting.",
      utmSource: "mathbits_short",
    },
    saas: {
      enabled: !envFlag("M811_SAAS_DISABLED"),
      enforceCredits: envFlag("M811_SAAS_ENFORCE_CREDITS"),
      stripeConnected: false,
      defaultPlanId: "free",
      plans: DEFAULT_PLANS.map((p) => ({ ...p })),
    },
    updatedAt: nowIso(),
  };
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, value: unknown): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf8");
}

function appendJsonl(filePath: string, row: unknown): void {
  ensureDir(path.dirname(filePath));
  fs.appendFileSync(filePath, `${JSON.stringify(row)}\n`, "utf8");
}

function readJsonl(filePath: string): RevenueLedgerEvent[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    return fs
      .readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => JSON.parse(l) as RevenueLedgerEvent);
  } catch {
    return [];
  }
}

export class M811RevenueMode {
  readonly dataDir: string;
  private readonly configPath: string;
  private readonly statePath: string;
  private readonly ledgerPath: string;

  constructor(dataDir: string = process.env.M811_REVENUE_DATA_DIR?.trim() || DEFAULT_DATA_DIR) {
    this.dataDir = dataDir;
    this.configPath = path.join(dataDir, "config.json");
    this.statePath = path.join(dataDir, "tenants.json");
    this.ledgerPath = path.join(dataDir, "ledger.jsonl");
    this.ensureBootstrapped();
  }

  private ensureBootstrapped(): void {
    ensureDir(this.dataDir);
    if (!fs.existsSync(this.configPath)) {
      writeJsonFile(this.configPath, defaultConfig());
    } else {
      // Refresh product URL from env when set (ops override without wiping file).
      const cfg = this.getConfig();
      const envUrl = (process.env.M811_FUNNEL_PRODUCT_URL || "").trim();
      if (envUrl && cfg.funnel.productUrl !== envUrl) {
        cfg.funnel.productUrl = envUrl;
        cfg.updatedAt = nowIso();
        writeJsonFile(this.configPath, cfg);
      }
      if (envFlag("M811_SAAS_ENFORCE_CREDITS") && !cfg.saas.enforceCredits) {
        cfg.saas.enforceCredits = true;
        cfg.updatedAt = nowIso();
        writeJsonFile(this.configPath, cfg);
      }
    }
    if (!fs.existsSync(this.statePath)) {
      writeJsonFile(this.statePath, { tenants: {} as Record<string, TenantRevenueState> });
    }
  }

  getConfig(): RevenueConfig {
    const base = defaultConfig();
    const loaded = readJsonFile<Partial<RevenueConfig>>(this.configPath, base);
    return {
      schemaVersion: 1,
      funnel: { ...base.funnel, ...(loaded.funnel || {}) },
      saas: {
        ...base.saas,
        ...(loaded.saas || {}),
        plans:
          Array.isArray(loaded.saas?.plans) && loaded.saas!.plans!.length > 0
            ? loaded.saas!.plans!
            : base.saas.plans,
      },
      updatedAt: loaded.updatedAt || base.updatedAt,
    };
  }

  updateConfig(patch: {
    funnel?: Partial<FunnelConfig>;
    saas?: Partial<Omit<SaasConfig, "plans">> & { plans?: SaasPlan[] };
  }): RevenueConfig {
    const cfg = this.getConfig();
    if (patch.funnel) cfg.funnel = { ...cfg.funnel, ...patch.funnel };
    if (patch.saas) {
      const { plans, ...rest } = patch.saas;
      cfg.saas = { ...cfg.saas, ...rest };
      if (plans) cfg.saas.plans = plans;
    }
    cfg.updatedAt = nowIso();
    writeJsonFile(this.configPath, cfg);
    return cfg;
  }

  private loadTenants(): Record<string, TenantRevenueState> {
    const raw = readJsonFile<{ tenants?: Record<string, TenantRevenueState> }>(this.statePath, {
      tenants: {},
    });
    return raw.tenants || {};
  }

  private saveTenants(tenants: Record<string, TenantRevenueState>): void {
    writeJsonFile(this.statePath, { tenants });
  }

  private findPlan(planId: SaasPlanId, cfg = this.getConfig()): SaasPlan {
    return cfg.saas.plans.find((p) => p.id === planId) || cfg.saas.plans[0]!;
  }

  getOrCreateTenant(tenantId: string): TenantRevenueState {
    const tenants = this.loadTenants();
    const existing = tenants[tenantId];
    if (existing) return existing;
    const cfg = this.getConfig();
    const plan = this.findPlan(cfg.saas.defaultPlanId, cfg);
    const created: TenantRevenueState = {
      tenantId,
      planId: plan.id,
      creditsRemaining: plan.creditsPerMonth,
      creditsUsedThisPeriod: 0,
      periodStartIso: nowIso(),
      updatedAt: nowIso(),
    };
    tenants[tenantId] = created;
    this.saveTenants(tenants);
    this.appendLedger({
      ts: nowIso(),
      kind: "saas_credit_grant",
      tenantId,
      creditsDelta: plan.creditsPerMonth,
      note: `Bootstrap ${plan.id} plan credits`,
    });
    return created;
  }

  setTenantPlan(tenantId: string, planId: SaasPlanId): TenantRevenueState {
    const cfg = this.getConfig();
    const plan = this.findPlan(planId, cfg);
    const tenants = this.loadTenants();
    const prev = tenants[tenantId] || this.getOrCreateTenant(tenantId);
    const next: TenantRevenueState = {
      ...prev,
      planId: plan.id,
      creditsRemaining: plan.creditsPerMonth,
      creditsUsedThisPeriod: 0,
      periodStartIso: nowIso(),
      updatedAt: nowIso(),
    };
    tenants[tenantId] = next;
    this.saveTenants(tenants);
    this.appendLedger({
      ts: nowIso(),
      kind: "saas_plan_change",
      tenantId,
      creditsDelta: plan.creditsPerMonth,
      amountUsd: plan.priceUsd,
      note: `Plan set to ${plan.id} (local ledger; Stripe NOT charged)`,
      meta: { stripeConnected: cfg.saas.stripeConnected, liveChargesEnabled: false },
    });
    return next;
  }

  appendLedger(event: RevenueLedgerEvent): void {
    appendJsonl(this.ledgerPath, event);
  }

  listLedger(limit = 200): RevenueLedgerEvent[] {
    const rows = readJsonl(this.ledgerPath);
    return rows.slice(-Math.max(1, limit));
  }

  /** Build caption packaging for funnel path (1). */
  buildFunnelCaptionPack(language = "vi"): FunnelCaptionPack {
    const cfg = this.getConfig();
    const vi = language.toLowerCase().startsWith("vi");
    const enabled = cfg.funnel.enabled;
    const productUrl = (cfg.funnel.productUrl || "").trim();
    const productConfigured = /^https?:\/\//i.test(productUrl);
    const trackingUrl = productConfigured
      ? `${productUrl}${productUrl.includes("?") ? "&" : "?"}utm_source=${encodeURIComponent(cfg.funnel.utmSource)}&utm_medium=short&utm_campaign=mathbits`
      : null;
    const ctaLine = vi ? cfg.funnel.ctaVi : cfg.funnel.ctaEn;
    const bioHint = vi ? cfg.funnel.bioHintVi : cfg.funnel.bioHintEn;
    const hashtags = vi
      ? ["#MathBitsPack", "#HocSTEM", "#LinkInBio"]
      : ["#MathBitsPack", "#STEMPack", "#LinkInBio"];
    const captionSuffix = !enabled
      ? ""
      : [
          "",
          ctaLine,
          productConfigured ? `Pack: ${cfg.funnel.productName}` : vi ? "(Chưa gắn link sản phẩm — set M811_FUNNEL_PRODUCT_URL)" : "(Product URL missing — set M811_FUNNEL_PRODUCT_URL)",
          productConfigured ? `URL: ${trackingUrl}` : "",
        ]
          .filter(Boolean)
          .join("\n");
    const reviewHint = !enabled
      ? null
      : productConfigured
        ? null
        : "Product URL missing — set M811_FUNNEL_PRODUCT_URL (Singularity revenue wave)";
    return {
      enabled,
      productConfigured,
      productName: cfg.funnel.productName,
      productUrl,
      ctaLine,
      bioHint,
      trackingUrl,
      captionSuffix,
      hashtags,
      reviewHint,
    };
  }

  recordFunnelImpression(params: { tenantId: string; jobId: string; topic?: string }): void {
    const cfg = this.getConfig();
    if (!cfg.funnel.enabled) return;
    this.appendLedger({
      ts: nowIso(),
      kind: "funnel_impression",
      tenantId: params.tenantId,
      jobId: params.jobId,
      note: "post_ready caption packaged with funnel CTA",
      meta: {
        topic: params.topic || null,
        productConfigured: Boolean(cfg.funnel.productUrl),
      },
    });
  }

  recordFunnelClick(params: { tenantId: string; note?: string }): void {
    this.appendLedger({
      ts: nowIso(),
      kind: "funnel_click",
      tenantId: params.tenantId,
      note: params.note || "manual click recorded",
    });
  }

  recordFunnelSale(params: {
    tenantId: string;
    amountUsd: number;
    note?: string;
    jobId?: string;
  }): RevenueLedgerEvent {
    const amountUsd = Math.max(0, Number(params.amountUsd) || 0);
    const event: RevenueLedgerEvent = {
      ts: nowIso(),
      kind: "funnel_sale",
      tenantId: params.tenantId,
      jobId: params.jobId,
      amountUsd,
      note: params.note || "manual funnel sale recorded (honest local ledger)",
    };
    this.appendLedger(event);
    return event;
  }

  /**
   * Consume 1 render credit for SaaS path (3).
   * Returns ok=false when enforceCredits and balance is 0.
   */
  consumeRenderCredit(params: {
    tenantId: string;
    jobId: string;
  }): { ok: boolean; enforced: boolean; state: TenantRevenueState; error?: string } {
    const cfg = this.getConfig();
    const state = this.getOrCreateTenant(params.tenantId);
    // Idempotent per job: retry/resume of same job never consumes twice.
    const netForJob = this.listLedger(5000)
      .filter((e) => e.tenantId === params.tenantId && e.jobId === params.jobId)
      .reduce((sum, e) => sum + (e.creditsDelta || 0), 0);
    if (netForJob < 0) return { ok: true, enforced: cfg.saas.enforceCredits, state };
    if (!cfg.saas.enabled) {
      return { ok: true, enforced: false, state };
    }
    if (state.creditsRemaining <= 0) {
      if (cfg.saas.enforceCredits) {
        return {
          ok: false,
          enforced: true,
          state,
          error: "SAAS_CREDITS_EXHAUSTED: upgrade plan or set M811_SAAS_ENFORCE_CREDITS=0",
        };
      }
      // Soft mode: allow render but log zero-balance consume attempt
      this.appendLedger({
        ts: nowIso(),
        kind: "saas_credit_consume",
        tenantId: params.tenantId,
        jobId: params.jobId,
        creditsDelta: 0,
        note: "soft-mode consume at 0 credits (enforceCredits=false)",
      });
      return { ok: true, enforced: false, state };
    }

    const tenants = this.loadTenants();
    const next: TenantRevenueState = {
      ...state,
      creditsRemaining: state.creditsRemaining - 1,
      creditsUsedThisPeriod: state.creditsUsedThisPeriod + 1,
      updatedAt: nowIso(),
    };
    tenants[params.tenantId] = next;
    this.saveTenants(tenants);
    this.appendLedger({
      ts: nowIso(),
      kind: "saas_credit_consume",
      tenantId: params.tenantId,
      jobId: params.jobId,
      creditsDelta: -1,
      note: "render credit consumed",
    });
    return { ok: true, enforced: cfg.saas.enforceCredits, state: next };
  }

  /** Refund a consumed credit when its job fails/cancels. Idempotent per job. */
  refundRenderCredit(params: { tenantId: string; jobId: string }): boolean {
    const net = this.listLedger(5000)
      .filter((e) => e.tenantId === params.tenantId && e.jobId === params.jobId)
      .reduce((sum, e) => sum + (e.creditsDelta || 0), 0);
    if (net >= 0) return false;
    const state = this.getOrCreateTenant(params.tenantId);
    const tenants = this.loadTenants();
    tenants[params.tenantId] = {
      ...state,
      creditsRemaining: state.creditsRemaining + 1,
      creditsUsedThisPeriod: Math.max(0, state.creditsUsedThisPeriod - 1),
      updatedAt: nowIso(),
    };
    this.saveTenants(tenants);
    this.appendLedger({
      ts: nowIso(), kind: "saas_credit_refund", tenantId: params.tenantId,
      jobId: params.jobId, creditsDelta: 1, note: "render credit refunded (job did not complete)",
    });
    return true;
  }

  getStatus(tenantId: string): RevenueStatusSnapshot {
    const cfg = this.getConfig();
    const tenant = this.getOrCreateTenant(tenantId);
    const plan = this.findPlan(tenant.planId, cfg);
    const ledger = this.listLedger(5000);
    const forTenant = ledger.filter((e) => e.tenantId === tenantId);
    const funnelImpressions = forTenant.filter((e) => e.kind === "funnel_impression").length;
    const funnelClicks = forTenant.filter((e) => e.kind === "funnel_click").length;
    const sales = forTenant.filter((e) => e.kind === "funnel_sale");
    const funnelRevenueUsdRecorded = sales.reduce((s, e) => s + (Number(e.amountUsd) || 0), 0);
    const saasCreditsConsumed = forTenant.filter(
      (e) => e.kind === "saas_credit_consume" && (e.creditsDelta || 0) < 0
    ).length;

    const nextActions: string[] = [];
    if (cfg.funnel.enabled && !cfg.funnel.productUrl) {
      nextActions.push("Set M811_FUNNEL_PRODUCT_URL (Gumroad/Ko-fi/course link) to activate funnel monetization.");
    }
    if (cfg.funnel.enabled && cfg.funnel.productUrl) {
      nextActions.push("Paste product URL into TikTok/YouTube bio; publish shorts with post_ready CTA.");
    }
    if (!cfg.saas.stripeConnected) {
      nextActions.push("Stripe NOT connected — SaaS plan changes are local ledger only (no live charges).");
    }
    if (tenant.creditsRemaining <= 5) {
      nextActions.push(`Credits low (${tenant.creditsRemaining}). Upgrade plan via POST /api/v1/revenue/saas/plan.`);
    }

    return {
      mode: "funnel+saas",
      honestLabel:
        "Valid 9:16 CREATE local revenue ledger + caption funnel. No invented ad/Creator Fund revenue. Stripe live charges disabled.",
      funnel: {
        enabled: cfg.funnel.enabled,
        productConfigured: Boolean(cfg.funnel.productUrl && /^https?:\/\//i.test(cfg.funnel.productUrl)),
        productName: cfg.funnel.productName,
        productUrl: cfg.funnel.productUrl,
        ctaVi: cfg.funnel.ctaVi,
      },
      saas: {
        enabled: cfg.saas.enabled,
        enforceCredits: cfg.saas.enforceCredits,
        stripeConnected: cfg.saas.stripeConnected,
        liveChargesEnabled: false,
        planId: plan.id,
        planName: plan.name,
        priceUsd: plan.priceUsd,
        creditsRemaining: tenant.creditsRemaining,
        creditsUsedThisPeriod: tenant.creditsUsedThisPeriod,
        creditsPerMonth: plan.creditsPerMonth,
      },
      ledger: {
        funnelImpressions,
        funnelClicks,
        funnelSales: sales.length,
        funnelRevenueUsdRecorded,
        saasCreditsConsumed,
      },
      nextActions,
    };
  }
}

let sharedRevenue: M811RevenueMode | null = null;

export function getSharedRevenueMode(): M811RevenueMode {
  if (!sharedRevenue) sharedRevenue = new M811RevenueMode();
  return sharedRevenue;
}

/** Test helper — force a fresh instance against a temp dir. */
export function createRevenueModeForTest(dataDir: string): M811RevenueMode {
  return new M811RevenueMode(dataDir);
}

/**
 * Merge funnel CTA + tags into viral post_ready copy (pure helper for unit tests).
 */
export function applyFunnelToPostReady(params: {
  captionBody: string;
  hashtagLine: string;
  pack: FunnelCaptionPack;
}): { captionBody: string; hashtagLine: string } {
  if (!params.pack.enabled) {
    return { captionBody: params.captionBody, hashtagLine: params.hashtagLine };
  }
  const extraTags = params.pack.hashtags
    .map((t) => (t.startsWith("#") ? t : `#${t}`))
    .filter((t) => !params.hashtagLine.toLowerCase().includes(t.toLowerCase()));
  const hashtagLine =
    extraTags.length > 0 ? `${params.hashtagLine} ${extraTags.join(" ")}`.trim() : params.hashtagLine;
  const captionBody = params.pack.captionSuffix
    ? `${params.captionBody}${params.pack.captionSuffix}\n${hashtagLine !== params.hashtagLine ? "" : ""}`.replace(
        /\n{3,}/g,
        "\n\n"
      )
    : params.captionBody;
  // Rebuild caption: description already may include old hashtag line — prefer suffix then refreshed tags.
  const withoutTrailingTags = params.captionBody.replace(/\n#[^\n]*$/u, "").trimEnd();
  const rebuilt = [withoutTrailingTags, params.pack.captionSuffix.trim(), hashtagLine]
    .filter(Boolean)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
  return { captionBody: rebuilt || captionBody, hashtagLine };
}
