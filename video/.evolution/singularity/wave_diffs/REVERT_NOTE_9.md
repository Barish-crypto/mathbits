# Ghi chú experiment 9-agent (2026-12-12)

## Các tick đã áp dụng
- **gen145 (23:21:15):** 3/3 patch. `manager.ts` / `storyboard.ts` bị thêm duplicate `topic`/`language` trong interface → tsc TS2300/TS2687. Đã revert `manager.ts`/`storyboard.ts`; giữ rails/gen145 trong `selfImproveRails.ts`.
- **gen146 (23:24:00):** 2/3 patch. `scriptwriter.ts` / `storyboard.ts` bị duplicate/mutate `language` → tsc lỗi và nhiều lỗi `string | undefined`. Đã revert `scriptwriter.ts`/`storyboard.ts`; giữ rails/gen146 trong `selfImproveRails.ts`.

## Trạng thái hợp lệ
- `selfImproveRails.ts`: gen145/gen146 rails cho 9 agent (giữ lại).
- `config.json`: 9 agents/tick, 90s, `qwen2.5-coder:7b`.
- `scriptwriter.ts`: quay về bản optional fields đã commit (`e0bf8ba`), không còn duplicate.
- `manager.ts` / `storyboard.ts`: revert về HEAD, không có patch lỗi.

## Acceptance sau revert
- `tsc --noEmit`: 0 lỗi.
- `agentIntegration`: 41/41.
- `revenueMode`: 5/5.
- Singularity quick suite: 25/25 (và 71 tests khi gộp agent/revenue/config).

## Guard
`singularity-loop.ps1` đã thêm gate: sau mỗi tick chạy `npx tsc --noEmit`; nếu fail, loop ghi `ACCEPTANCE_FAILED`, `loop.json` stopped và exit 1 thay vì giữ working tree hỏng. Loop hiện đã stop để revert; sẽ chạy lại 9 + gate.

## Lưu ý
Model 7b liên tục thêm duplicate property trong interface. Gate tsc sẽ dừng nếu patch lỗi tái diễn; nếu muốn ổn định hơn, nên quay về 5/4 hoặc review patch tay trước khi để loop tự chạy 9.