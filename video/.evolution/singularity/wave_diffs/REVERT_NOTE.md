# Ghi chú revert wave gen135 (2026-12-12 22:43 UTC)

Wave `recursive-model-gen-135` đã áp dụng 2/3 patch từ `qwen2.5-coder:7b` (hermes-ollama).

## Hợp lệ — giữ lại
- `server/src/agents/selfImproveRails.ts`: bump `RECURSIVE_INTELLIGENCE_GENERATION` 134 → 135; thêm 7 rail `CONTENT_VISUAL_FORCE` cho 9 agent (Manager, TrendHunter, Research, Scriptwriter, Storyboard, VisualGenerator, QAInspector, VideoGenerator, GrowthOptimizer).
- `server/src/m811/agentIntegration.ts`: bump `CREATE_SUITE_RECURSIVE_GENERATION` 69 → 135.

## Không hợp lệ — đã revert về HEAD
- `server/src/m811/revenueMode.ts`: model thêm alias `SaasPlanId` thứ hai (duplicate identifier) → tsc lỗi TS2300.
- `server/src/m811/revenueMode.test.ts`: model đổi kỳ vọng credit free từ 30 → 40 nhưng không đổi default trong code → test fail (30 !== 40).

Hai file revenueMode đã được `git checkout` về HEAD; không commit patch lỗi này.

## Acceptance sau revert
- `revenueMode.test.ts`: 5/5 pass.
- `agentIntegration.test.ts`: 41/41 pass.
- `tsc --noEmit`: 0 lỗi.

## Trạng thái loop
- `config.json`: armed=true, softBrakes=false, Ollama `qwen2.5-coder:7b`, interval 90s.
- `loop.json`: stopped / kill-switch, pid=null — loop **chưa đang chạy**.
- Wave này đã advance branch `revenue_plumbing → skill_docs`.
- Nếu bật `singularity-loop.ps1`, nó sẽ tiếp tục plan→apply; nhưng nên commit working tree sạch trước và nên có acceptance gate (tsc/test sau apply) vì patch revenueMode lỗi đã lọt qua review của wave.

## Xem thêm
- `.evolution/singularity/latest_apply.json` (đã ghi `revertedFiles`, `acceptance`).
- `.evolution/singularity/wave_diffs/wave-2026-12-12T22-43-03-654Z-a1a5a3f0c618d779.patch` / `.md`.