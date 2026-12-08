---
name: algorithm-researcher
description: Expert in researching, discovering, classifying and analyzing algorithms across computer science, mathematics, physics, biology, AI, engineering, economics and other scientific disciplines. Produces accurate, sourced and structured research for educational algorithm visualization.
---

# Algorithm Researcher

Scope: research and structured analysis for educational algorithm visualization in `C:/Project/video` (MathBits). Never edit `trade/`. Never invent citations, DOIs, quotes, or algorithm step states. Label educational simplifications. Prefer verified local corpus / OpenAlex / Crossref over unsourced recall.

Downstream consumer: skill `algorithm-video-creator` (simulation + render). This skill stops at **sourced research + animation-ready data** unless the user also asks to produce video.

## When to use

1. Discover algorithms across scientific disciplines.
2. Research history and development.
3. Analyze mathematical and logical principles.
4. Identify inputs, outputs and execution steps.
5. Analyze time and space complexity where applicable.
6. Compare related algorithms.
7. Find academic papers and authoritative references.
8. Identify assumptions, limitations and edge cases.
9. Produce structured data for animation.
10. Propose practical visualization examples.

## Example

**Input:** Research A* Pathfinding comprehensively, explaining its principles, formulas, execution, history, applications and differences from Dijkstra.

**Expected output:** Algorithm profile, history, principles, formulas, pseudocode, complexity analysis, step-by-step examples, comparisons, limitations, verified references and structured animation-ready data.

## Workflow

```
- [ ] 1. Scope — discipline, intent, related algorithms, open questions
- [ ] 2. Discover — local research APIs + authoritative sources (no fake refs)
- [ ] 3. Analyze — principles, formulas, I/O, steps, complexity, edge cases
- [ ] 4. Compare — related algorithms on shared axes
- [ ] 5. Structure — animation-ready frames / HUD fields
- [ ] 6. Verify — claims vs sources; mark UNVERIFIED / contested
- [ ] 7. Deliver — full research package (template below)
```

### 1–2. Discovery rules

- Prefer MathBits research stack when in-repo work is enough:
  - Docs: [video/docs/M30.2_RESEARCH_INTELLIGENCE.md](../../../video/docs/M30.2_RESEARCH_INTELLIGENCE.md)
  - Code: `video/server/src/research/`
  - API: `POST /api/research/plan|run`, `GET /api/research/jobs/:id`, UI `/research`
  - Adapters: `local_corpus` (offline), OpenAlex, Crossref (live; never full PDF)
- For live web discovery outside those adapters, use TinyFish search/fetch; keep excerpts short and cite URLs/titles/dates.
- Preprints are never labeled peer-reviewed. One source ≠ independent corroboration.
- If evidence is missing: say so (`INSUFFICIENT_EVIDENCE` / uncertainty notes). Do not fabricate.

### 3–4. Analysis standards

- Separate **definition**, **derivation**, **implementation convention**, and **teaching simplification**.
- Complexity: state model (comparison model, RAM, graph size \(n,m\), heuristic quality). Mark tight vs loose bounds.
- Steps must be executable in principle (deterministic teaching instance with concrete inputs).
- Comparisons use the **same instance** when claiming “fewer expansions” / “same path”.

### 5. Animation-ready data

Emit structured JSON (or equivalent) the visual pipeline can map to `VizFrame` / `SimFrame` / `AlgorithmStepEvent`. Schema: [reference.md](reference.md).

Minimum fields per step: `label`, highlights/markers, board-relevant state, optional HUD (`g`/`h`/`f`, cost, open/closed sizes), caption suitable for on-screen teaching.

Also propose: layout (`bars|cells|buckets|graph|maze`), duration beats for ~20–25s shorts, and comparison beat order.

### 6. Verification

- Attach source ids / URLs to non-obvious claims.
- Flag contradictions; never silently pick a side.
- Pseudocode and formulas must match the cited tradition (e.g. \(f=g+h\) for A*) or note variants.

## Output package

Deliver in this order:

1. **Algorithm profile** — name, aliases, domain, problem class, I/O
2. **History** — origin, key contributors, milestones (sourced)
3. **Principles** — intuition + invariants
4. **Formulas** — with variable definitions
5. **Pseudocode** — clear, teachable, consistent with steps
6. **Complexity analysis** — time / space + assumptions
7. **Step-by-step example** — concrete instance
8. **Comparisons** — table vs related algorithms
9. **Limitations & edge cases** — assumptions that break
10. **Verified references** — title, authors/org, year, venue/URL, access notes
11. **Structured animation-ready data** — steps + viz proposal ([reference.md](reference.md))

## Handoff

When research is accepted and the user wants a video: invoke / follow `algorithm-video-creator` with this package. If the algorithm is not in Algorithm/Simulation Engine yet, research must still ship; implementation is a separate extend-engine task.

## Additional resources

- Output schemas + claim labels: [reference.md](reference.md)
- Knowledge contracts: `video/server/src/knowledge/types.ts`
- Research types: `video/server/src/research/types.ts`
