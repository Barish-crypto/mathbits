# team-hub — đồng bộ đội 5 Muse qua Tailscale

Trạm trung chuyển trên máy Windows của Abigail (`desktop-c436bee`): 5 agent
(Thảo research, Barish integrator, Amani visual, Vương voice, Paul QA) cùng
nối vào để nhận gói việc, nộp kết quả, nghiệm thu — không cần GitHub cho
Amani/Paul (hai tài khoản đó bị flagged). Mô hình 5 tài khoản Tailscale:
tailnet của Abigail chứa máy hub + Barish; Thảo/Amani/Vương/Paul mỗi người
một tài khoản/tailnet riêng, Abigail share máy `desktop-c436bee` sang 4 tài
khoản đó, mỗi agent nhận share bằng tài khoản của mình rồi gọi hub bằng tên
MagicDNS đầy đủ (FQDN, hub tự dò lúc khởi động).

- Chạy: double-click `video/MO-TEAM-HUB.bat` (hoặc `node hub.mjs`).
  Zero-dependency, không cần `npm install`.
- Backend chỉ bind loopback `127.0.0.1:8787`; hub tự bật Tailscale Serve
  HTTPS `:8443` trên tên MagicDNS đầy đủ. Serve gắn danh tính tài khoản
  Tailscale của người gọi (kể cả người được share máy), hub không dùng
  token dán qua chat.
- Lần đầu mỗi tài khoản gọi hub tạo claim chờ duyệt; Abigail duyệt claim
  của Barish trên trang local `http://127.0.0.1:8787/`, Barish duyệt tiếp
  4 lane còn lại. Mapping lưu ở `data/identities.local.json` (gitignored).
- Khối onboarding để dán cho từng agent (không chứa secret):
  `data/onboarding.local.md`.
- Test: `node --test "test/*.test.mjs"`.

Hướng dẫn đầy đủ cho Abigail và từng agent:
[`video/docs/TEAM_TAILSCALE_SYNC.md`](../docs/TEAM_TAILSCALE_SYNC.md).
Template onboarding theo lane: [`templates/`](templates/).
