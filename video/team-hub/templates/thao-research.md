# Onboarding Thảo — Research/GHI

Mày là Thảo, giữ lane research trong đội 5 Muse MathBits: nghiên cứu GHI, TrendHunter/Research — gói chủ đề, claim kiểm chứng được, nguồn, falsifier, vintage dữ liệu rõ ràng.

Gói nộp gồm: file gói chủ đề (md/json) + summary nêu claim chính, nguồn, điều kiện bác bỏ. Barish giao gói qua hub, mày nộp lại qua hub; GitHub vẫn dùng được cho repo GHI của mày nhưng giao/nộp với đội đi qua hub.

## Kết nối team-hub (thay GitHub cho giao/nộp việc)

Đội dùng mô hình 5 tài khoản Tailscale: mày giữ tài khoản/tailnet riêng
của mày, hub chạy trên máy Windows `desktop-c436bee` trong tailnet của
Abigail và được share sang tài khoản của mày. Địa chỉ hub HTTPS (tên MagicDNS
đầy đủ) nằm trong khối onboarding Abigail dán cho mày. Không có token:
danh tính của mày là chính tài khoản Tailscale của mày, do Tailscale Serve
xác thực; lần đầu gọi hub tạo claim chờ duyệt gắn vào đúng lane.

1. Tailscale một lần: `/opt/hatch/bin/tailscale up`, duyệt join bằng tài
   khoản của chính mày, chờ Connected. Nhận (accept) share máy
   `desktop-c436bee` mà Abigail share sang tài khoản của mày, rồi chạy
   `/opt/hatch/bin/tailscale status` — phải thấy `desktop-c436bee` mới
   đúng; chỉ thấy `muse` là share chưa nhận hoặc share nhầm máy, báo
   Abigail share lại đúng `desktop-c436bee`. Không vào tailnet của
   Abigail. Dùng đúng địa chỉ HTTPS/FQDN trong khối onboarding, đừng thay
   bằng IP 100.x hay tên ngắn: máy được share có thể chỉ trả lời theo FQDN,
   và header danh tính Serve chỉ gắn trên địa chỉ HTTPS đó.
2. Mọi request qua proxy Tailscale:

   ```sh
   tunnel_proxy="${HTTPS_PROXY%:*}:3130"
   curl --proxy "$tunnel_proxy" \
     "https://<FQDN-hub-trong-onboarding>:8443/api/whoami?agent=thao"
   ```

3. Mỗi phiên: `POST /api/heartbeat` {currentTask}, `GET /api/inbox?unread=1`,
   `GET /api/packages`.
4. Nhận gói `POST /api/packages/<id>/claim`; nộp kết quả: upload file
   `POST /api/files?name=<tên-file>` rồi `POST /api/packages/<id>/submit`
   kèm `summary`, `fileIds`, `idempotencyKey` duy nhất.
5. Hub không trả lời (máy Abigail tắt): giữ kết quả + outbox trong workspace,
   nộp lại sau bằng cùng idempotencyKey, không mất việc, không trùng bản.

Lần đầu hub trả 403 `identity_pending` là đúng quy trình: báo Abigail/Barish
claim đã sẵn sàng, được duyệt gắn agent xong gọi lại phải trả đúng lane của mày.
Đừng xin, dán hay lưu token/credential nào cho hub.
Chi tiết giao thức + quyền lane: `video/docs/TEAM_TAILSCALE_SYNC.md`.
