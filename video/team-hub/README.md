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
- Chỉ bind địa chỉ Tailscale (100.64.0.0/10), từ chối LAN/internet.
- Token từng agent tự sinh vào `data/tokens.local.json` (gitignored).
- Khối onboarding để dán cho từng agent: `data/onboarding.local.md`.
- Test: `node --test "test/*.test.mjs"`.

Hướng dẫn đầy đủ cho Abigail và từng agent:
[`video/docs/TEAM_TAILSCALE_SYNC.md`](../docs/TEAM_TAILSCALE_SYNC.md).
Template onboarding theo lane: [`templates/`](templates/).
