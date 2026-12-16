# Đồng bộ đội 5 Muse qua Tailscale (team-hub)

Ngày chốt: 2026-12-16. Lý do: tài khoản GitHub của **Amani (Visual)** và
**Paul (QA)** bị flagged, không giao/nộp việc qua GitHub được nữa. Đội chuyển
kênh đồng bộ sang **Tailscale**; GitHub vẫn là nơi Barish giữ code và version.
KVPV không liên quan, không đụng vào.

## Hình dung đơn giản

Tailscale là mạng riêng có mã hoá (WireGuard), giống một đường hầm kín mà
người ngoài không thấy. Nhưng mỗi Muse chỉ **gọi ra được, không nhận kết
nối vào**, nên 5 đứa không gọi thẳng nhau được. Kiến trúc là hình sao: một
**hub** chạy trên máy Windows của Abigail (`desktop-c436bee`, nơi có
`C:\Project` và render), cả 5 agent cùng nối vào hub đó.

Mô hình tài khoản (Abigail chốt 2026-12-16): **5 tài khoản Tailscale**.
Tailnet của Abigail chứa máy hub `desktop-c436bee` và Barish (`muse`).
Thảo/Amani/Vương/Paul mỗi người giữ tài khoản/tailnet riêng của mình;
Abigail **share máy `desktop-c436bee`** sang 4 tài khoản đó, mỗi agent nhận
share bằng tài khoản của mình rồi gọi hub bằng tên MagicDNS đầy đủ (FQDN).
Không ai vào tailnet của Abigail ngoài Barish.

```
Thảo (research) ──┐  tailnet riêng ─┐
Amani (visual) ───┤  tailnet riêng ─┤  nhận share desktop-c436bee
Vương (voice) ────┤  tailnet riêng ─┼──► team-hub trên desktop-c436bee
Paul (QA) ────────┘  tailnet riêng ─┘     https://desktop-c436bee.<tailnet>.ts.net:8443 (Tailscale Serve)
Barish (core) ─────── cùng tailnet với Abigail ──► hub
```

Code nằm ở GitHub (`video/team-hub/`), chạy trên máy Abigail, agent nối vào
qua Tailscale. Hub không có dependency: `node hub.mjs` là chạy, không
`npm install`.

## Abigail làm một lần duy nhất

1. **Cài Tailscale trên Windows** (https://tailscale.com/download/windows),
   đăng nhập tài khoản Tailscale của Abigail, chắc chắn trạng thái
   **Connected**. Máy này là `desktop-c436bee`, máy hub.
2. **Kéo code về**: ở `C:\Project` chạy `git pull` như thường lệ (đứng ở
   nhánh `main`).
3. **Share đúng máy hub trên web**: vào Tailscale admin console (tài khoản
   của Abigail) → Machines → máy **`desktop-c436bee`** → Share, share cho
   tài khoản Tailscale của Thảo, Amani, Vương, Paul. Share máy desktop,
   **không** share máy `muse`; nếu trước đây đã share `muse` thì revoke
   share đó đi cho sạch. Mỗi agent tự nhận share bằng tài khoản của mình —
   Abigail không duyệt join vào tailnet của mình cho 4 đứa này.
4. **Double-click `video\MO-TEAM-HUB.bat`**. Hub tự dò tên MagicDNS đầy đủ
   (FQDN) của máy, chạy backend chỉ trên loopback `127.0.0.1:8787`, tự bật
   Tailscale Serve HTTPS `:8443` trước backend và tự viết file onboarding
   với địa chỉ HTTPS đó. Không token, không biến môi trường, không lệnh tay.
   Lần đầu, Tailscale có thể in link yêu cầu bật **HTTPS certificates** cho
   tailnet: mở link, duyệt bằng tài khoản của Abigail, Serve chạy tiếp.
   Lưu ý đánh đổi: chứng chỉ HTTPS công khai ghi tên máy + tên tailnet vào
   sổ Certificate Transparency công khai; không bật nếu tên máy chứa thông
   tin nhạy cảm. Nếu hub báo không dò được FQDN, kiểm tra Tailscale
   Connected + MagicDNS đang bật rồi chạy lại — hub cố ý không rơi về
   HTTP/token.
5. **Dán onboarding một lần cho mỗi agent**: mở
   `video\team-hub\data\onboarding.local.md`, dán khối của ai cho đúng người
   đó (Thảo, Amani, Vương, Paul; khối Barish để Barish tự dùng). File không
   chứa secret. Mỗi agent gọi `/api/whoami?agent=<id>` lần đầu sẽ tạo
   **claim danh tính** chờ duyệt (hub trả 403 `identity_pending` là đúng
   quy trình). Abigail mở trang local `http://127.0.0.1:8787/` trên chính
   máy này, duyệt claim của Barish gắn vào agent `barish`; sau đó Barish
   duyệt tiếp claim của 4 lane còn lại qua API sau khi đối chiếu đúng tài
   khoản của từng đứa. Từ đó danh tính tự nhận theo tài khoản Tailscale.

Từ đó về sau: muốn đội đồng bộ thì mở `MO-TEAM-HUB.bat` và để cửa sổ đó chạy.
Đóng cửa sổ hoặc tắt máy thì hub nghỉ (xem mục dự phòng bên dưới).

## Mỗi agent làm gì

1. Tailscale một lần, theo mô hình 5 tài khoản:
   - Barish: đã ở cùng tailnet với Abigail, `status` thấy `desktop-c436bee`
     là xong.
   - Thảo/Amani/Vương/Paul: giữ tài khoản/tailnet riêng, chạy
     `/opt/hatch/bin/tailscale up` và duyệt join bằng tài khoản của chính
     mình. Nhận (accept) share máy `desktop-c436bee` mà Abigail share sang
     tài khoản của mình, rồi chạy `/opt/hatch/bin/tailscale status` — phải
     thấy `desktop-c436bee` mới đúng. Chỉ thấy `muse` mà không thấy desktop
     nghĩa là share chưa được nhận hoặc share nhầm máy: báo Abigail share
     lại đúng `desktop-c436bee`. Không vào tailnet của Abigail.
2. Mọi request tới hub đi qua proxy Tailscale (mạng thường không tới được
   tailnet; ping không có nghĩa gì, chỉ TCP qua proxy mới là thật):

   ```sh
   tunnel_proxy="${HTTPS_PROXY%:*}:3130"
   curl --proxy "$tunnel_proxy" \
     "https://<FQDN-hub-trong-onboarding>:8443/api/whoami?agent=<id-của-mình>"
   ```

   Không header Authorization, không token: Tailscale Serve xác thực tài
   khoản Tailscale của người gọi và gắn danh tính vào request. Dùng đúng
   địa chỉ HTTPS/FQDN trong khối onboarding, đừng thay bằng IP 100.x hay
   tên ngắn: máy được share sang tailnet khác có thể chỉ trả lời theo tên
   MagicDNS đầy đủ, và header danh tính chỉ gắn trên đường Serve HTTPS.
   Lần đầu hub trả 403 `identity_pending` nghĩa là claim đã ghi nhận, chờ
   duyệt gắn agent rồi gọi lại. Lần đầu gọi tới địa chỉ hub cũng có thể có
   thẻ duyệt kết nối — chờ Abigail duyệt, đừng retry dồn dập.
3. Mỗi phiên làm việc: `POST /api/heartbeat` kèm `currentTask`,
   `GET /api/inbox?unread=1`, `GET /api/packages` để nhận việc của lane mình.
4. Nhận gói: `POST /api/packages/<id>/claim`. Làm xong: upload file kết quả
   `POST /api/files?name=<tên-file>` (body là nội dung file, tối đa 25MB,
   đuôi file trong danh sách cho phép), rồi
   `POST /api/packages/<id>/submit` kèm `summary`, `fileIds` và
   `idempotencyKey` duy nhất (retry cùng khóa không tạo bản nộp trùng).
5. Paul (QA): đọc submission của lane khác qua `GET /api/packages`, tải file
   nghiệm thu, ra verdict `POST /api/packages/<id>/verdict`
   với `verdict: pass | fail | needs_changes` và `notes`. Không ai tự nghiệm
   thu gói của chính mình.
6. Barish (integrator): giao việc `POST /api/packages`
   (`assignee, title, brief, acceptanceCriteria`), xem toàn đội
   `GET /api/status`, đóng gói, duyệt claim danh tính của 4 lane còn lại.

Amani và Paul **không cần GitHub nữa** cho việc nhận/nộp/nghiệm thu: gói việc,
file, báo cáo, patch đều đi qua hub. Barish tích hợp kết quả vào code và đẩy
GitHub như cũ.

## Quyền theo lane

| Việc | Lane thường | Paul (QA) | Barish (integrator) |
|---|---|---|---|
| Heartbeat, xem bảng trạng thái | ✓ | ✓ | ✓ |
| Inbox của mình, gửi tin cho agent khác | ✓ | ✓ | ✓ |
| Đọc gói việc | của mình | tất cả (nghiệm thu) | tất cả |
| Claim + nộp kết quả | gói của mình | gói của mình | gói của mình |
| Verdict nghiệm thu | ✗ | ✓ (không phải gói của mình) | ✓ |
| Giao gói, đóng gói, duyệt claim danh tính | ✗ | ✗ | ✓ |

Danh tính lấy từ tài khoản Tailscale do Serve xác thực, gắn vào agent qua
claim được duyệt một lần: trường `from`/`sender` client gửi lên bị bỏ qua,
không giả danh nhau được.

## Bảo mật

- Backend hub **chỉ bind loopback** `127.0.0.1:8787`: máy khác không gọi
  thẳng backend được. Đường vào duy nhất là Tailscale Serve HTTPS `:8443`
  trên tên MagicDNS đầy đủ, chỉ tới được từ tailnet của Abigail và 4 tài
  khoản được share máy `desktop-c436bee`. Không lộ ra mạng nhà hay internet
  (Serve khác Funnel: Funnel mới là public, hub không dùng Funnel).
- Serve gỡ mọi header `Tailscale-User-*` client tự gửi rồi gắn danh tính
  thật của tài khoản gọi, kể cả người được share máy từ tailnet khác. Hub
  chỉ tin header này vì backend loopback — đúng khuyến nghị của Tailscale.
  Mapping tài khoản → agent lưu ở `team-hub/data/identities.local.json`
  (gitignored, không chứa secret). Một agent chỉ gắn một tài khoản; claim
  lạ bị giữ ở trạng thái chờ duyệt, không tự vào được lane nào.
- Không còn token dán qua chat hay credential trong lệnh shell của agent.
  Thu hồi một agent: gỡ mapping của tài khoản đó trong
  `identities.local.json` (hoặc revoke share máy trên web Tailscale) là
  tài khoản đó mất quyền ngay, không ảnh hưởng 4 người còn lại.
- Bật HTTPS certificates ghi tên máy + tên tailnet vào sổ Certificate
  Transparency công khai (đánh đổi của chứng chỉ tin cậy công khai). Tên
  máy hiện tại `desktop-c436bee` không chứa thông tin nhạy cảm.
- File upload có trần dung lượng, danh sách đuôi file cho phép, chặn path
  traversal, ghi hash SHA-256; mọi giao/nộp/verdict ghi vào audit log
  append-only (`team-hub/data/audit.log`).
- Trạng thái lưu file JSON local, ghi kiểu tmp+rename nên tắt máy giữa chừng
  không hỏng state; mở hub lại là đội thấy nguyên trạng.

## Khi máy Abigail tắt

Hub nghỉ, agent gọi không được — việc không mất: mỗi agent giữ kết quả trong
workspace của mình, ghi outbox local (việc gì, file nào, idempotencyKey nào)
và thử nộp lại khi hub lên. Nhờ idempotencyKey, nộp lại không tạo bản trùng.
Thảo/Vương/Barish vẫn dùng GitHub được trong lúc chờ; Amani/Paul chờ hub.
Muốn đội chạy 24/7 thì sau này chuyển hub lên một máy luôn bật, share máy
đó cho 4 tài khoản như máy desktop hiện tại — giao thức không đổi, chỉ đổi
địa chỉ hub trong onboarding.

## Kiểm chứng

- Test tự động: `cd video/team-hub && node --test "test/*.test.mjs"` —
  claim/duyệt danh tính Serve, bearer bị từ chối ở chế độ Serve, chống giả
  danh, ranh giới lane, vòng đời gói giao → claim → nộp → QA verdict, nộp
  trùng idempotent, path traversal, file quá lớn, mapping + state sống qua
  restart.
- Chưa kiểm chứng live cho tới khi Abigail bật HTTPS certificates (nếu
  Tailscale yêu cầu), chạy `MO-TEAM-HUB.bat`, duyệt claim của Barish, và một
  agent ở tailnet riêng nhận share rồi gọi `/api/whoami?agent=<id>` thành
  công qua địa chỉ HTTPS/FQDN sau khi claim được duyệt. Test xanh không
  thay cho bước đó.
