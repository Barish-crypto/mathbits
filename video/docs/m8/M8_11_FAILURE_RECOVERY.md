# M8.11 — Failure Handling, Quality Gating & Self-Repair

## Mandatory M8.8 Quality Gate & Bounded Self-Repair

- **Critical Failures Block Completion:** Critical semantic contamination (e.g., Bitcoin-to-Neural substitution) or broken mathematical/scientific models cause `M8.8` to return `BLOCKED`. M8.11 transitions the job to `FAILED` (`QUALITY_GATE_BLOCKED`) and releases **0 artifacts**.
- **Safe Bounded Self-Repair:** Low-risk defects (`subtitle_overflow`, `invalid_si_unit`) transition the job through `VALIDATING -> REPAIRING -> VALIDATING`. Only after independent revalidation passes does the job advance to `RENDERING` and `COMPLETED`.
- **Optional vs. Core Failure Separation:**
  - Optional audio degradation (`audio_failure`) completes with explicit `DEGRADED_OPTIONAL_AUDIO` status and visible warning.
  - Core model failure (`core_model_failure`) terminates cleanly as `FAILED` — never fabricating a `COMPLETED` result.

## Resource, Provider & Security Policies

- `providerPolicy: "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH"` (`externalPaidApiCalls: 0`, `$0.00` spent).
- All artifact downloads and video streams enforce JWT auth, RBAC (`viewer` blocked with `403` on mutations), cross-tenant ownership isolation (`403 PERMISSION_DENIED`), and SHA-256 verification.
