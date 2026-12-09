# M7.3 Scientific Reasoning Dashboard Report

**Page:** `C:/Project/video/dashboard/src/app/reasoning/page.tsx` (`data-testid="m73-reasoning-dashboard"`)  
**API Proxy:** Reuses existing `C:/Project/video/dashboard/src/app/api/v1/[...path]/route.ts`  
**Smoke Test:** `C:/Project/video/dashboard/src/lib/dashboardSmoke.test.ts`

## Rendered Surfaces

1. **8 Experiment Presets + Custom Claim Workbench**: One-click presets for Fourier Series, Chain Rule Derivative, Projectile Motion, Faraday's Law, Water Molecule (H2O), Reaction Balancing, Photosynthesis, and Merge Sort, plus editable Claim / Domain / Claim Type / Structured JSON input.
2. **Verdict & Uncertainty Banner**: Verdict badge (`VALIDATED`, `CONDITIONALLY_VALID`, `INVALID`, etc.), uncertainty level, and concise rationale.
3. **Downstream M4 Video Production Impact Card**: Displays action (`ALLOW_AS_FACT`, `ALLOW_WITH_REQUIRED_QUALIFIER`, `ALLOW_AS_LABELED_ANALOGY`, `BLOCK_INVALID_CLAIM`, etc.), `can_proceed_to_video`, and exact `required_on_screen_qualifiers`.
4. **Independent Validation Methods Matrix**: Shows `independent_methods_count`, `methods_agree`, per-method category/result, and explicit `same_model_warning`.
5. **M6.2 / M6.4 / M6.5 Provenance Card**: Displays M6.2 workflow ID (`dag_valid`), M6.4 artifact ID, and M6.5 claim ID.
6. **Auditable Formal Reasoning Steps**: Displays step number, rule/method, input -> output expression, verification method, and pass/conditional/fail result (strictly ZERO raw internal chain-of-thought).
7. **Assumptions & Missing Assumptions Panel**: Highlights omitted high-sensitivity assumptions alongside all structured assumptions.
8. **Counterexamples & Limitations Panel**: Displays reproducible counterexamples (`classification`, `execution_method`, expected vs actual) and model limitations.
9. **Validation History**: Lists persisted owner-scoped reasoning cases from `GET /api/v1/reasoning/cases` with click-to-inspect.

## Build & Smoke Verification

- `npm test` in `C:/Project/video/dashboard`: **161/161 passing** (including M7.3 smoke test).
- `npm run build` (`next build` 14.2.0): **exit 0**, `/reasoning` statically compiled (`4.95 kB`, First Load JS `91.8 kB`).
