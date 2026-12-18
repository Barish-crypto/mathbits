#!/usr/bin/env python3
"""Sidecar lấy ảnh stock có license rõ ràng (Openverse) cho DesignPlan M8.11.

Chạy NGOÀI runtime server (server giữ zero runtime dependency): đọc một
DesignPlan JSON (bản trần hoặc artifact ``{"designPlan": {...}}``), với mỗi
scene có ``visual.mechanism`` thì suy từ khóa tiếng Anh từ mechanism
elements/primitive, tìm ảnh trên Openverse API (chỉ license CC0 / CC BY /
CC BY-SA, lọc ``license_type=commercial``), tải ảnh vào thư mục cache kèm
``attribution.json``, rồi ghi ``scene.visual.asset`` vào BẢN SAO plan.

Nguyên tắc trung thực:
- Không lấy được ảnh (không có kết quả, license không đạt, lỗi mạng, 429)
  thì scene giữ ``source: "procedural"`` kèm ``reason`` rõ ràng — không fake
  stock, không bịa attribution.
- Gặp HTTP 429 (rate limit ẩn danh ~20 req/phút, 200/ngày/IP, IP dùng chung
  càng dễ dính) thì DỪNG ngay toàn bộ lượt chạy, ghi lý do vào báo cáo,
  không retry dồn dập. Scene chưa xử lý giữ procedural.
- Cache theo từ khóa: chạy lại cùng query không gọi API nữa.

Ví dụ:
  python3 fetch_openverse_assets.py design_plan.json \
      --cache-dir ./asset-cache --out design_plan.with-assets.json \
      --report asset-fetch-report.json
  python3 fetch_openverse_assets.py design_plan.json --dry-run
  python3 fetch_openverse_assets.py design_plan.json --mock-fixture fixture.json

Token tùy chọn: đặt OPENVERSE_ACCESS_TOKEN nếu đã đăng ký app Openverse
(giới hạn cao hơn). Không bao giờ ghi token vào file/log.
"""
import argparse
import base64
import copy
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

OPENVERSE_IMAGES_URL = "https://api.openverse.org/v1/images/"
ALLOWED_LICENSES = {"cc0", "by", "by-sa"}
USER_AGENT = "mathbits-asset-fetch/1.0 (M8.11 sidecar; Openverse client)"
MAX_IMAGE_BYTES = 15 * 1024 * 1024
# Primitive không có vật thể thật để chụp/tìm ảnh — giữ procedural, nói rõ.
NON_PHOTOGRAPHIC_PRIMITIVES = {"text_board_fallback"}

# Họ cơ chế vật lý/toán phổ biến: primitive -> từ khóa tiếng Anh nền.
PRIMITIVE_KEYWORDS = {
    "buoyancy_density": "iceberg floating water",
    "molecular_lattice": "water molecules structure",
    "stratified_layers": "ice layers insulation",
    "two_state_comparison": None,  # phụ thuộc elements
    "process_flow": None,
    "transformation": None,
    "ratio_board": None,
    "structure_diagram": None,
    "timeline_board": None,
    "algorithm_board": None,
}

# Từ điển phần tử VI (đã bỏ dấu) -> cụm tiếng Anh tìm ảnh. Khớp theo cụm
# dài nhất trước; element không có trong bảng và không phải ASCII thì bỏ qua.
ELEMENT_KEYWORDS = [
    ("tang bang", "iceberg"),
    ("cuc bang", "ice cube"),
    ("bang noi", "ice floating water"),
    ("bang", "ice"),
    ("nuoc nong", "hot water steam cup"),
    ("coc nong", "hot cup steam"),
    ("coc lanh", "cold glass water"),
    ("nuoc lanh", "cold water glass"),
    ("nuoc", "water"),
    ("hoi nuoc", "steam"),
    ("bay hoi", "evaporation steam"),
    ("dong dac", "freezing ice"),
    ("phan tu", "molecules"),
    ("lien ket hydro", "hydrogen bond water"),
    ("mat do", "density floating"),
    ("noi", "floating"),
    ("chim", "sinking underwater"),
    ("lop cach nhiet", "insulation layers"),
    ("cach nhiet", "insulation"),
    ("mau xanh", "blue veins blood"),
    ("tinh mach", "veins arm"),
    ("mau", "blood"),
    ("con lac", "pendulum"),
    ("trong luc", "gravity falling"),
    ("roi tu do", "free fall"),
    ("ma sat", "friction"),
    ("anh sang", "light prism"),
    ("khuc xa", "light refraction prism"),
    ("cau vong", "rainbow"),
    ("song am", "sound waves"),
    ("dien", "electricity lightning"),
    ("nam cham", "magnet"),
    ("trai dat", "earth planet"),
    ("mat trang", "moon"),
    ("mat troi", "sun"),
    ("nguyet thuc", "lunar eclipse"),
    ("nhat thuc", "solar eclipse"),
    ("sap xep", "sorting numbers"),
    ("dem", "counting numbers"),
    ("tim kiem nhi phan", "binary search"),
    ("do thi", "graph network"),
    ("cay", "tree diagram"),
    ("hinh tron", "circle geometry"),
    ("tam giac", "triangle geometry"),
    ("phan so", "fractions"),
    ("so nguyen to", "prime numbers"),
    ("xac suat", "dice probability"),
    ("xuc xac", "dice"),
    ("dong xu", "coin flip"),
    ("la bai", "playing cards"),
    ("ban co", "chess board"),
    ("gach", "bricks stacking"),
    ("cau thang", "stairs"),
    ("dong ho", "clock time"),
    ("lich", "calendar"),
    ("ban do", "map"),
    ("nhiet ke", "thermometer"),
    ("can", "balance scale weight"),
    ("banh rang", "gears"),
    ("ro rang", "pulley"),
    ("don bay", "lever"),
    ("mat phang nghieng", "inclined plane ramp"),
    ("lo xo", "spring coil"),
    ("kinh lup", "magnifying glass"),
    ("ong nghiem", "test tubes laboratory"),
    ("phong thi nghiem", "science laboratory"),
    ("may tinh", "computer"),
    ("ban phim", "keyboard"),
    ("sach", "books"),
    ("but chi", "pencil"),
    ("thuoc ke", "ruler measuring"),
]


def fold(text):
    """Bỏ dấu tiếng Việt + lowercase để khớp từ điển."""
    decomposed = unicodedata.normalize("NFD", str(text or ""))
    stripped = "".join(c for c in decomposed if unicodedata.category(c) != "Mn")
    return stripped.replace("đ", "d").replace("Đ", "d").lower().strip()


# Từ tiếng Việt (đã bỏ dấu) — element chứa các từ này mà không khớp từ điển
# thì KHÔNG phải tiếng Anh, tránh gửi query rác kiểu "ti le phan tram".
VI_WORDS = {
    "ti", "le", "phan", "tram", "cua", "va", "trong", "khi", "duoc", "mot",
    "cac", "nay", "cho", "voi", "tu", "den", "theo", "hon", "nhat", "khong",
    "co", "lam", "can", "moi", "la", "se", "da", "bi", "ve", "tren", "duoi",
    "giua", "sau", "truoc", "luc", "kieu", "cach", "su", "viec", "nguoi",
    "hinh", "dang", "khoi", "luong", "toc", "nhiet", "ap", "suat", "the",
    "tich", "dien", "chieu", "cao", "rong", "dai", "ngan", "lon", "nho",
    "tang", "giam", "doi", "bien", "chuyen", "dong", "dung", "yen", "quay",
}


def element_keywords(element):
    folded = fold(element)
    if not folded:
        return None
    for phrase, english in sorted(ELEMENT_KEYWORDS, key=lambda kv: -len(kv[0])):
        if re.search(rf"\b{re.escape(phrase)}\b", folded):
            return english
    # Element đã là tiếng Anh/ASCII ngắn (vd "Mpemba", "ice cube") dùng thẳng,
    # trừ khi chứa từ tiếng Việt bỏ dấu.
    if (re.fullmatch(r"[a-z0-9][a-z0-9 \-]{1,40}", folded)
            and len(folded.split()) <= 4
            and not (set(folded.split()) & VI_WORDS)):
        return folded
    return None


def derive_query(mechanism):
    """Từ khóa EN cho một scene: elements trước, primitive làm nền/fallback.

    Trả (query | None, reason_khi_none).
    """
    primitive = str((mechanism or {}).get("primitive") or "")
    if primitive in NON_PHOTOGRAPHIC_PRIMITIVES:
        return None, f"primitive {primitive} không có vật thể thật để tìm ảnh stock"
    elements = (mechanism or {}).get("elements") or []
    phrases = []
    for element in elements:
        keyword = element_keywords(element)
        if keyword and keyword not in phrases:
            phrases.append(keyword)
        if len(phrases) >= 2:
            break
    if phrases:
        return " ".join(phrases), None
    base = PRIMITIVE_KEYWORDS.get(primitive)
    if base:
        return base, None
    return None, "không suy được từ khóa tiếng Anh từ mechanism elements/primitive"


class RateLimited(Exception):
    """HTTP 429 từ Openverse — dừng ngay, không retry."""


class FetchError(Exception):
    """Lỗi lấy ảnh không phải rate limit (mạng, HTTP khác, dữ liệu hỏng)."""


def http_get_json(url, token=None, timeout=30):
    headers = {"Accept": "application/json", "User-Agent": USER_AGENT}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        if error.code == 429:
            raise RateLimited("Openverse HTTP 429 (rate limit ẩn danh)") from error
        raise FetchError(f"Openverse HTTP {error.code}") from error
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        raise FetchError(f"lỗi mạng/JSON khi gọi Openverse: {error}") from error


def http_get_bytes(url, timeout=60):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            content_type = (response.headers.get("Content-Type") or "").split(";")[0].strip()
            body = response.read(MAX_IMAGE_BYTES + 1)
    except urllib.error.HTTPError as error:
        if error.code == 429:
            raise RateLimited("tải ảnh HTTP 429 (rate limit)") from error
        raise FetchError(f"tải ảnh HTTP {error.code}") from error
    except (urllib.error.URLError, TimeoutError) as error:
        raise FetchError(f"lỗi mạng khi tải ảnh: {error}") from error
    if len(body) > MAX_IMAGE_BYTES:
        raise FetchError(f"ảnh vượt giới hạn {MAX_IMAGE_BYTES // (1024 * 1024)}MB")
    return body, content_type


def search_openverse(query, token=None, page_size=5, get_json=http_get_json):
    params = {
        "q": query,
        "license": ",".join(sorted(ALLOWED_LICENSES)),
        "license_type": "commercial",
        "page_size": max(1, min(page_size, 20)),
        "page": 1,
    }
    url = OPENVERSE_IMAGES_URL + "?" + urllib.parse.urlencode(params)
    data = get_json(url, token=token)
    return data.get("results") or []


IMAGE_SIGNATURES = [
    (b"\xff\xd8\xff", "jpg"),
    (b"\x89PNG\r\n\x1a\n", "png"),
    (b"GIF87a", "gif"),
    (b"GIF89a", "gif"),
]


def image_extension(body, content_type):
    for signature, extension in IMAGE_SIGNATURES:
        if body.startswith(signature):
            return extension
    if body[:4] == b"RIFF" and body[8:12] == b"WEBP":
        return "webp"
    return None


def pick_result(results, min_width=0):
    """Chọn kết quả đầu tiên đạt license + có URL ảnh trực tiếp (+ bề ngang).

    Kiểm tra license lại phía client dù đã lọc ở API — metadata bên thứ ba
    không đáng tin tuyệt đối. Trả (result | None, reason_khi_none).
    """
    saw_any = False
    for result in results:
        saw_any = True
        license_code = str(result.get("license") or "").lower()
        if license_code not in ALLOWED_LICENSES:
            continue
        if not result.get("url"):
            continue
        width = result.get("width") or 0
        if min_width and width and width < min_width:
            continue
        return result, None
    if not saw_any:
        return None, "Openverse không trả kết quả nào cho từ khóa"
    return None, "không kết quả nào đạt license CC0/BY/BY-SA + URL ảnh dùng được"


def attribution_record(result, query):
    license_code = str(result.get("license") or "").lower()
    version = str(result.get("license_version") or "").strip()
    # Dạng contract DesignPlan nhận diện: "CC0 1.0" / "CC BY 2.0" / "CC BY-SA 3.0".
    license_name = {"cc0": "CC0", "by": "CC BY", "by-sa": "CC BY-SA"}.get(
        license_code, license_code.upper())
    license_label = license_name + (f" {version}" if version else "")
    return {
        "openverseId": result.get("id"),
        "title": result.get("title"),
        "creator": result.get("creator"),
        "creatorUrl": result.get("creator_url"),
        "license": license_label,
        "licenseCode": license_code,
        "licenseUrl": result.get("license_url"),
        "attribution": result.get("attribution"),
        "sourceUrl": result.get("foreign_landing_url"),
        "imageUrl": result.get("url"),
        "provider": result.get("provider") or result.get("source"),
        "width": result.get("width"),
        "height": result.get("height"),
        "query": query,
        "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "note": "Openverse tổng hợp metadata bên thứ ba, không tự xác minh "
                "license — kiểm tra lại sourceUrl trước khi đăng thương mại.",
    }


def procedural_asset(mechanism, reason):
    # Theo contract SceneVisualAsset (designPlan.ts): trường optional vắng
    # mặt thay vì null; mechanismElements khai mà rỗng bị validator chặn.
    # "reason" là trường phụ sidecar ghi để người duyệt biết vì sao giữ
    # procedural — validator bỏ qua trường lạ, clone asset giữ nguyên.
    asset = {"source": "procedural", "reason": reason}
    elements = list((mechanism or {}).get("elements") or [])
    if elements:
        asset["mechanismElements"] = elements
    return asset


def licensed_asset(record, cache_path, mechanism):
    asset = {
        "source": "licensed_stock",
        "path": str(cache_path),
        "url": record["imageUrl"],
        "license": record["license"],
        "attribution": record["attribution"],
        "sourceUrl": record["sourceUrl"],
        # Trường phụ cho dashboard/provenance duyệt credit (validator bỏ qua).
        "licenseUrl": record["licenseUrl"],
        "title": record["title"],
        "creator": record["creator"],
    }
    elements = list((mechanism or {}).get("elements") or [])
    if elements:
        asset["mechanismElements"] = elements
    # focalRegion/anchorRegions: sidecar không biết hình học khung hình nên
    # KHÔNG khai (optional) — renderer/QA điền khi compose thay vì bịa vùng.
    return asset


def cache_key(query):
    return hashlib.sha256(query.encode("utf-8")).hexdigest()[:16]


def read_cache_index(cache_dir):
    index_path = Path(cache_dir) / "attribution.json"
    if index_path.is_file():
        try:
            data = json.loads(index_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except (OSError, json.JSONDecodeError):
            pass
    return {}


def write_cache_index(cache_dir, index):
    index_path = Path(cache_dir) / "attribution.json"
    index_path.write_text(
        json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def fetch_for_query(query, cache_dir, index, token=None, min_width=0,
                    get_json=http_get_json, get_bytes=http_get_bytes):
    """Trả (record, cache_path, from_cache). Ném RateLimited/FetchError."""
    key = cache_key(query)
    cached = index.get(key)
    if cached and cached.get("cacheFile"):
        cached_path = Path(cache_dir) / cached["cacheFile"]
        if cached_path.is_file() and cached_path.stat().st_size > 0:
            return cached, cached_path, True
    results = search_openverse(query, token=token, get_json=get_json)
    result, reason = pick_result(results, min_width=min_width)
    if result is None:
        raise FetchError(reason)
    body, content_type = get_bytes(result["url"])
    extension = image_extension(body, content_type)
    if extension is None:
        raise FetchError(f"nội dung tải về không phải ảnh nhận diện được ({content_type or '?'})")
    record = attribution_record(result, query)
    file_name = f"{key}-{record['openverseId'] or 'image'}.{extension}"
    cache_path = Path(cache_dir) / file_name
    cache_path.write_bytes(body)
    record["cacheFile"] = file_name
    # attribution.json cạnh từng ảnh + chỉ mục chung theo query.
    Path(str(cache_path) + ".attribution.json").write_text(
        json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    index[key] = record
    write_cache_index(cache_dir, index)
    return record, cache_path, False


def unwrap_plan(document):
    """Chấp nhận DesignPlan trần hoặc artifact {"designPlan": {...}}."""
    if isinstance(document, dict) and isinstance(document.get("designPlan"), dict):
        return document["designPlan"], True
    return document, False


def process_plan(document, cache_dir, dry_run=False, token=None, min_width=0,
                 delay_sec=1.1, get_json=http_get_json, get_bytes=http_get_bytes,
                 sleep=time.sleep):
    """Ghi asset vào bản sao plan; trả (document_mới, report)."""
    output = copy.deepcopy(document)
    plan, _ = unwrap_plan(output)
    scenes = plan.get("scenes") if isinstance(plan, dict) else None
    if not isinstance(scenes, list):
        raise ValueError("DesignPlan JSON không có scenes[] — không xử lý được")
    cache_dir = Path(cache_dir)
    if not dry_run:
        cache_dir.mkdir(parents=True, exist_ok=True)
    index = read_cache_index(cache_dir) if not dry_run else {}
    report = {
        "tool": "fetch_openverse_assets",
        "dryRun": dry_run,
        "allowedLicenses": sorted(ALLOWED_LICENSES),
        "stoppedDueToRateLimit": False,
        "scenes": [],
        "counts": {"licensed_stock": 0, "cached": 0, "procedural": 0, "skipped": 0},
    }
    api_calls = 0
    for scene in scenes:
        scene_index = scene.get("sceneIndex")
        visual = scene.setdefault("visual", {})
        mechanism = visual.get("mechanism")
        entry = {"sceneIndex": scene_index, "query": None, "status": None, "reason": None}
        existing = visual.get("asset") or {}
        if existing.get("source") in ("licensed_stock", "generated"):
            entry.update(status="skipped",
                         reason=f"scene đã có asset {existing['source']}, giữ nguyên")
            report["counts"]["skipped"] += 1
            report["scenes"].append(entry)
            continue
        if not mechanism:
            entry.update(status="procedural", reason="scene không có visual.mechanism")
            if not dry_run:
                visual["asset"] = procedural_asset(mechanism, entry["reason"])
            report["counts"]["procedural"] += 1
            report["scenes"].append(entry)
            continue
        query, reason = derive_query(mechanism)
        entry["query"] = query
        if query is None:
            entry.update(status="procedural", reason=reason)
            if not dry_run:
                visual["asset"] = procedural_asset(mechanism, reason)
            report["counts"]["procedural"] += 1
            report["scenes"].append(entry)
            continue
        if report["stoppedDueToRateLimit"]:
            entry.update(status="procedural",
                         reason="đã dừng vì HTTP 429 ở scene trước, không gọi thêm")
            if not dry_run:
                visual["asset"] = procedural_asset(mechanism, entry["reason"])
            report["counts"]["procedural"] += 1
            report["scenes"].append(entry)
            continue
        if dry_run:
            entry.update(status="dry_run",
                         reason="dry-run: chỉ suy từ khóa, không gọi mạng, không sửa plan")
            report["scenes"].append(entry)
            continue
        # Nhịp gọi API thưa để tôn trọng giới hạn ẩn danh (~20/phút).
        if api_calls > 0 and delay_sec > 0:
            sleep(delay_sec)
        try:
            record, cache_path, from_cache = fetch_for_query(
                query, cache_dir, index, token=token, min_width=min_width,
                get_json=get_json, get_bytes=get_bytes)
            if not from_cache:
                api_calls += 1
        except RateLimited as error:
            api_calls += 1
            report["stoppedDueToRateLimit"] = True
            entry.update(status="procedural",
                         reason=f"{error} — dừng toàn bộ lượt chạy, không retry; "
                                "chờ quota hồi hoặc đăng ký token Openverse")
            visual["asset"] = procedural_asset(mechanism, entry["reason"])
            report["counts"]["procedural"] += 1
            report["scenes"].append(entry)
            continue
        except FetchError as error:
            api_calls += 1
            entry.update(status="procedural", reason=str(error))
            visual["asset"] = procedural_asset(mechanism, entry["reason"])
            report["counts"]["procedural"] += 1
            report["scenes"].append(entry)
            continue
        visual["asset"] = licensed_asset(record, cache_path, mechanism)
        entry.update(status="cached" if from_cache else "fetched",
                     license=record["license"], attribution=record["attribution"],
                     sourceUrl=record["sourceUrl"], path=str(cache_path))
        report["counts"]["licensed_stock"] += 1
        if from_cache:
            report["counts"]["cached"] += 1
        report["scenes"].append(entry)
    report["apiCalls"] = api_calls
    return output, report


def mock_transports(fixture):
    """Transport giả từ fixture JSON — test/manual không gọi mạng thật.

    Định dạng: {"queries": {"<query>": <Openverse response>},
                "downloads": {"<url>": {"contentType": "...", "base64": "..."}},
                "rateLimitQueries": ["<query>", ...]}
    """
    queries = fixture.get("queries") or {}
    downloads = fixture.get("downloads") or {}
    rate_limited = set(fixture.get("rateLimitQueries") or [])

    def get_json(url, token=None):
        query = urllib.parse.parse_qs(urllib.parse.urlparse(url).query).get("q", [""])[0]
        if query in rate_limited:
            raise RateLimited("Openverse HTTP 429 (mock fixture)")
        if query not in queries:
            return {"result_count": 0, "results": []}
        return queries[query]

    def get_bytes(url):
        entry = downloads.get(url)
        if entry is None:
            raise FetchError(f"mock fixture không có download cho {url}")
        return base64.b64decode(entry["base64"]), entry.get("contentType", "image/jpeg")

    return get_json, get_bytes


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("plan", help="DesignPlan JSON (trần hoặc {designPlan: ...})")
    parser.add_argument("--cache-dir", default="asset-cache",
                        help="thư mục cache ảnh + attribution.json (mặc định ./asset-cache)")
    parser.add_argument("--out", help="file plan bản sao đã ghi asset "
                                      "(mặc định <plan>.with-assets.json)")
    parser.add_argument("--report", help="file báo cáo JSON (mặc định in ra stdout)")
    parser.add_argument("--dry-run", action="store_true",
                        help="chỉ suy từ khóa + báo cáo, không gọi mạng, không sửa plan")
    parser.add_argument("--mock-fixture", help="fixture JSON thay mạng thật (test)")
    parser.add_argument("--min-width", type=int, default=0,
                        help="bề ngang ảnh tối thiểu (px) nếu metadata có width")
    parser.add_argument("--delay-sec", type=float, default=1.1,
                        help="nghỉ giữa các lần gọi API (mặc định 1.1s)")
    args = parser.parse_args(argv)

    plan_path = Path(args.plan)
    try:
        document = json.loads(plan_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        print(json.dumps({"error": f"không đọc được plan: {error}"}, ensure_ascii=False))
        return 2
    get_json, get_bytes = http_get_json, http_get_bytes
    if args.mock_fixture:
        fixture = json.loads(Path(args.mock_fixture).read_text(encoding="utf-8"))
        get_json, get_bytes = mock_transports(fixture)
    try:
        output, report = process_plan(
            document, args.cache_dir, dry_run=args.dry_run,
            token=os.environ.get("OPENVERSE_ACCESS_TOKEN") or None,
            min_width=args.min_width,
            delay_sec=0 if args.mock_fixture else args.delay_sec,
            get_json=get_json, get_bytes=get_bytes)
    except ValueError as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 2
    out_path = Path(args.out) if args.out else plan_path.with_suffix(".with-assets.json")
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
