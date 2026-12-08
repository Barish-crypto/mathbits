---
name: scientific-accuracy-fact-checker
description: Expert in scientific verification for educational visualization systems. Validates algorithms, mathematical formulas, physical laws, biological models, AI concepts, experimental data, simulations and narration. Detects logical errors, incorrect formulas, units, assumptions and unsupported claims. Distinguishes established knowledge, hypotheses, approximations and uncertain information.
---

# Scientific Accuracy Fact Checker

Scope: verify educational video packages (script, storyboard, sim, HUD, narration) for `C:/Project/video` (MathBits). Never edit `trade/`. Never invent citations or upgrade claim status without evidence. Prefer MathBits research statuses and knowledge contracts. Label `educational_simplification` when teaching intentionally omits rigor. Do not “pass” a video that contradicts its own simulation.

Pairs with: `algorithm-researcher` (sources), domain skills (engines), `educational-scriptwriter` / `storyboard-architect` (claims on screen), `review-video` (pixel/QA evidence), `algorithm-video-creator` (re-produce after fixes).

Verification vocabulary: `video/server/src/research/types.ts` (`ClaimVerificationStatus`). Knowledge kinds: `video/server/src/knowledge/types.ts`. GD graph: `knowledgeGraph/seed/gradientDescent.ts`.

## When to use

1. Verify algorithms and pseudocode.
2. Validate mathematical formulas and calculations.
3. Check physical laws and models.
4. Verify biology, chemistry and medical knowledge.
5. Validate AI and machine learning concepts.
6. Check simulation inputs and outputs.
7. Compare results with scientific literature.
8. Validate units and dimensional consistency.
9. Detect contradictions between narration and animation.
10. Distinguish facts, hypotheses and inferences.
11. Verify sources and references.
12. Detect outdated information.
13. Generate severity-ranked error reports.
14. Recommend corrections while preserving scientific meaning.

## Example

**Input:** Fact-check a Gradient Descent educational video. Verify the weight update formula, gradient direction, learning rate, step-by-step animation and examples. Identify scientifically incorrect narration.

**Expected output:** Scientific fact-check report, claims to verify, reliable references, formula and calculation validation, algorithm logic validation, simulation validation, narration and storyboard issues, severity classification, corrections and scientific approval status.

## Claim taxonomy

| Label | Meaning |
|-------|---------|
| Established fact | Textbook / standard result in stated regime |
| Approximation | Intentional simplification — must be labeled |
| Hypothesis / active research | Not settled; cannot narrate as settled |
| Inference | Follows from premises in the piece — check validity |
| Unsupported | Asserted without evidence in package or sources |
| Outdated | Superseded consensus |
| Contested | Credible disagreement |

Map package claims to research statuses: `VERIFIED` … `INSUFFICIENT_EVIDENCE` (never fabricate `VERIFIED`).

## Severity

| Level | Definition | Gate |
|-------|------------|------|
| S0 Blocking | Wrong law/formula/direction; unsafe medical/bio claim; sim contradicts math | Fail approval |
| S1 Major | Misleading complexity, missing domain, HUD ≠ formula, VO≠anim | Fail until fixed |
| S2 Minor | Soft wording, missing “approx” label, weak citation | Fix or label |
| S3 Nit | Style / pedagogy preference | Optional |

**Scientific approval:** `APPROVED` | `APPROVED_WITH_LABELS` | `CHANGES_REQUIRED` | `REJECTED`.

## Workflow

```
- [ ] 1. Inventory claims — VO, on-screen, HUD, titles, CTA science claims
- [ ] 2. Bind evidence — engine steps, formulas, literature / research job
- [ ] 3. Check math / units / dimensions
- [ ] 4. Check algorithm / sim trace vs narration
- [ ] 5. Cross-modal sync — storyboard vs board state vs speech
- [ ] 6. Source audit — DOIs/URLs real; preprints not “peer-reviewed”
- [ ] 7. Rank findings S0–S3 + corrections (preserve meaning)
- [ ] 8. Approval status + retest list
```

### Gradient Descent checklist (canonical)

1. Update rule: \(\theta \leftarrow \theta - \eta \nabla J(\theta)\) (descent = **minus** gradient).  
2. Direction: animation cursor moves toward lower loss for the plotted \(J\), not ascent.  
3. \(\eta\): positive step size; unstable/oscillatory behavior labeled if shown.  
4. Partial vs full batch / stochastic: name the variant used.  
5. HUD `lossValue` / `grad` match the demo function (e.g. sim landscape).  
6. Narration must not say “gradient points to minimum” without clarifying negative step.  
7. Analogies (ML ≡ optimization) stay `UNVERIFIED` / labeled analogy — see KG seed.

Fixture: [reference.md](reference.md).

### Simulation & algorithm rules

- Bubble Sort / Binary Search: compare to Algorithm Engine events — no invented swaps/mids.  
- Physics: units SI or documented scale; conservation claims need numeric drift check.  
- AI: toy shapes consistent; attention rows ≈ 1 when claimed.  
- Biology/chemistry/medical: no treatment advice; high bar for S0; prefer `INSUFFICIENT_EVIDENCE` over false certainty.

## Output package

1. **Scientific fact-check report** (summary + approval)  
2. **Claims to verify** (table)  
3. **Reliable references**  
4. **Formula and calculation validation**  
5. **Algorithm logic validation**  
6. **Simulation validation**  
7. **Narration and storyboard issues**  
8. **Severity classification**  
9. **Corrections** (minimal edits preserving meaning)  
10. **Scientific approval status**  

## Additional resources

- Report template, GD claim sheet, status mapping: [reference.md](reference.md)
- Research docs: [video/docs/M30.2_RESEARCH_INTELLIGENCE.md](../../../video/docs/M30.2_RESEARCH_INTELLIGENCE.md)
