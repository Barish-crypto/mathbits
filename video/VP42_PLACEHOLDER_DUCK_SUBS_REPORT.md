# VP-42 — Sửa placeholder / ducking / phụ đề VN

**Cập nhật:** 2026-12-06 ~10:36 Asia/Saigon (UTC+7)  
**Nhánh:** `cursor/vp42-placeholder-duck-subs-1658` — **không push**  
**Chi phí:** `$0`

## Kết luận

User review `final.mp4` = **NOT READY** (stripe/gray primary, BGM át voice, phụ đề VN cắt cụm). Đã sửa tại `C:\Project\video`, **giữ M15.1/M15.2**. Sample niche đọc sách render thành công với stock Pixabay.

## Sample đọc sách

| | |
|--|--|
| Job | `job-free-1796527874213` |
| File | `C:\Project\video\server\outputs\free\job-free-1796527874213\final.mp4` |
| Visual | **100** (4× Pixabay, 0 SVG) |
| Audio | **83** (ducked, bed 0.065) |
| Content | **76** |
| productionSuccess | **true** |
| spentCents | **0** |

## Ba fix

1. **Không ship stripe/gray làm primary** — hydrate Pixabay/Pexels; query EN niche đọc sách; visual + final MP4 hard-fail khi stock có key mà vẫn SVG/placeholder.
2. **Ducking voice-first mạnh hơn** — bed thấp hơn + sidechain `threshold=0.022 / ratio=14 / attack=5`.
3. **Phụ đề VN** — không cắt `thay vì` / `quy tắc` / `lý thuyết` / `tiếp theo`; loanword caption `Save`→`Lưu`, `follow`→`theo dõi`.

## Kiểm chứng

Tests **246/246** · tsc 0 · không push.
