#!/usr/bin/env python3
"""Sidecar sinh ảnh free cho DesignPlan M8.11 (lớp asset ``generated``).

Chạy NGOÀI runtime server (server giữ zero runtime dependency): đọc một
DesignPlan JSON (bản trần hoặc artifact ``{"designPlan": {...}}``), với mỗi
scene chưa có asset stock/generated thì sinh ảnh minh họa từ
``visual.mechanism`` (elements + process) qua chuỗi fallback:

    stock CC (sidecar asset_fetch/ của phần 3, chạy trước)
      -> Pollinations (image.pollinations.ai, mặc định không key)
      -> ComfyUI local (chỉ khi đang chạy ở localhost:8188 + đã cấu hình)
      -> Cloudflare Workers AI FLUX schnell (chỉ khi có token/account env)
      -> procedural (giữ nguyên, ghi rõ lý do từng provider)

Nguyên tắc trung thực:
- Không provider nào sinh được thì scene giữ ``source: "procedural"`` kèm
  lý do từng lần thử — không fake ảnh, không bịa provenance.
- Model non-commercial (FLUX.1 dev/Kontext/Krea/Fill/Redux...) bị CHẶN cứng
  trong allowlist: kênh kiếm tiền không được dùng. Chỉ model có license
  thương mại rõ ràng (Sana/FLUX schnell = Apache-2.0) mới qua.
- Pollinations anonymous: tôn trọng rate limit 1 ảnh/45s/network
  (kiểm chứng thật 2026-12-18; docs legacy ghi 1 req/15s) — giãn cách giữa
  các lần gọi), gặp 429/402 thì DỪNG provider đó cho cả lượt chạy rồi
  fallback, không retry dồn dập.
- Cache theo hash(prompt+provider+model+seed+kích thước) kèm
  ``<hash>.metadata.json`` (provenance: provider, model, prompt, seed,
  thời gian, license). Chạy lại cùng prompt không gọi mạng nữa.
- Token (Pollinations/Cloudflare) chỉ đọc từ env, không ghi vào
  repo/log/report/provenance.

Ví dụ:
  python3 generate_image_assets.py design_plan.json \\
      --cache-dir ./generated-asset-cache --out design_plan.with-generated.json \\
      --report generated-asset-report.json
  python3 generate_image_assets.py design_plan.json --dry-run
  python3 generate_image_assets.py design_plan.json --mock-fixture fixture.json

Chi tiết license/giới hạn từng provider: xem README.md cùng thư mục.
"""
import argparse
import base64
import copy
import hashlib
import importlib.util
import json
import os
import re
import struct
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

USER_AGENT = "mathbits-image-providers/1.0 (M8.11 sidecar)"
MAX_IMAGE_BYTES = 25 * 1024 * 1024
NO_TEXT_SUFFIX = "no text, no letters, no numbers, no watermark"
STYLE_SUFFIX = (
    "clean flat educational illustration for students, soft colors, "
    "clear single focal composition, vertical 9:16 composition, "
    "generous empty space at the top and bottom for captions, "
    + NO_TEXT_SUFFIX + ", no logo, no caption, no labels"
)
# Primitive thuần chữ/bảng — ảnh sinh không mang được cơ chế, giữ procedural.
NON_GENERATABLE_PRIMITIVES = {"text_board_fallback"}

# ---------------------------------------------------------------------------
# Allowlist model theo license thương mại.
# Kiểm chứng 2026-12-18: GET https://image.pollinations.ai/models (anonymous,
# không key) trả ["sana"] — FLUX không còn trong tier anonymous của endpoint
# legacy; muốn FLUX phải có key (enter.pollinations.ai / gen.pollinations.ai).
# ---------------------------------------------------------------------------
MODEL_LICENSES = {
    # NVIDIA Sana — Apache-2.0 (weights; text encoder Gemma 2 theo Gemma
    # Terms of Use). Dùng thương mại được.
    "sana": "Apache-2.0",
    # FLUX.1 schnell — Apache-2.0, dùng thương mại được. Chỉ nhận tên ghi rõ
    # "schnell": tên "flux" trần mơ hồ (không phân biệt schnell/dev) bị chặn.
    "flux-schnell": "Apache-2.0",
    "flux.1-schnell": "Apache-2.0",
    "flux-1-schnell": "Apache-2.0",
    "@cf/black-forest-labs/flux-1-schnell": "Apache-2.0",
}
# Mẫu tên model non-commercial — chặn cứng bất kể provider.
NON_COMMERCIAL_PATTERNS = [
    r"flux.*\bdev\b", r"\bdev\b.*flux", r"kontext", r"krea", r"flux.*fill",
    r"flux.*redux", r"flux.*canny", r"flux.*depth", r"non[-_ ]?commercial",
    r"\bnc\b.*license", r"research[-_ ]?only",
]
CLOUDFLARE_MODEL = "@cf/black-forest-labs/flux-1-schnell"
POLLINATIONS_BASE = "https://image.pollinations.ai"
COMFYUI_DEFAULT_URL = "http://127.0.0.1:8188"


def fold(text):
    decomposed = unicodedata.normalize("NFD", str(text or ""))
    stripped = "".join(c for c in decomposed if unicodedata.category(c) != "Mn")
    return stripped.replace("đ", "d").replace("Đ", "d").lower().strip()


def model_license(model):
    """License thương mại của model trong allowlist, hoặc None nếu không rõ."""
    return MODEL_LICENSES.get(str(model or "").strip().lower())


def non_commercial_reason(model):
    """Lý do chặn nếu model thuộc nhóm non-commercial/mơ hồ, else None."""
    name = fold(model).replace("_", "-")
    if not name:
        return "thiếu tên model"
    for pattern in NON_COMMERCIAL_PATTERNS:
        if re.search(pattern, name):
            return (f"model '{model}' thuộc nhóm non-commercial "
                    "(FLUX dev/Kontext/Krea/Fill/Redux...) — cấm cho kênh "
                    "kiếm tiền, chỉ FLUX schnell/Sana (Apache-2.0) được phép")
    if name in ("flux", "flux.1", "flux-1", "flux1"):
        return (f"model '{model}' mơ hồ schnell/dev — phải ghi rõ "
                "'flux-schnell' (Apache-2.0) mới được phép")
    return None


def check_allowed_model(model):
    """Trả license nếu model được phép dùng thương mại; ném ValueError nếu chặn."""
    reason = non_commercial_reason(model)
    if reason:
        raise ValueError(reason)
    license_name = model_license(model)
    if license_name is None:
        raise ValueError(
            f"model '{model}' không nằm trong allowlist license thương mại "
            f"{sorted(MODEL_LICENSES)} — không dùng khi chưa kiểm chứng license")
    return license_name


def classify_checkpoint_license(checkpoint):
    """License cho checkpoint ComfyUI local do user tự cấu hình.

    Chặn cứng nhóm non-commercial đã biết; checkpoint lạ được phép nhưng
    ghi 'unverified' + cảnh báo (user tự chịu trách nhiệm kiểm chứng).
    Trả (license, warning|None). Ném ValueError nếu bị chặn.
    """
    reason = non_commercial_reason(checkpoint)
    if reason:
        raise ValueError(reason)
    name = fold(checkpoint).replace("_", "-")
    if "schnell" in name or "sana" in name:
        return "Apache-2.0", None
    if "sdxl" in name or "sd-xl" in name or "stable-diffusion-xl" in name:
        return ("CreativeML Open RAIL++-M (SDXL, thương mại được kèm "
                "use restrictions)"), None
    return ("unverified (checkpoint local do user cấu hình)",
            f"checkpoint '{checkpoint}' chưa kiểm chứng license — "
            "xác minh quyền thương mại trước khi đăng video kiếm tiền")


# ---------------------------------------------------------------------------
# Prompt builder: mechanism elements + process -> prompt EN, luôn no-text.
# Tái dùng bảng dịch element VI->EN của sidecar Openverse (phần 3) nếu có.
# ---------------------------------------------------------------------------
def _load_asset_fetch():
    sibling = Path(__file__).resolve().parent.parent / "asset_fetch" / \
        "fetch_openverse_assets.py"
    if not sibling.is_file():
        return None
    try:
        spec = importlib.util.spec_from_file_location(
            "mathbits_asset_fetch", sibling)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    except Exception:
        return None


_asset_fetch = _load_asset_fetch()
_element_keywords = getattr(_asset_fetch, "element_keywords", None)
# Từ tiếng Việt bỏ dấu — cụm chứa các từ này không phải tiếng Anh.
_VI_WORDS = getattr(_asset_fetch, "VI_WORDS", set()) | {
    "hoi", "bay", "len", "xuong", "nong", "lanh", "am", "nguoi"}

PRIMITIVE_SCENES = {
    "buoyancy_density": "an object floating on water showing buoyancy and density",
    "molecular_lattice": "a magnified molecular structure with connected particles",
    "stratified_layers": "clear horizontal layers stacked on top of each other",
    "two_state_comparison": "two side-by-side states being compared",
    "process_flow": "a step-by-step process flowing from left to right",
    "transformation": "an object transforming from one form into another",
    "ratio_board": "objects grouped in a clear proportion",
    "structure_diagram": "a clear structure made of connected parts",
    "timeline_board": "a sequence of events along a path",
    "algorithm_board": "ordered items being rearranged step by step",
}


def english_phrase(text):
    """Cụm tiếng Anh cho một element/process, hoặc None nếu không suy được."""
    if _element_keywords is not None:
        phrase = _element_keywords(text)
        # Bảng của asset_fetch có thể trả nguyên cụm VI bỏ dấu khi không
        # khớp từ điển (vd "hoi bay len") — lọc lại bằng _VI_WORDS.
        if phrase and not (set(fold(phrase).split()) & _VI_WORDS):
            return phrase
    folded = fold(text)
    if re.fullmatch(r"[a-z0-9][a-z0-9 \-]{1,60}", folded) and \
            len(folded.split()) <= 6 and \
            not (set(folded.split()) & _VI_WORDS):
        return folded
    return None


def build_prompt(mechanism):
    """Trả (prompt|None, reason_khi_none). Prompt luôn kèm no-text suffix."""
    mechanism = mechanism or {}
    primitive = str(mechanism.get("primitive") or "")
    if primitive in NON_GENERATABLE_PRIMITIVES:
        return None, f"primitive {primitive} thuần chữ/bảng, ảnh sinh không mang được cơ chế"
    elements = mechanism.get("elements") or []
    phrases = []
    for element in elements:
        phrase = english_phrase(element)
        if phrase and phrase not in phrases:
            phrases.append(phrase)
    scene = PRIMITIVE_SCENES.get(primitive)
    if not phrases and not scene:
        return None, "không suy được mô tả tiếng Anh từ mechanism elements/primitive"
    parts = []
    if phrases:
        parts.append("Educational illustration of " + " and ".join(phrases[:3]))
    if scene:
        parts.append(scene)
    process_phrase = english_phrase(mechanism.get("process"))
    if process_phrase and process_phrase not in phrases:
        parts.append(f"showing {process_phrase}")
    prompt = ", ".join(parts) + ", " + STYLE_SUFFIX
    assert NO_TEXT_SUFFIX in prompt
    return prompt, None


def scene_seed(prompt, base_seed=None, scene_index=None):
    if base_seed is not None:
        return int(base_seed) + int(scene_index or 0)
    digest = hashlib.sha256(prompt.encode("utf-8")).hexdigest()
    return int(digest[:8], 16) % (2 ** 31)


# ---------------------------------------------------------------------------
# Cache + metadata/provenance
# ---------------------------------------------------------------------------
def cache_key(prompt, provider, model, seed, width, height):
    raw = json.dumps(
        {"prompt": prompt, "provider": provider, "model": model,
         "seed": seed, "width": width, "height": height},
        ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:20]


IMAGE_SIGNATURES = [
    (b"\xff\xd8\xff", "jpg"),
    (b"\x89PNG\r\n\x1a\n", "png"),
    (b"GIF87a", "gif"),
    (b"GIF89a", "gif"),
]


def image_extension(body):
    for signature, extension in IMAGE_SIGNATURES:
        if body.startswith(signature):
            return extension
    if body[:4] == b"RIFF" and body[8:12] == b"WEBP":
        return "webp"
    return None


def image_dimensions(body):
    """(width, height) thật từ header PNG/JPEG/WebP, hoặc (None, None)."""
    try:
        if body.startswith(b"\x89PNG\r\n\x1a\n") and len(body) >= 24:
            width, height = struct.unpack(">II", body[16:24])
            return width, height
        if body.startswith(b"\xff\xd8"):
            offset = 2
            while offset + 9 < len(body):
                if body[offset] != 0xFF:
                    offset += 1
                    continue
                marker = body[offset + 1]
                if marker in (0xC0, 0xC1, 0xC2):
                    height, width = struct.unpack(
                        ">HH", body[offset + 5:offset + 9])
                    return width, height
                length = struct.unpack(">H", body[offset + 2:offset + 4])[0]
                offset += 2 + length
        if body[:4] == b"RIFF" and body[8:12] == b"WEBP" and \
                body[12:16] == b"VP8X" and len(body) >= 30:
            width = int.from_bytes(body[24:27], "little") + 1
            height = int.from_bytes(body[27:30], "little") + 1
            return width, height
    except (struct.error, IndexError):
        pass
    return None, None


def read_cached(cache_dir, key):
    """(metadata, path) nếu cache hit còn file ảnh, else None."""
    metadata_path = Path(cache_dir) / f"{key}.metadata.json"
    if not metadata_path.is_file():
        return None
    try:
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    cache_file = metadata.get("cacheFile")
    if not cache_file:
        return None
    path = Path(cache_dir) / cache_file
    if path.is_file() and path.stat().st_size > 0:
        return metadata, path
    return None


def write_cache(cache_dir, key, body, metadata):
    extension = image_extension(body)
    if extension is None:
        raise ProviderError(None, "nội dung trả về không phải ảnh nhận diện được")
    file_name = f"{key}.{extension}"
    path = Path(cache_dir) / file_name
    path.write_bytes(body)
    width, height = image_dimensions(body)
    metadata = dict(metadata)
    metadata.update(cacheKey=key, cacheFile=file_name, bytes=len(body),
                    width=width, height=height)
    (Path(cache_dir) / f"{key}.metadata.json").write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8")
    return metadata, path


# ---------------------------------------------------------------------------
# Transport + lỗi provider
# ---------------------------------------------------------------------------
class ProviderError(Exception):
    """Lỗi một provider; status=None là lỗi mạng/timeout."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status

    @property
    def rate_limited(self):
        return self.status in (429, 402)


class SkipProvider(Exception):
    """Provider không khả dụng (chưa cấu hình/không chạy) — ghi lý do, bỏ qua."""


def http_request(method, url, headers=None, json_body=None, timeout=90):
    """Trả (status, headers_lower, body). Ném ProviderError khi HTTP/lỗi mạng.

    Không bao giờ đưa header/token hay URL chứa account id vào message lỗi.
    """
    data = None
    request_headers = {"User-Agent": USER_AGENT}
    if headers:
        request_headers.update(headers)
    if json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        request_headers["Content-Type"] = "application/json"
    request = urllib.request.Request(
        url, data=data, headers=request_headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            body = response.read(MAX_IMAGE_BYTES + 1)
            response_headers = {k.lower(): v for k, v in response.headers.items()}
            return response.status, response_headers, body
    except urllib.error.HTTPError as error:
        detail = ""
        try:
            detail = error.read(300).decode("utf-8", "replace").strip()
        except Exception:
            pass
        raise ProviderError(
            error.code,
            f"HTTP {error.code}" + (f": {detail[:200]}" if detail else "")
        ) from error
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        raise ProviderError(None, f"lỗi mạng/timeout: {error}") from error


def _require_image(body, content_type, provider_label):
    if len(body) > MAX_IMAGE_BYTES:
        raise ProviderError(None, f"{provider_label}: ảnh vượt giới hạn "
                                  f"{MAX_IMAGE_BYTES // (1024 * 1024)}MB")
    if image_extension(body) is None:
        raise ProviderError(
            None, f"{provider_label}: nội dung trả về không phải ảnh "
                  f"({content_type or 'không rõ content-type'})")
    return body


# ---------------------------------------------------------------------------
# Provider: Pollinations (mặc định không key; anonymous chỉ còn sana)
# ---------------------------------------------------------------------------
def pollinations_generate(prompt, seed, width, height, config, transport,
                          environ):
    model = config["pollinations_model"]
    license_name = check_allowed_model(model)  # chặn dev/mơ hồ trước khi gọi
    params = {"model": model, "width": width, "height": height,
              "seed": seed, "nologo": "true"}
    url = (f"{POLLINATIONS_BASE}/prompt/"
           f"{urllib.parse.quote(prompt, safe='')}?"
           f"{urllib.parse.urlencode(params)}")
    headers = {}
    token = environ.get("POLLINATIONS_TOKEN") or \
        environ.get("POLLINATIONS_API_KEY")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    status, response_headers, body = transport(
        "GET", url, headers=headers, timeout=config["timeout_sec"])
    _require_image(body, response_headers.get("content-type"), "Pollinations")
    return {
        "body": body, "model": model, "license": license_name,
        "url": url, "sourceUrl": "https://pollinations.ai",
        "attribution": f"Generated with Pollinations ({model})",
        "extra": {"anonymous": not bool(token),
                  "contentType": response_headers.get("content-type")},
    }


# ---------------------------------------------------------------------------
# Provider: ComfyUI local (chỉ khi đang chạy + đã cấu hình workflow/checkpoint)
# ---------------------------------------------------------------------------
def comfyui_builtin_workflow(checkpoint, prompt, negative, seed, width, height):
    """Workflow txt2img tối thiểu (API format) cho checkpoint SD/SDXL thường."""
    return {
        "1": {"class_type": "CheckpointLoaderSimple",
              "inputs": {"ckpt_name": checkpoint}},
        "2": {"class_type": "CLIPTextEncode",
              "inputs": {"text": prompt, "clip": ["1", 1]}},
        "3": {"class_type": "CLIPTextEncode",
              "inputs": {"text": negative, "clip": ["1", 1]}},
        "4": {"class_type": "EmptyLatentImage",
              "inputs": {"width": width, "height": height, "batch_size": 1}},
        "5": {"class_type": "KSampler",
              "inputs": {"seed": seed, "steps": 20, "cfg": 7.0,
                         "sampler_name": "euler", "scheduler": "normal",
                         "denoise": 1.0, "model": ["1", 0],
                         "positive": ["2", 0], "negative": ["3", 0],
                         "latent_image": ["4", 0]}},
        "6": {"class_type": "VAEDecode",
              "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage",
              "inputs": {"filename_prefix": "mathbits", "images": ["6", 0]}},
    }


def substitute_workflow(node, values):
    """Thay placeholder {{PROMPT}}/{{SEED}}/... trong workflow API JSON."""
    if isinstance(node, dict):
        return {k: substitute_workflow(v, values) for k, v in node.items()}
    if isinstance(node, list):
        return [substitute_workflow(v, values) for v in node]
    if isinstance(node, str):
        for key, value in values.items():
            placeholder = "{{" + key + "}}"
            if node == placeholder:
                return value
            node = node.replace(placeholder, str(value))
        return node
    return node


def comfyui_workflow_checkpoint(workflow):
    for node in (workflow or {}).values():
        if isinstance(node, dict) and \
                node.get("class_type") == "CheckpointLoaderSimple":
            return (node.get("inputs") or {}).get("ckpt_name")
    return None


def comfyui_generate(prompt, seed, width, height, config, transport, environ,
                     sleep=time.sleep, state=None):
    base_url = (config.get("comfyui_url") or COMFYUI_DEFAULT_URL).rstrip("/")
    parsed = urllib.parse.urlparse(base_url)
    if parsed.hostname not in ("127.0.0.1", "localhost", "::1"):
        raise SkipProvider(
            f"ComfyUI chỉ gọi localhost (đang cấu hình {parsed.hostname})")
    # Health check ngắn, nhớ kết quả cho cả lượt chạy.
    if state is not None and "comfyui_health" in state:
        health_error = state["comfyui_health"]
    else:
        health_error = None
        try:
            transport("GET", f"{base_url}/system_stats", timeout=2)
        except ProviderError as error:
            health_error = str(error)
        if state is not None:
            state["comfyui_health"] = health_error
    if health_error:
        raise SkipProvider(
            f"ComfyUI không chạy ở {base_url} ({health_error}) — bỏ qua, "
            "không tự cài/không tải model")

    negative = "text, letters, numbers, watermark, logo, caption, blurry"
    checkpoint = config.get("comfyui_checkpoint") or \
        environ.get("COMFYUI_CHECKPOINT")
    workflow = None
    workflow_path = config.get("comfyui_workflow") or \
        environ.get("COMFYUI_WORKFLOW")
    if workflow_path:
        try:
            raw = json.loads(Path(workflow_path).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            raise SkipProvider(f"không đọc được ComfyUI workflow: {error}")
        workflow = substitute_workflow(raw, {
            "PROMPT": prompt, "NEGATIVE": negative, "SEED": seed,
            "WIDTH": width, "HEIGHT": height,
            "CHECKPOINT": checkpoint or ""})
        checkpoint = checkpoint or comfyui_workflow_checkpoint(workflow)
    elif checkpoint:
        workflow = comfyui_builtin_workflow(
            checkpoint, prompt, negative, seed, width, height)
    else:
        raise SkipProvider(
            "ComfyUI đang chạy nhưng chưa cấu hình workflow/checkpoint "
            "(--comfyui-workflow hoặc --comfyui-checkpoint/COMFYUI_CHECKPOINT)")

    model = config.get("comfyui_model") or environ.get("COMFYUI_MODEL") or \
        checkpoint
    if not model:
        raise SkipProvider(
            "không xác định được model/checkpoint ComfyUI cho provenance "
            "(đặt --comfyui-model hoặc COMFYUI_MODEL)")
    license_name, warning = classify_checkpoint_license(model)  # chặn dev...

    _, _, body = transport(
        "POST", f"{base_url}/prompt",
        json_body={"prompt": workflow, "client_id": str(uuid.uuid4())},
        timeout=30)
    try:
        prompt_id = json.loads(body)["prompt_id"]
    except (json.JSONDecodeError, KeyError, TypeError) as error:
        raise ProviderError(None, f"ComfyUI /prompt trả dữ liệu lạ: {error}")
    deadline = time.monotonic() + config["comfyui_timeout_sec"]
    image_ref = None
    while time.monotonic() < deadline:
        _, _, history_body = transport(
            "GET", f"{base_url}/history/{prompt_id}", timeout=10)
        try:
            history = json.loads(history_body).get(prompt_id) or {}
        except json.JSONDecodeError:
            history = {}
        for output in (history.get("outputs") or {}).values():
            images = (output or {}).get("images") or []
            if images:
                image_ref = images[0]
                break
        if image_ref:
            break
        status = (history.get("status") or {})
        if status.get("status_str") == "error":
            raise ProviderError(None, "ComfyUI workflow báo lỗi khi chạy")
        sleep(config.get("comfyui_poll_sec", 2))
    if not image_ref:
        raise ProviderError(
            None, f"ComfyUI không xong trong {config['comfyui_timeout_sec']}s")
    query = urllib.parse.urlencode({
        "filename": image_ref.get("filename", ""),
        "subfolder": image_ref.get("subfolder", ""),
        "type": image_ref.get("type", "output")})
    _, headers, body = transport(
        "GET", f"{base_url}/view?{query}", timeout=60)
    _require_image(body, headers.get("content-type"), "ComfyUI")
    return {
        "body": body, "model": str(model), "license": license_name,
        "url": None, "sourceUrl": base_url,
        "attribution": f"Generated locally with ComfyUI ({model})",
        "extra": {"warning": warning} if warning else {},
    }


# ---------------------------------------------------------------------------
# Provider: Cloudflare Workers AI FLUX schnell (tùy chọn, cần token/account)
# ---------------------------------------------------------------------------
def cloudflare_generate(prompt, seed, width, height, config, transport,
                        environ):
    model = config.get("cloudflare_model") or CLOUDFLARE_MODEL
    license_name = check_allowed_model(model)  # chỉ flux-1-schnell qua
    token = environ.get("CLOUDFLARE_API_TOKEN")
    account_id = environ.get("CLOUDFLARE_ACCOUNT_ID")
    if not token or not account_id:
        raise SkipProvider(
            "chưa đặt CLOUDFLARE_API_TOKEN/CLOUDFLARE_ACCOUNT_ID — bỏ qua "
            "Cloudflare (không bắt buộc)")
    if not re.fullmatch(r"[A-Za-z0-9_-]+", account_id):
        raise SkipProvider("CLOUDFLARE_ACCOUNT_ID chứa ký tự lạ — bỏ qua")
    url = (f"https://api.cloudflare.com/client/v4/accounts/{account_id}"
           f"/ai/run/{model}")
    # API chỉ nhận prompt + steps (không seed/width/height theo docs model).
    _, _, body = transport(
        "POST", url, headers={"Authorization": f"Bearer {token}"},
        json_body={"prompt": prompt, "steps": 4},
        timeout=config["timeout_sec"])
    try:
        payload = json.loads(body)
        image_b64 = payload["result"]["image"]
        image_body = base64.b64decode(image_b64)
    except (json.JSONDecodeError, KeyError, TypeError, ValueError) as error:
        raise ProviderError(
            None, f"Cloudflare trả dữ liệu không có result.image: {error}")
    _require_image(image_body, None, "Cloudflare")
    return {
        "body": image_body, "model": model, "license": license_name,
        "url": None,
        "sourceUrl": "https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/",
        "attribution": "Generated with Cloudflare Workers AI (FLUX.1 schnell)",
        "extra": {"seedSupported": False,
                  "note": "Cloudflare FLUX schnell không nhận seed/kích thước; "
                          "seed ghi trong provenance chỉ là khóa cache phía client"},
    }


PROVIDERS = {
    "pollinations": pollinations_generate,
    "comfyui": comfyui_generate,
    "cloudflare": cloudflare_generate,
}
DEFAULT_PROVIDER_ORDER = ["pollinations", "comfyui", "cloudflare"]


def provider_model_label(provider, config, environ):
    """Tên model dự kiến của provider (cho cache key trước khi gọi)."""
    if provider == "pollinations":
        return config["pollinations_model"]
    if provider == "cloudflare":
        return config.get("cloudflare_model") or CLOUDFLARE_MODEL
    if provider == "comfyui":
        return (config.get("comfyui_model") or environ.get("COMFYUI_MODEL")
                or config.get("comfyui_checkpoint")
                or environ.get("COMFYUI_CHECKPOINT") or "comfyui-local")
    return provider


# ---------------------------------------------------------------------------
# Asset contract (scene.visual.asset) — khớp designPlan.ts, không sửa nó.
# ---------------------------------------------------------------------------
def procedural_asset(mechanism, reason):
    asset = {"source": "procedural", "anchorRegions": {}, "reason": reason}
    elements = list((mechanism or {}).get("elements") or [])
    if elements:
        asset["mechanismElements"] = elements
    return asset


def generated_asset(metadata, cache_path, mechanism):
    asset = {
        "source": "generated",
        "path": str(cache_path),
        "license": metadata["license"],
        "attribution": metadata["attribution"],
        "sourceUrl": metadata["sourceUrl"],
        "provider": metadata["provider"],
        "model": metadata["model"],
        "anchorRegions": {},
        # focalRegion cố ý bỏ trống (undefined): sidecar không biết hình học
        # khung hình; renderer/QA điền khi compose. null sẽ fail validator.
        "provenance": {
            "prompt": metadata["prompt"],
            "seed": metadata["seed"],
            "generatedAt": metadata["generatedAt"],
            "cacheKey": metadata["cacheKey"],
            "width": metadata.get("width"),
            "height": metadata.get("height"),
        },
    }
    if metadata.get("url"):
        asset["url"] = metadata["url"]
    elements = list((mechanism or {}).get("elements") or [])
    if elements:
        asset["mechanismElements"] = elements
    return asset


def unwrap_plan(document):
    if isinstance(document, dict) and isinstance(document.get("designPlan"), dict):
        return document["designPlan"], True
    return document, False


def default_config():
    return {
        "providers": list(DEFAULT_PROVIDER_ORDER),
        "pollinations_model": "sana",
        "pollinations_delay_sec": 45.0,  # server ép 1 ảnh/45s/network
        # (kiểm chứng thật 2026-12-18, HTTP 402 FREE_LIMIT; docs legacy
        # ghi 1 req/15s nhưng thực tế chặt hơn)
        "cloudflare_model": CLOUDFLARE_MODEL,
        "comfyui_url": COMFYUI_DEFAULT_URL,
        "comfyui_workflow": None,
        "comfyui_checkpoint": None,
        "comfyui_model": None,
        "comfyui_timeout_sec": 180,
        "comfyui_poll_sec": 2,
        "width": 768,
        "height": 1344,
        "base_seed": None,
        "timeout_sec": 90,
        "force": False,
    }


def process_plan(document, cache_dir, config=None, dry_run=False,
                 transport=http_request, sleep=time.sleep,
                 environ=None, monotonic=time.monotonic):
    """Ghi asset generated vào bản sao plan; trả (document_mới, report)."""
    config = {**default_config(), **(config or {})}
    environ = os.environ if environ is None else environ
    output = copy.deepcopy(document)
    plan, _ = unwrap_plan(output)
    scenes = plan.get("scenes") if isinstance(plan, dict) else None
    if not isinstance(scenes, list):
        raise ValueError("DesignPlan JSON không có scenes[] — không xử lý được")
    cache_dir = Path(cache_dir)
    if not dry_run:
        cache_dir.mkdir(parents=True, exist_ok=True)
    report = {
        "tool": "generate_image_assets",
        "dryRun": dry_run,
        "providerOrder": config["providers"],
        "fallbackChain": ["licensed_stock (asset_fetch, chạy trước)"]
                         + config["providers"] + ["procedural"],
        "scenes": [],
        "counts": {"generated": 0, "cached": 0, "procedural": 0, "skipped": 0},
        "providerStates": {},
        "warnings": [],
    }
    state = {"disabled": {}, "last_pollinations_call": None}
    for scene in scenes:
        scene_index = scene.get("sceneIndex")
        visual = scene.setdefault("visual", {})
        mechanism = visual.get("mechanism")
        entry = {"sceneIndex": scene_index, "prompt": None, "seed": None,
                 "status": None, "reason": None, "attempts": []}
        existing = visual.get("asset") or {}
        if existing.get("source") == "licensed_stock":
            entry.update(status="skipped",
                         reason="scene đã có asset licensed_stock (stock CC "
                                "ưu tiên hơn generated), giữ nguyên")
            report["counts"]["skipped"] += 1
            report["scenes"].append(entry)
            continue
        if existing.get("source") == "generated" and not config["force"]:
            entry.update(status="skipped",
                         reason="scene đã có asset generated, giữ nguyên "
                                "(--force để sinh lại)")
            report["counts"]["skipped"] += 1
            report["scenes"].append(entry)
            continue
        if not mechanism:
            entry.update(status="procedural",
                         reason="scene không có visual.mechanism")
            if not dry_run:
                visual["asset"] = procedural_asset(mechanism, entry["reason"])
            report["counts"]["procedural"] += 1
            report["scenes"].append(entry)
            continue
        prompt, reason = build_prompt(mechanism)
        entry["prompt"] = prompt
        if prompt is None:
            entry.update(status="procedural", reason=reason)
            if not dry_run:
                visual["asset"] = procedural_asset(mechanism, reason)
            report["counts"]["procedural"] += 1
            report["scenes"].append(entry)
            continue
        seed = scene_seed(prompt, config["base_seed"], scene_index)
        entry["seed"] = seed
        if dry_run:
            entry.update(status="dry_run",
                         reason="dry-run: chỉ dựng prompt, không gọi mạng, "
                                "không sửa plan")
            report["scenes"].append(entry)
            continue

        generated = None
        for provider in config["providers"]:
            model_label = provider_model_label(provider, config, environ)
            key = cache_key(prompt, provider, model_label, seed,
                            config["width"], config["height"])
            cached = read_cached(cache_dir, key)
            if cached:
                metadata, cache_path = cached
                entry["attempts"].append(
                    {"provider": provider, "model": metadata["model"],
                     "status": "cached", "path": str(cache_path)})
                generated = (metadata, cache_path, True)
                break
            if provider in state["disabled"]:
                entry["attempts"].append(
                    {"provider": provider, "model": model_label,
                     "status": "disabled",
                     "reason": state["disabled"][provider]})
                continue
            # Giãn cách Pollinations anonymous ~1 req/15s.
            if provider == "pollinations" and \
                    state["last_pollinations_call"] is not None:
                elapsed = monotonic() - state["last_pollinations_call"]
                wait = config["pollinations_delay_sec"] - elapsed
                if wait > 0:
                    sleep(wait)
            started = time.monotonic()
            try:
                if provider == "pollinations":
                    state["last_pollinations_call"] = monotonic()
                generate = PROVIDERS[provider]
                if provider == "comfyui":
                    result = generate(prompt, seed, config["width"],
                                      config["height"], config, transport,
                                      environ, sleep=sleep, state=state)
                else:
                    result = generate(prompt, seed, config["width"],
                                      config["height"], config, transport,
                                      environ)
            except SkipProvider as error:
                entry["attempts"].append(
                    {"provider": provider, "model": model_label,
                     "status": "skipped", "reason": str(error)})
                continue
            except ValueError as error:  # model bị chặn license
                entry["attempts"].append(
                    {"provider": provider, "model": model_label,
                     "status": "blocked", "reason": str(error)})
                state["disabled"][provider] = str(error)
                continue
            except ProviderError as error:
                attempt = {"provider": provider, "model": model_label,
                           "status": "error", "httpStatus": error.status,
                           "reason": str(error)}
                entry["attempts"].append(attempt)
                if error.rate_limited or error.status == 503:
                    kind = "rate limit/quota" if error.rate_limited \
                        else "hết capacity (503)"
                    state["disabled"][provider] = (
                        f"{provider} HTTP {error.status} ({kind}) "
                        "— dừng provider này cho cả lượt chạy, không retry")
                    attempt["reason"] += "; " + state["disabled"][provider]
                elif error.status == 404 and provider == "pollinations":
                    state["disabled"][provider] = (
                        "Pollinations HTTP 404 — model không khả dụng ở tier "
                        "hiện tại (anonymous chỉ còn sana), dừng provider này")
                    attempt["reason"] += "; " + state["disabled"][provider]
                continue
            elapsed_sec = round(time.monotonic() - started, 2)
            metadata = {
                "provider": provider,
                "model": result["model"],
                "license": result["license"],
                "attribution": result["attribution"],
                "sourceUrl": result["sourceUrl"],
                "url": result.get("url"),
                "prompt": prompt,
                "seed": seed,
                "requestedWidth": config["width"],
                "requestedHeight": config["height"],
                "generatedAt": time.strftime(
                    "%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "elapsedSec": elapsed_sec,
                **(result.get("extra") or {}),
            }
            if metadata.get("warning"):
                report["warnings"].append(metadata["warning"])
            try:
                metadata, cache_path = write_cache(
                    cache_dir, key, result["body"], metadata)
            except ProviderError as error:
                entry["attempts"].append(
                    {"provider": provider, "model": model_label,
                     "status": "error", "reason": str(error)})
                continue
            entry["attempts"].append(
                {"provider": provider, "model": result["model"],
                 "status": "generated", "path": str(cache_path),
                 "elapsedSec": elapsed_sec,
                 "width": metadata.get("width"),
                 "height": metadata.get("height"),
                 "bytes": metadata.get("bytes")})
            generated = (metadata, cache_path, False)
            break

        if generated:
            metadata, cache_path, from_cache = generated
            visual["asset"] = generated_asset(metadata, cache_path, mechanism)
            entry.update(
                status="cached" if from_cache else "generated",
                provider=metadata["provider"], model=metadata["model"],
                license=metadata["license"], path=str(cache_path))
            report["counts"]["generated"] += 1
            if from_cache:
                report["counts"]["cached"] += 1
        else:
            reasons = "; ".join(
                f"{a['provider']}: {a.get('reason') or a['status']}"
                for a in entry["attempts"]) or "không provider nào khả dụng"
            entry.update(status="procedural",
                         reason=f"không sinh được ảnh ({reasons}) — giữ procedural")
            visual["asset"] = procedural_asset(mechanism, entry["reason"])
            report["counts"]["procedural"] += 1
        report["scenes"].append(entry)
    report["providerStates"] = {
        provider: {"disabledReason": reason}
        for provider, reason in state["disabled"].items()}
    return output, report


# ---------------------------------------------------------------------------
# Mock fixture (test/manual không mạng)
# ---------------------------------------------------------------------------
def mock_transport(fixture):
    """Transport giả từ fixture JSON.

    Định dạng: {"pollinations": {"status": 200, "contentType": "image/jpeg",
                                 "base64": "..."},
                "comfyui": {"running": true, "base64": "..."},
                "cloudflare": {"status": 200, "base64": "..."}}
    Provider thiếu trong fixture = lỗi mạng/không chạy.
    """
    def transport(method, url, headers=None, json_body=None, timeout=90):
        parsed = urllib.parse.urlparse(url)
        host = parsed.hostname or ""
        if host == "image.pollinations.ai":
            spec = fixture.get("pollinations")
            if not spec:
                raise ProviderError(None, "mock: không có pollinations")
            status = spec.get("status", 200)
            if status != 200:
                raise ProviderError(status, f"HTTP {status} (mock fixture)")
            return status, {"content-type": spec.get(
                "contentType", "image/jpeg")}, base64.b64decode(spec["base64"])
        if host in ("127.0.0.1", "localhost"):
            spec = fixture.get("comfyui")
            if not spec or not spec.get("running"):
                raise ProviderError(None, "mock: ComfyUI không chạy")
            if parsed.path == "/system_stats":
                return 200, {}, b"{}"
            if parsed.path == "/prompt":
                return 200, {}, json.dumps(
                    {"prompt_id": "mock-1"}).encode()
            if parsed.path.startswith("/history/"):
                return 200, {}, json.dumps({"mock-1": {"outputs": {
                    "7": {"images": [{"filename": "mock.png",
                                      "subfolder": "", "type": "output"}]}},
                    "status": {"status_str": "success"}}}).encode()
            if parsed.path == "/view":
                return 200, {"content-type": "image/png"}, \
                    base64.b64decode(spec["base64"])
            raise ProviderError(404, "mock comfyui path lạ")
        if host == "api.cloudflare.com":
            spec = fixture.get("cloudflare")
            if not spec:
                raise ProviderError(None, "mock: không có cloudflare")
            status = spec.get("status", 200)
            if status != 200:
                raise ProviderError(status, f"HTTP {status} (mock fixture)")
            return status, {}, json.dumps(
                {"success": True,
                 "result": {"image": spec["base64"]}}).encode()
        raise ProviderError(None, f"mock fixture không có host {host}")
    return transport


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("plan", help="DesignPlan JSON (trần hoặc {designPlan: ...})")
    parser.add_argument("--cache-dir", default="generated-asset-cache",
                        help="thư mục cache ảnh + metadata.json")
    parser.add_argument("--out", help="file plan bản sao đã ghi asset "
                                      "(mặc định <plan>.with-generated.json)")
    parser.add_argument("--report", help="file báo cáo JSON (mặc định in stdout)")
    parser.add_argument("--dry-run", action="store_true",
                        help="chỉ dựng prompt + báo cáo, không gọi mạng, không sửa plan")
    parser.add_argument("--mock-fixture", help="fixture JSON thay mạng thật (test)")
    parser.add_argument("--providers", default=",".join(DEFAULT_PROVIDER_ORDER),
                        help="thứ tự provider, vd pollinations,comfyui,cloudflare")
    parser.add_argument("--pollinations-model", default="sana",
                        help="model Pollinations (allowlist license; mặc định sana)")
    parser.add_argument("--pollinations-delay-sec", type=float, default=45.0,
                        help="giãn cách tối thiểu giữa 2 lần gọi Pollinations")
    parser.add_argument("--comfyui-url", default=COMFYUI_DEFAULT_URL)
    parser.add_argument("--comfyui-workflow",
                        help="workflow ComfyUI API JSON (placeholder {{PROMPT}}...)")
    parser.add_argument("--comfyui-checkpoint",
                        help="checkpoint local cho workflow txt2img tối thiểu")
    parser.add_argument("--comfyui-model",
                        help="tên model ComfyUI cho provenance/license check")
    parser.add_argument("--cloudflare-model", default=CLOUDFLARE_MODEL)
    parser.add_argument("--width", type=int, default=768)
    parser.add_argument("--height", type=int, default=1344)
    parser.add_argument("--seed", type=int, default=None,
                        help="seed gốc (mặc định suy từ hash prompt)")
    parser.add_argument("--force", action="store_true",
                        help="sinh lại cả scene đã có asset generated "
                             "(licensed_stock luôn giữ)")
    args = parser.parse_args(argv)

    providers = [p.strip() for p in args.providers.split(",") if p.strip()]
    unknown = [p for p in providers if p not in PROVIDERS]
    if unknown:
        print(json.dumps({"error": f"provider lạ: {unknown}"},
                         ensure_ascii=False))
        return 2
    plan_path = Path(args.plan)
    try:
        document = json.loads(plan_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        print(json.dumps({"error": f"không đọc được plan: {error}"},
                         ensure_ascii=False))
        return 2
    config = default_config()
    config.update(
        providers=providers,
        pollinations_model=args.pollinations_model,
        pollinations_delay_sec=0 if args.mock_fixture
        else args.pollinations_delay_sec,
        comfyui_url=args.comfyui_url,
        comfyui_workflow=args.comfyui_workflow,
        comfyui_checkpoint=args.comfyui_checkpoint,
        comfyui_model=args.comfyui_model,
        cloudflare_model=args.cloudflare_model,
        width=args.width, height=args.height,
        base_seed=args.seed, force=args.force)
    transport = http_request
    if args.mock_fixture:
        fixture = json.loads(Path(args.mock_fixture).read_text(encoding="utf-8"))
        transport = mock_transport(fixture)
    try:
        output, report = process_plan(
            document, args.cache_dir, config=config, dry_run=args.dry_run,
            transport=transport)
    except ValueError as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    out_path = Path(args.out) if args.out else \
        plan_path.with_suffix(".with-generated.json")
    out_path.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n",
                        encoding="utf-8")
    report["planIn"] = str(plan_path)
    report["planOut"] = str(out_path)
    report["cacheDir"] = str(args.cache_dir)
    report_text = json.dumps(report, ensure_ascii=False, indent=2)
    if args.report:
        Path(args.report).write_text(report_text + "\n", encoding="utf-8")
    print(report_text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
