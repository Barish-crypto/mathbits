# Visual design pipeline (Amani, issue #6) — integrator notes

Storyboard -> VisualGenerator -> DesignPlan -> Exporter reference pipeline
from Amani's hub submission, integrated by Barish with Paul QA fixes:

- G2: exporter renders learner caption only; `visual_intent` is plan
  metadata and `validate_design_plan` rejects planning text in rendered
  title/caption/readout (defect-injection tests included).
- G3: binary-search marker/bracket geometry clears the title/readout zone.

Production CREATE path remains the TypeScript DesignPlan in
`video/server/src/m811/designPlan.ts` + `designPlanRender.ts`, which has its
own planning-text gate. This Python pipeline is the visual-lane contract and
regression benchmark (19 tests: `python3 -m unittest test_design_pipeline`),
not a second production renderer. Mechanism coverage: derivative_tangent,
binary_search, water_cycle.
