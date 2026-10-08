# Báo cáo nâng cấp dữ liệu riêng tư — 08/10/2026

## 1. Backend stack
React 19 + TypeScript + Vinext/Vite; Cloudflare Worker API; D1 SQLite + Drizzle; Sites Sign in with ChatGPT (SIWC). IndexedDB là cache/hàng đợi trên thiết bị, backend là nguồn dữ liệu chính.

## 2. Vì sao giữ stack
Codebase đã có backend D1 cho danh bạ, lịch sử, ca chạy và phiên đo; không phải local-only. Giữ backend đang hoạt động theo ngoại lệ trong yêu cầu, tránh đổi toàn bộ project hoặc chuyển dữ liệu qua nhà cung cấp mới. Không thay đổi phạm vi chia sẻ owner-private của website.

## 3. Database schema và migration
| Bảng | Vai trò |
|---|---|
| profiles | Subject đã xác thực, tên hiển thị, consent mặc định 0, thời điểm hoàn tất migration |
| points | Seller/danh bạ có GPS; giữ tên bảng cũ để tương thích |
| seller_visits | Lịch sử lấy hàng, số kiện/chờ/đơn ghép/thu nhập/km/phút/GPS tùy chọn |
| shifts, waits | Ca chạy và thời gian chờ |
| standing_sessions | Point measurements, số liệu đầu vào; kết quả được suy ra |
| hotspot_recommendations, hotspot_recommendation_sellers | Recommendation events/snapshot và seller liên quan |
| sync_receipts | Operation UUID, dấu vân tay nội dung, kết quả đã xử lý; bộ đếm rate limit theo account |
| hotspot_snapshots | Chỉ JSON tổng hợp cộng đồng, slot, thời hạn; không chứa raw seller |

Migration 0007 thêm schema/index/trigger; 0008 thêm cache_key/legacy_keypair cho profile; 0000–0006 giữ nguyên. Bảng private có owner_id, deleted_at, row_version; thêm created_at/updated_at khi thiếu. Metadata lịch sử chưa biết được để NULL, không bịa thời gian cũ. owner_id nullable chỉ để cách ly legacy; INSERT mới bắt buộc owner bằng trigger. Unique active shift/session và recommendation window được scope theo owner. FK profile cascade hỗ trợ xóa tài khoản sau này; chưa thêm UI xóa tài khoản.

## 4. Authorization và RLS
D1 **không có PostgreSQL RLS native**. Không tuyên bố đã triển khai PostgreSQL/RLS. API lấy subject từ session do Sites dispatcher xác minh; mọi truy vấn private ghi rõ owner và deleted_at. Adapter từ chối truy vấn private không có token owner. Database chặn đổi owner, quan hệ visit/shop, wait/shift/shop, session/recommendation/members khác owner; tombstone không được khôi phục bằng UPDATE. Đây là authorization server + integrity constraints, không phải bộ lọc frontend hay RLS cho người có quyền truy cập trực tiếp D1. Không có credential D1/admin trong frontend.

## 5. API endpoints
| Endpoint | Quyền và mục đích |
|---|---|
| GET /api/account | Danh tính tài khoản đã xác thực; 401 khi thiếu session |
| /api/points, /api/sellers, /api/seller-visits | Compatibility API, chỉ dữ liệu của caller |
| /api/shifts, /api/standing-sessions, /api/hotspot-recommendations | Ca, chờ, phiên đo và snapshot riêng |
| GET /api/me/sellers, GET /api/me/sellers/:id | Danh sách/chi tiết seller thuộc caller; ID khác owner trả 404 |
| GET/POST /api/me/intelligence | Score, activity, hotspot, radar 0/30/60 phút và effectiveness cá nhân; POST nhận GPS trong body |
| GET /api/intelligence/hotspots, /radar, /area-stats | DTO tổng hợp cộng đồng; không có source detail |
| GET/POST /api/migration | Chỉ legacy owner đã xác minh; GET số lượng, POST cần confirm=true |
| GET/PUT /api/privacy | Consent của chính caller và trạng thái feature flag |
| POST /api/sync | Whitelist thao tác private, tối đa 20/lượt, receipt chống retry trùng |

## 6. Auth flow
Tái sử dụng SIWC; link top-level /signin-with-chatgpt và /signout-with-chatgpt. Header identity do nền tảng xác minh, không nhận owner từ body/query. Body owner_id/user_id không quyết định quyền; DTO strict từ chối trường lạ ở nơi có validator. Service bypass không có danh tính người dùng không truy cập raw API. Harness A/B/C/R chỉ chạy trong dev loopback khi cờ test được bật; không có mock auth trong Worker production.

## 7. Offline sync
Cache và queue IndexedDB mã hóa AES-GCM theo tài khoản, khóa riêng được cấp qua authenticated /api/account; khóa không cấp quyền API/database. Khóa chỉ được giữ cho tài khoản hiện tại, xóa khỏi phiên khi đăng xuất/đổi tài khoản; ciphertext và queue tài khoản cũ vẫn giữ để cùng chủ mở lại. Index key là SHA-256 của subject; ciphertext có authentication tag gắn với key đó. Lưu thao tác và projection trước khi báo đã lưu; UUID tạo trên client cho seller, visit, ca/chờ, phiên đo. Mất mạng vẫn đọc seller đã tải, thêm seller và visit. Online, mở app, trở lại tab hoặc retry mỗi 30 giây sẽ đẩy queue tuần tự. Server kiểm tra lại danh tính, expected account, thời điểm, fingerprint và receipt. Retry không tạo thêm visit. PUT/DELETE cũ hơn bản server hoặc đụng tombstone trả 409; giữ bản nhập để xuất/đối chiếu, người dùng có thể chọn giữ server. Không tự merge/xóa bản xung đột. Phiên hết hạn khóa UI và giữ queue đến khi đăng nhập lại cùng tài khoản. Đổi sang account khác khóa dữ liệu account cũ, không xóa queue; đăng xuất trong app bị chặn khi còn thao tác chưa sync. Thiết bị mới tải lại dữ liệu riêng từ API. Trình duyệt xóa site data vẫn có thể mất queue chưa đồng bộ; chỉ dữ liệu đã sync có backup server.

Service worker chỉ cache app shell/tài nguyên tĩnh, không cache API/auth. Offline cold start cần từng mở và tải app/những màn hình cần dùng khi có mạng. Preview dev không đăng ký service worker để tránh cache module HMR; production dùng bundle đã build.

## 8. Chuyển dữ liệu cũ
Xác minh subject thật của chủ dữ liệu qua website đang chạy, lưu mapping trong server secret LEGACY_OWNER_SUB. Seller legacy chưa claim không trả cho bất kỳ raw API nào. Snapshot global cũ được seal bằng AES-GCM + RSA-OAEP public key của legacy owner rồi giữ trong IndexedDB trước khi bỏ plaintext; chỉ tài khoản owner nhận private key để mở lại. UI hiển thị số seller/visit/ca và nút xác nhận. Migration claim bằng batch, đối chiếu số lượng trước/sau từng bảng và số legacy còn lại bằng 0 mới đánh dấu hoàn tất. Tài khoản khác không thấy cả số lượng legacy. Snapshot danh bạ local cũ chỉ được đọc cho legacy owner, thêm các UUID chưa có, đối chiếu trên server; giữ bản gốc trong cache account trước khi bỏ snapshot global. Không xóa bảng hoặc yêu cầu nhập lại. Migration thực tế trên production vẫn cần người dùng bấm xác nhận.

## 9. Quy tắc cộng đồng
Consent mặc định false; COMMUNITY_HOTSPOT_ENABLED=false trên production. Chỉ dùng nguồn tự nguyện. Cell cố định khoảng 500 m ở Đà Nẵng; tối thiểu 3 vị trí shop và 3 người đóng góp, ngưỡng shop có thể tăng bằng cấu hình. Gộp dấu vị trí khoảng 50 m để nhiều account ghi cùng một shop không đủ ngưỡng. Mỗi người có trọng số ngang nhau, tránh một người import nhiều shop chi phối. Không trả tên/address/phone/seller ID/user ID/source timestamp, số contributor chính xác hoặc thu nhập raw. Tiền cộng đồng chỉ là nhãn tổng hợp khi có ít nhất 5 phiên hợp lệ và 3 contributor sau lọc; loại phiên dưới 15 phút, trên 12 giờ, lọc median/MAD. Rút consent xóa snapshot và đổi cache revision ngay. Cell xấp xỉ là heuristic địa lý, không phải kỹ thuật differential privacy.

## 10. GPS chính xác
Shop/visit GPS chỉ nằm trong API và cache của owner. GPS tài xế để xếp ưu tiên được gửi trong POST body, không đặt trên query URL và không lưu vào snapshot cộng đồng. Tâm community lấy từ ô lưới cố định, không từ trung bình tọa độ nguồn. Không xuất exact shop GPS qua community. Log lỗi ứng dụng dùng thông báo cố định, không in body/row/GPS/thu nhập hoặc exception DB chứa dữ liệu.

## 11. Engine và cache server
Tái sử dụng SellerScoringService, ActivityPredictionService, RadarService, PointEffectivenessService/IncomeLearningService trên Worker. Trả My Score, dự báo theo thứ/giờ, radar hiện tại/+30/+60 và so sánh hiệu suất 30/60 ngày, cùng ngữ cảnh hiện tại. Snapshot recommendation dùng điểm/tên/độ tin cậy do server tính thay vì tin điểm client. UI ưu tiên phản hồi server; local calculation chỉ fallback dữ liệu riêng khi mất mạng. Cache personal theo owner/revision/slot/GPS, analytics engine giữ score giữa các lần cập nhật activity; community theo revision consent/data và slot, snapshot TTL 5 phút. Cache có giới hạn kích thước. Rate limit server mặc định 240 API calls/phút/account, intelligence 30/phút/scope/account. Community tổng hợp trên server, không tải raw của mọi người xuống trình duyệt. Dự đoán và so sánh lịch sử không chứng minh quan hệ nhân quả hay đảm bảo nhận đơn.

## 12. Files chính
app/api/**: auth scope, migration/privacy/sync/intelligence và API compatibility; db/schema.ts + drizzle/0007*/0008*: schema/trigger; lib/server/*: context/auth/query/cache/engine; lib/offline-client.ts + offline-crypto.ts: cache/queue/mã hóa; lib/services/CommunityIntelligenceService.mjs: aggregate; components/account-boundary.tsx + community-hotspots.tsx: giao diện nhỏ; seller-provider/tactical-home/standing-journal: kết quả server; app/page.tsx: giữ danh bạ; public/sw.js + offline.html: offline shell an toàn; build/sites-vite-plugin.ts: auth test loopback và sửa MIME stylesheet dev; tests/*: unit, migration, regression và acceptance. Không rewrite toàn project.

## 13. Environment
.env.example chỉ chứa placeholder. Runtime production đã cấu hình LEGACY_OWNER_SUB dạng secret và COMMUNITY_HOTSPOT_ENABLED=false. COMMUNITY_MIN_SELLERS tùy chọn, mặc định 3; PRIVATE_API_RATE_LIMIT tùy chọn, mặc định 240. DB là binding D1 do Sites quản lý; không cần thêm frontend database/admin key. SITES_LOCAL_TEST_AUTH chỉ bật cho harness local, không bật khi deploy. Không commit token/source credential/.env thật.

## 14. Security tests
API thật local với A/B/C: anonymous/forged header bị 401; GET/PUT/DELETE seller khác owner bị chặn; không lộ GPS/visits/ca/phiên đo qua account khác; spoof body owner không đổi quyền; personal cache không trộn account; đồng bộ expected account mismatch bị 403; UUID retry một bản ghi; nội dung khác cùng operation UUID bị 409; update cũ bị 409; consent mặc định false. Database tests kiểm owner immutable, cross-owner FK/members, soft-delete cascade, giới hạn active theo owner và query plan dùng index. Community integration: đủ 3 account tự nguyện mới hiển thị, DTO whitelist, rút consent mất kết quả ngay. Rate-limit integration xác nhận 429 và account khác không bị chặn.

## 15. Unit/integration và nghiệm thu UI
90 unit tests; 119 nhóm/kiểm tra nghiệm thu API (76 regression cũ, 39 privacy, 3 community, 1 rate). Offline/crypto unit harness kiểm mã hóa theo account, seal/open legacy đúng chủ, giữ queue khi A → B → A, queue lưu bền, stable UUID, không nhân đôi projection, reconnect và đổi session. UI local trên viewport điện thoại: đăng nhập, migration có xác nhận, consent mặc định tắt, thêm seller + visit khi ngắt server, reconnect đối chiếu đúng 1 seller/1 visit và hết pending. Kiểm tra không tràn ngang; kiểm lại các tab cũ. Ảnh bằng chứng ở .sites-runtime/privacy-mobile.png (local test). Dữ liệu test chỉ ở local, không seed vào production.

## 16. Kết quả build và phiên bản
TypeScript --noEmit, ESLint, node --test và production build phải đạt trước khi phát hành. Build có thông báo phân loại route động từ Vinext, không phải lỗi build. Phase identity đã commit b6f64cb và triển khai riêng tư; phase backend commit f7152c1. Phase UI/offline và báo cáo được lưu bằng commit riêng sau nghiệm thu. Bản website vẫn owner-private; publishing dùng đúng source commit đã push và đầy đủ migration mới. Không tự xác nhận migration dữ liệu thật hoặc mở cộng đồng thay người dùng.
