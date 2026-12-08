# Scientific Accuracy Fact Checker — reference

## Report template

```markdown
# Fact-check: [Topic / Job id]

## Verdict
- Status: APPROVED | APPROVED_WITH_LABELS | CHANGES_REQUIRED | REJECTED
- S0/S1 counts: …
- Modes checked: VO / HUD / sim / storyboard / sources

## Claims inventory
| ID | Claim | Location | Type | Status | Evidence |
|----|-------|----------|------|--------|----------|
| C1 | … | VO t=12s | formula | CONTRADICTED | … |

## Formula & calculation
- …
## Algorithm / simulation
- …
## Narration vs animation
- …
## Sources
- …
## Findings (severity-ranked)
### S0 Blocking
1. … → Correction: …
### S1 Major
…
### S2 Minor
…
## Corrections (apply in order)
1. …
## Retest
- [ ] Unit/formula tests
- [ ] Sim trace assertions
- [ ] Re-produce + contact sheet / job-summary
```

## Claim ↔ research status

| Fact-check conclusion | Prefer status |
|-----------------------|---------------|
| Matches authoritative source in-hand | `VERIFIED` / `STRONGLY_SUPPORTED` |
| Partial match / incomplete quote | `PARTIALLY_SUPPORTED` |
| Teaching shortcut called out | keep claim + `educational_simplification` label |
| Disagreement in literature | `CONTESTED` |
| No evidence in run | `UNVERIFIED` / `INSUFFICIENT_EVIDENCE` |
| False vs sources or sim | `CONTRADICTED` |
| Old consensus | `OUTDATED` |

Never mark preprints as peer-reviewed. One blog ≠ corroboration.

## Gradient Descent claim sheet

| Claim | Expectation | Fail if |
|-------|-------------|---------|
| Update formula | θ ← θ − η∇J(θ) | Plus gradient for “descent”; missing η |
| Gradient direction | ∇J points uphill of J | VO says gradient “points to minimum” without −η |
| Learning rate | η > 0 scalar (or schedule named) | η negative unexplained; “always converges” |
| Demo landscape | Cursor follows −∇ on plotted J | Moves uphill / random |
| HUD loss | Matches J(θ_t) | Decorative numbers |
| Batch type | Named (full/SGD/mini-batch) | Conflates without label |
| Local min | May stop at local min / saddle (nonconvex) | “Always global optimum” |
| Backprop link | Supplies ∇ for parametric nets | Said to be identical to GD |

Sim anchor: `simulateGradient` / kind `gradient` — `cursorX`, `lossValue`, captions.

KG: `kg-gradient-descent`, `kg-learning-rate`, `kg-gradients`; analogies e.g. ML↔optimization stay non-VERIFIED.

## Cross-modal contradiction patterns

| VO / text | Visual | Severity |
|-----------|--------|----------|
| “Sorted descending” | Ascending bars | S0/S1 |
| “Mid index 3” | Highlight 2 | S0 |
| “Elastic collision” | Clearly inelastic | S1 |
| “O(1) lookup” | Shown as scan | S1 |
| “Peer-reviewed” | Preprint only | S1 |
| Metaphor as literal law | Cartoon only | S2 if unlabeled |

## Units / dimensions

- Check each HUD quantity’s unit; refuse silent mixes (e.g. m + ft).  
- Dimensionless η vs dimensioned steps: document.  
- Plot axes labeled; log scales declared.

## Medical / bio caution

- No dosing, diagnosis, or treatment directives in educational shorts.  
- Mechanistic teaching only with sources; S0 if actionable health misinformation.

## Correction style

- Prefer smallest text/formula/HUD edit that restores truth.  
- Keep pedagogy: replace false hook with accurate curiosity hook.  
- Add on-screen “simplified” rather than deleting necessary intuition when S2.

## Handoff after CHANGES_REQUIRED

1. Patch script / sim / board per corrections  
2. Add regression test named after job/topic  
3. Re-run fact-check on changed claims only + spot-check neighbors  
4. `review-video` produce/inspect if pixels involved
