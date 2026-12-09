# M4.2 Quality Report

## Policy

Automated technical/scientific checks may PASS.  
Human-only checks stay **NOT_VERIFIED** until inspected by a human.  
M4.1.1 debt is **not** silently converted to PASS.

## Live jobs (shared pattern)

| Check | A Math | B Physics | C Biology |
|-------|--------|-----------|-----------|
| File integrity | PASS | PASS | PASS |
| 1080×1920 / h264+aac@48k | PASS | PASS | PASS |
| Duration band 45–65s | PASS (45s) | PASS | PASS |
| Scientific domain validator | PASS | PASS | PASS |
| Container bitrate vs soft floor | WARNING (~227–252 kbps ≪ 2.5M) | WARNING | WARNING |
| Video stream bitrate | WARNING (M4.1.1 debt) | WARNING | WARNING |
| Voice quality (human) | NOT_VERIFIED | NOT_VERIFIED | NOT_VERIFIED |
| Narration↔visual sync (human) | NOT_VERIFIED | NOT_VERIFIED | NOT_VERIFIED |
| Typography clutter (human) | WARNING (status/legend overlap risk) | WARNING | PASS-ish |
| Overall m41 aggregate | NOT_VERIFIED | NOT_VERIFIED | NOT_VERIFIED |

`automatedOk` remains true when no FAILED automated technical/scientific checks.

## M4.1.1 debt comparison

| Debt | Still present? |
|------|----------------|
| Bitrate ≪ 2.5 Mbps ABR | **Yes** (WARNING) |
| freezedetect long holds | **Yes** (teaching boards; not claimed PASS) |
| Narration/visual sync human review | **Yes** (NOT_VERIFIED) |
| Pronunciation NOT_VERIFIED | **Yes** |
| Unrelated tsc errors | **Yes** (tracked separately) |

## Frame inspection

Performed on `frame_mid.png` for A/B/C (see Live report). Educational boards and simplification notes visible; residual label overlap on math/physics headers noted as WARNING — not upgraded to PASS.
