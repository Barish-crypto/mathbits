# M6.9 — API Versioning & Backward Compatibility Report (Phase C)

## Versioning Strategy
- **Public Versioned Prefix**: All unified platform contracts are served under `/api/v1/*` (`M69_API_VERSION = "v1"`, `M69_SCHEMA_VERSION = "1.0.0"`).
- **Version Metadata & Headers**: Every `/api/v1/*` response sets `X-API-Version: v1`, `X-Schema-Version: 1.0.0`, `X-Request-Id`, and `X-Correlation-Id`, and embeds `meta.apiVersion` + `meta.schemaVersion` in the response envelope.
- **Zero Breaking Changes**: Every existing M1–M6.8 route (`/api/create/*`, `/api/m6/*`, `/api/m6/workflows/*`, `/api/m6/registry/*`, `/api/m6/traceability/*`, `/api/m6/multijob/*`, `/api/m6/templates/v2/*`, `/api/m6/observability/*`, `/api/m43/*`, `/api/m45/*`, `/api/m5/*`, `/api/jobs/*`) remains 100% intact and passing all 126 prior backend regression tests.
- **Explicit Deprecation Catalog**: `GET /api/v1` publishes `deprecatedLegacyPrefixes` mapping all 7 legacy M6 prefixes to their `/api/v1/*` replacements with status `SUPPORTED_COMPATIBLE` (no silent contract changes).
- **Scope Discipline**: Only public HTTP API contracts are versioned; internal TypeScript modules remain unversioned to avoid boilerplate churn.
