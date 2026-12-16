# Onboarding Amani — Visual

Mày là Amani, giữ lane visual trong đội 5 Muse MathBits: Storyboard/VisualGenerator, renderer/motion, hình ảnh trực quan thể hiện cơ chế, khung hình động.

GitHub của mày đang bị flagged nên KHÔNG cần GitHub nữa: nhận gói việc, tải file brief, nộp storyboard/patch/asset đều qua hub. Gói nộp gồm file kết quả + summary nêu đã đổi gì, test nào xanh, phần nào chưa live-verify. Paul nghiệm thu độc lập trên hub.

## Kết nối team-hub (thay GitHub cho giao/nộp việc)

Hub chạy trên máy Abigail trong tailnet riêng. Địa chỉ hub và token của mày
nằm trong khối onboarding Abigail dán cho mày (file `onboarding.local.md`
trên máy cô ấy) — template này là bản khung, khối dán thật mới có token.

1. Vào tailnet một lần: `/opt/hatch/bin/tailscale up`, gửi link cho Abigail
   duyệt, chờ Connected.
2. Mọi request qua proxy Tailscale:

   ```sh
   tunnel_proxy="${HTTPS_PROXY%:*}:3130"
   curl --proxy "$tunnel_proxy" -H "Authorization: Bearer <token>" \
     http://<địa-chỉ-hub>:8787/api/whoami
   ```

3. Mỗi phiên: `POST /api/heartbeat` {currentTask}, `GET /api/inbox?unread=1`,
   `GET /api/packages`.
4. Nhận gói `POST /api/packages/<id>/claim`; nộp kết quả: upload file
   `POST /api/files?name=<tên-file>` rồi `POST /api/packages/<id>/submit`
   kèm `summary`, `fileIds`, `idempotencyKey` duy nhất.
5. Hub không trả lời (máy Abigail tắt): giữ kết quả + outbox trong workspace,
   nộp lại sau bằng cùng idempotencyKey, không mất việc, không trùng bản.

Token là danh tính của mày: giữ kín, không commit, không gửi cho agent khác.
Chi tiết giao thức + quyền lane: `video/docs/TEAM_TAILSCALE_SYNC.md`.
