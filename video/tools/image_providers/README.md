# image_providers — sidecar sinh ảnh free cho asset M8.11

Sinh ảnh minh họa `source: "generated"` cho scene của DesignPlan, chạy
**ngoài runtime server** (server giữ zero runtime dependency, không sửa
`designPlan.ts`/`qaReport.ts`/renderer/dashboard). Chỉ dùng Python stdlib.

## Chuỗi fallback

```
stock CC (video/tools/asset_fetch/, phần 3 — chạy trước)
  → Pollinations (không key)
  → ComfyUI local (nếu đang chạy + đã cấu hình)
  → Cloudflare Workers AI FLUX schnell (nếu có token/account env)
  → procedural (giữ nguyên, ghi lý do từng provider)
```

Scene đã có `licensed_stock`/`generated` được giữ nguyên (stock ưu tiên hơn
generated; `--force` sinh lại generated, không bao giờ đè licensed_stock).
Không provider nào sinh được → `procedural` kèm lý do, **không fake ảnh**.

## Cách chạy

```bash
# 1) (tùy chọn) lấy stock CC trước
python3 video/tools/asset_fetch/fetch_openverse_assets.py plan.json \
    --cache-dir ./asset-cache --out plan.with-assets.json

# 2) sinh ảnh cho scene còn procedural
python3 video/tools/image_providers/generate_image_assets.py \
    plan.with-assets.json --cache-dir ./generated-asset-cache \
    --out plan.with-generated.json --report generated-report.json

# Chỉ xem prompt sẽ dùng, không gọi mạng:
python3 video/tools/image_providers/generate_image_assets.py plan.json --dry-run
```

Prompt dựng từ `visual.mechanism` (elements dịch VI→EN bằng bảng của
`asset_fetch`, process, template theo primitive), phong cách minh họa giáo
dục nhất quán và **luôn** kèm `no text, no letters, no numbers, no watermark`
— nhãn neo chữ do renderer vẽ, không để model sinh chữ rác.

Cache: `<cache-dir>/<hash>.{jpg,png}` + `<hash>.metadata.json`, hash theo
prompt+provider+model+seed+kích thước. Metadata/provenance ghi provider,
model, prompt, seed, thời gian, license, kích thước thật. Plan bản sao ghi
`scene.visual.asset` đúng contract (`provider`/`model` bắt buộc cho
generated, `mechanismElements` = elements của scene, `anchorRegions: {}`,
không khai `focalRegion` — renderer/QA điền hình học khi compose).

## Provider + license (kiểm chứng 2026-12-18)

| Provider | Model | License | Thương mại |
|---|---|---|---|
| Pollinations anonymous | `sana` (NVIDIA Sana) | Apache-2.0 (text encoder Gemma 2 theo Gemma Terms) | Được |
| Pollinations có key | `flux-schnell` (FLUX.1 schnell) | Apache-2.0 | Được |
| Cloudflare Workers AI | `@cf/black-forest-labs/flux-1-schnell` | Apache-2.0 | Được |
| ComfyUI local | checkpoint tự cấu hình | tùy checkpoint | Tự kiểm chứng (xem dưới) |
| **CẤM** | FLUX.1 **dev**/Kontext/Krea/Fill/Redux | FLUX.1 [dev] Non-Commercial | **Không — code chặn cứng** |

Allowlist trong code chỉ nhận model có license thương mại rõ ràng; tên
`flux` trần (mơ hồ schnell/dev) và mọi model `*dev*`/Kontext/Krea/Fill/Redux
bị chặn trước khi gọi mạng. Kênh kiếm tiền tuyệt đối không dùng FLUX dev.

### Pollinations — trạng thái hiện tại

- Kiểm chứng trực tiếp 2026-12-18: `GET https://image.pollinations.ai/models`
  (anonymous, không key) trả `["sana"]` — **chỉ còn Sana**; FLUX không còn ở
  tier anonymous của endpoint legacy `image.pollinations.ai` (endpoint này
  được Pollinations đánh dấu legacy, hướng sang `gen.pollinations.ai` +
  key ở `enter.pollinations.ai`). Mặc định sidecar dùng `sana`, không key.
- Rate limit anonymous theo docs legacy: **~1 request/15 giây** (theo IP;
  IP dùng chung/NAT càng dễ dính). Sidecar giãn cách mặc định 15s giữa các
  lần gọi (`--pollinations-delay-sec`), gặp HTTP 429/402, hoặc 503 hết capacity
  (kiểm chứng thật 2026-12-18: `The Classic API is at its limit right now`)
  thì **dừng Pollinations cho cả lượt chạy**, fallback provider khác,
  không retry dồn dập.
  Nếu vẫn dính limit, tăng giãn cách (một số nguồn 2026 khuyên ~45s/ảnh).
- Model Sana có thể bỏ qua `width`/`height` yêu cầu và trả kích thước gốc
  của nó — kích thước thật luôn được đo từ file và ghi vào metadata.
- Token tùy chọn: `POLLINATIONS_TOKEN` (hoặc `POLLINATIONS_API_KEY`) trong
  env nếu đã đăng ký; không bao giờ ghi token vào file/log/report.

### ComfyUI local (tùy chọn)

Chỉ gọi `http://127.0.0.1:8188` khi health check `/system_stats` (2s) thành
công; không chạy → bỏ qua ghi lý do. **Không tự cài, không tải model.**
Cần cấu hình một trong hai:

- `--comfyui-workflow workflow_api.json`: workflow export dạng API, dùng
  placeholder `{{PROMPT}} {{NEGATIVE}} {{SEED}} {{WIDTH}} {{HEIGHT}}
  {{CHECKPOINT}}` (xem `comfyui_workflow.example.json`).
- `--comfyui-checkpoint <tên checkpoint>` (hoặc env `COMFYUI_CHECKPOINT`):
  dùng workflow txt2img tối thiểu tích hợp sẵn (CheckpointLoaderSimple →
  CLIPTextEncode ×2 → EmptyLatentImage → KSampler → VAEDecode → SaveImage).

Tên model cho provenance/license lấy từ `--comfyui-model`/`COMFYUI_MODEL`,
checkpoint, hoặc node CheckpointLoaderSimple trong workflow. Checkpoint
nhóm FLUX dev bị chặn; checkpoint lạ được chạy nhưng license ghi
`unverified` + cảnh báo trong report — tự xác minh quyền thương mại của
checkpoint trước khi đăng video kiếm tiền (SDXL = Open RAIL++-M, thương mại
được kèm use restrictions; schnell/Sana = Apache-2.0).

### Cloudflare Workers AI (tùy chọn)

Đặt env `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` (token quyền
Workers AI Read/Edit). Thiếu env → bỏ qua, không bắt buộc. Model cố định
`@cf/black-forest-labs/flux-1-schnell` (Apache-2.0); API chỉ nhận
`prompt`+`steps`, không nhận seed/kích thước (seed trong provenance chỉ là
khóa cache phía client). Free tier ~10.000 neurons/ngày. Token/account
không ghi vào repo/log/report/provenance.

## Test

```bash
python3 -m unittest discover -s video/tools/image_providers -v
```

Mock/fixture hoàn toàn, không mạng (`--mock-fixture` cho CLI). Bao phủ:
prompt builder + no-text, cache hash, chặn model non-commercial, fallback
khi provider lỗi/429 (429 tắt provider cho cả lượt), giãn cách rate limit,
cache hit không gọi mạng, skip licensed_stock/generated, dry-run.
