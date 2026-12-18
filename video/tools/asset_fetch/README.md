# Sidecar lấy ảnh stock Openverse cho DesignPlan M8.11

`fetch_openverse_assets.py` chạy **ngoài runtime server** (server giữ zero
runtime dependency, chỉ dùng Python stdlib). Nó đọc một DesignPlan JSON, với
mỗi scene có `visual.mechanism` thì suy từ khóa tiếng Anh từ mechanism
elements/primitive (bảng map họ vật lý/toán phổ biến + fallback elements),
tìm ảnh trên [Openverse API](https://api.openverse.org/v1/), tải ảnh vào
cache kèm attribution, và ghi `scene.visual.asset` vào **bản sao** plan.

## Cách chạy

```bash
# Thử khô: chỉ suy từ khóa + báo cáo, không gọi mạng, không sửa plan
python3 video/tools/asset_fetch/fetch_openverse_assets.py design_plan.json --dry-run

# Chạy thật (plan trần hoặc artifact {"designPlan": {...}} đều được)
python3 video/tools/asset_fetch/fetch_openverse_assets.py design_plan.json \
    --cache-dir ./asset-cache \
    --out design_plan.with-assets.json \
    --report asset-fetch-report.json

# Test không mạng bằng fixture mock
python3 video/tools/asset_fetch/fetch_openverse_assets.py design_plan.json \
    --mock-fixture fixture.json --cache-dir ./asset-cache
python3 -m unittest discover -s video/tools/asset_fetch -v
```

Tùy chọn: `--min-width <px>` (bề ngang tối thiểu nếu metadata có),
`--delay-sec <s>` (nghỉ giữa các lần gọi API, mặc định 1.1s).

## Cache

- Ảnh tải về `<cache-dir>/<hash-query>-<openverse-id>.<ext>`; cạnh mỗi ảnh có
  `<file>.attribution.json`, và chỉ mục chung `<cache-dir>/attribution.json`
  (license, attribution, sourceUrl, title, creator, query, thời điểm lấy).
- Chạy lại cùng từ khóa dùng cache, **không gọi API nữa** — giữ cache để
  tiết kiệm quota và để credit truy vết được.

## License được phép

Chỉ **CC0 / CC BY / CC BY-SA**, lọc thêm `license_type=commercial` ở API và
kiểm tra lại license phía client. License có `nc` (cấm thương mại) hay `nd`
(cấm phái sinh) bị loại. CC BY/BY-SA **bắt buộc ghi credit** khi đăng —
attribution đi theo plan → provenance (`visualAssets` trong
`quality_and_provenance.json`) → caption `post_ready.txt` → dashboard
(panel DesignPlan, nguồn hình từng scene) để duyệt trước đăng. BY-SA còn
yêu cầu chia sẻ phái sinh cùng license.

Openverse tổng hợp metadata từ bên thứ ba và **không tự xác minh license**:
trước khi đăng thương mại, mở `sourceUrl` kiểm tra lại license tại nguồn.

## Giới hạn rate limit (HTTP 429)

Ẩn danh khoảng 20 request/phút và 200/ngày theo IP, `page_size` tối đa 20;
IP egress dùng chung càng dễ dính 429 sớm hơn. Sidecar xử lý:

- Gặp **429 là dừng ngay toàn bộ lượt chạy**, ghi lý do vào báo cáo và vào
  `asset.reason` của các scene còn lại, **không retry dồn dập**.
- Scene không lấy được ảnh (429, không kết quả, license không đạt, lỗi
  mạng) giữ `source: "procedural"` kèm `reason` rõ ràng — không fake stock.
- Muốn giới hạn cao hơn: đăng ký app Openverse (miễn phí, chủ tài khoản tự
  làm theo https://api.openverse.org/v1/) rồi đặt `OPENVERSE_ACCESS_TOKEN`
  trong môi trường khi chạy sidecar. Không ghi token vào file/repo.

## Contract asset ghi vào plan

```json
"visual": {
  "mechanism": { "primitive": "buoyancy_density", "elements": ["tảng băng", "nước"] },
  "asset": {
    "source": "licensed_stock",
    "path": "asset-cache/<file>.jpg",
    "url": "https://…/image.jpg",
    "license": "BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0/",
    "attribution": "\"…\" by … is licensed under CC BY 2.0.",
    "sourceUrl": "https://…/trang-nguon",
    "title": "…", "creator": "…",
    "mechanismElements": ["tảng băng", "nước"]
  }
}
```

Theo contract `SceneVisualAsset` trong `designPlan.ts`: license dạng
`CC0 1.0` / `CC BY 2.0` / `CC BY-SA 3.0`; trường optional vắng mặt thay vì
null. `focalRegion`/`anchorRegions` sidecar không khai (không biết hình học
khung hình, renderer/QA điền khi compose thay vì bịa vùng).
`mechanismElements` chỉ khai khi mechanism có elements (khai rỗng bị
validator chặn). Scene procedural: `{"source": "procedural", "reason": "…"}`
kèm `mechanismElements` nếu có; `licenseUrl`/`title`/`creator`/`reason` là
trường phụ cho dashboard/provenance, validator bỏ qua.
