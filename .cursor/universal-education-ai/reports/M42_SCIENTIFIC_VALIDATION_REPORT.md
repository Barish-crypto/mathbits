# M4.2 Scientific Validation Report

## Method

Each IMPLEMENTED concept exposes `validateScientificConsistency(model, states, frames)`.
Live jobs fail scientific check if `science.ok === false`.

## Mathematics — quadratic

- Model: \(y = x^2 - 2x - 3\)  
- Checks: \(y\) vs closed form; \(y' = 2x - 2\); vertex \((1,-4)\); roots \(-1, 3\)  
- Assumptions: real algebra; no physical units  
- Result: **PASS** (unit + live A)

## Physics — projectile

- Model: vacuum, flat ground, \(v_0=20\), \(\theta=45^\circ\), \(g=9.81\)  
- Checks: \(x,y,v_x,v_y,a_x=0,a_y=-g\) within tolerance  
- Explicitly **not** a complete real-world trajectory (no drag / Coriolis)  
- Result: **PASS** (unit + live B)

## Biology — DNA replication

- Conceptual stages; A–T / C–G pairing; semi-conservative end state  
- Checks: strandSeparation ∈ [0,1]; final daughterCount = 2  
- Disclaimer on every frame: not MD / lab simulation  
- Result: **PASS** with conceptual scope

## Chemistry — H₂O

- Final ∠HOH → 104.5° (VSEPR teaching)  
- Result: **PASS** in unit tests (no live C)

## Astronomy — circular orbit

- \(x=r\cos\omega t\), \(y=r\sin\omega t\); radius conserved  
- Assumptions: circular, fixed central mass, non-scale AU  
- Result: **PASS** in unit tests

## Computer science — neural forward

- Fixed 2-2-1 weights; ReLU ≥ 0; sigmoid output deterministic  
- Result: **PASS** in unit tests

## M3 evidence

UEAI `KnowledgeService` **exists** but is **not integrated** into MathBits domain render. No fabricated M3 claim linkage.
