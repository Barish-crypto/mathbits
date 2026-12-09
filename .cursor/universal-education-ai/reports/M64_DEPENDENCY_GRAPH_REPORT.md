# M6.4 Artifact Dependency Graph Report (Phase F)

**Source:** `C:/Project/video/server/src/m64/dependencyGraph.ts`, `registry.ts`  
**Tests:** `src/m64/m64.test.ts` + Live Experiment D

## Capabilities Verified

- Persists typed version-specific edges (`PARENT_CHILD`, `INPUT_DEPENDENCY`, `OUTPUT_DEPENDENCY`) in `m64_artifact_dependencies`.
- Prevents cycles both at registration time and on `addDependencyEdge()` via reachability check (`wouldCreateCycle`) and validates full graphs with 3-color DFS (`validateArtifactDependencyGraph`).
- Detects missing/broken dependencies (`missing_dependencies[]`).
- Computes precise transitive stale-downstream impact (`analyzeStaleDownstream`) when an upstream artifact publishes a new version — never flags unrelated artifacts (`unaffected_count` verified) and never auto-deletes dependents.

## Live Experiment D Evidence

- Cycle edge `QC_REPORT -> RESEARCH_DOCUMENT` rejected (`cycleRejected: true`).
- Broken artifact `uart-1796826939848-97b1421b` referencing `uart-missing-dep-404` detected (`missingDepDetected: true`).
- Publishing `v2` of `fourier_research.json` accurately flagged all **7** downstream dependents (`SCRIPT`, `STORYBOARD`, `AUDIO`, `IMAGE_FRAME`, `SUBTITLE`, `FINAL_VIDEO`, `QC_REPORT`) as potentially stale.
