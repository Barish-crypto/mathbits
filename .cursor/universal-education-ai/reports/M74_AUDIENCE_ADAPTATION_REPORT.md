# M7.4 Audience Adaptation Report

**Source:** `C:/Project/video/server/src/m74/audienceAndDifficulty.ts` (`buildAudienceProfile`)

## Supported Audience Profiles (8) & Explanation Depths (6)

- **Audience Levels:** `CHILD`, `BEGINNER`, `GENERAL_PUBLIC`, `HIGH_SCHOOL`, `UNIVERSITY`, `PROFESSIONAL`, `RESEARCHER`, `EXPERT`.
- **Explanation Depths:** `VERY_SIMPLE`, `SIMPLE`, `STANDARD`, `DETAILED`, `ADVANCED`, `EXPERT_LEVEL`.
- **Custom Audience Inference:** Parses free-text descriptions (e.g., `"PhD physics researcher"` -> `RESEARCHER`) cleanly while explicitly disclosing when no audience was specified (`was_defaulted: true`, `default_disclosure`).
- **Respect & Scientific Invariance:** Every profile records `respect_note` affirming that audience level calibrates prior vocabulary and mathematical prerequisites, NEVER viewer intelligence, and underlying scientific truth is invariant across levels.

## Verified Multi-Level Proof (Entropy — Live Runs `R-A1` through `R-A4`)

| Run | Audience Level | Depth | Primary Strategy | Formal Expression | Progressive Levels Selected | M6.4 Artifact |
|---|---|---|---|---|---|---|
| `R-A1` | `BEGINNER` | `SIMPLE` | `INTUITIVE_FIRST` | `S = k_B * ln(Omega)` (Intuitive qualified) | `L1..L4, L6, L7` (omits L8) | `uart-1796860101942-515ef551` |
| `R-A2` | `HIGH_SCHOOL` | `STANDARD` | `QUESTION_DRIVEN` | `S = k_B * ln(Omega)` | `L1..L7` | `uart-1796860101996-1cf38fee` |
| `R-A3` | `UNIVERSITY` | `DETAILED` | `MECHANISM_FIRST` | `S = k_B * ln(Omega)` | `L1..L7` | `uart-1796860102035-383ca701` |
| `R-A4` | `EXPERT` | `EXPERT_LEVEL` | `MATHEMATICAL_DERIVATION` | `S = -k_B * sum_i (p_i * ln(p_i))` (Gibbs + von Neumann note) | `L1..L8` | `uart-1796860102071-5ea14dc6` |

All 4 levels preserve the exact microstate-multiplicity definition of entropy and reject the "subjective disorder" misconception.
