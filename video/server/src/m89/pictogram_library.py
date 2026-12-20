"""Thư viện pictogram mở rộng (làn 7) — module riêng, chưa nối renderer.

Bổ sung 60 icon phủ các họ audit còn thiếu hình: vật lý (nam châm, lò xo,
con lắc, thấu kính, pin), hóa (ống nghiệm, bình tam giác, tinh thể),
sinh (tế bào, ADN, virus, chim, ong, bướm, táo), toán (xúc xắc, đồng xu,
tam giác, tròn, vuông), địa lý (núi, sông, biển), công nghệ (robot,
chìa khóa, ổ khóa).

Cùng phong cách icon trong ``scene_graph_renderer.py``: hàm
``draw(draw, box, t, label)``, khung ``_icon_frame``, màu ngữ nghĩa,
deterministic theo ``t``. Module tự chứa fold tiếng Việt riêng, KHÔNG
import ``scene_graph_renderer`` để tránh vòng lặp và không chồng diff
đang sửa file đó. Main nối vào sau bằng 3 dòng (xem báo cáo làn 7).
"""
from __future__ import annotations

import math
import re
import unicodedata
from typing import Any, Callable, Dict, List, Optional, Tuple

Box = Tuple[int, int, int, int]
Color = Tuple[int, int, int]

WHITE: Color = (241, 245, 249)
SLATE: Color = (100, 116, 139)
GOLD: Color = (250, 204, 21)
CYAN: Color = (56, 189, 248)
GREEN: Color = (52, 211, 153)
RED: Color = (248, 113, 113)
VIOLET: Color = (167, 139, 250)
PINK: Color = (244, 114, 182)
ORANGE: Color = (251, 146, 60)


def _fold_vi(text: Any) -> str:
    s = str(text or "").lower().replace("đ", "d")
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return " ".join(s.split())


# Thứ tự = độ đặc hiệu: bình tam giác trước tam giác, ổ khóa trước khóa,
# núi lửa không thuộc module này (volcano ở renderer chính) nên núi
# loại trừ "nui lua". Cụm gây nhiễu bị gỡ trước khi khớp.
EXTRA_PICTOGRAM_PATTERNS: List[Tuple[str, str]] = [
    # Goldfish-memory: bể cá trước cá vàng trước cá chung; lịch trước
    # các cụm thời gian; não cá/vùng não là hình thật, không hộp chữ.
    ("fishbowl", r"be ca|binh ca|ho ca kinh|be kinh nuoi ca|fishbowl|fish bowl|aquarium"),
    ("goldfish", r"ca vang|goldfish"),
    ("calendar", r"to lich|lich thang|lich treo|lich de ban|lich nam|cuon lich|lich trinh|\blich\b"),
    # Birthday: bánh/nến/bóng bay hero lớn, cụm đặc hiệu.
    ("birthday_cake", r"banh sinh nhat|banh kem sinh nhat|birthday cake"),
    ("candle", r"cay nen|nen sinh nhat|ngon nen|\bcandle\b"),
    ("balloon", r"bong bay|qua bong bay|bong bong bay|\bballoon\b"),
    ("brain", r"bo nao|nao bo|vo nao|vung nao|nao ca|hoi hai ma|\bbrain\b"),
    ("fish", r"con ca|ca chep|ca bien|ca song|ca hoi|ca ro|ca tram|ca loc"),
    # Vacuum (làn 18 verdict): hình chính lông vũ/búa/bi sắt phải là
    # pictogram lớn; buồng chân không chỉ khớp cụm vật chứa cụ thể.
    ("vacuum_chamber", r"buong chan khong|ong chan khong|binh chan khong|vacuum chamber"),
    ("iron_ball", r"qua bi sat|bi sat|qua bi thep|bi thep|vien bi sat|iron ball"),
    ("feather", r"long vu|long chim ung|long chim|canh long vu|\bfeather\b"),
    ("hammer", r"cai bua|bua sat|bua thep|bua dong dinh|bua bo cui|\bbua\b|\bhammer\b"),
    # Đợt 5 (audit tần suất còn lại): cụm đặc hiệu, tránh trừu tượng —
    # giấy tờ hành chính, góc nhìn/góc phố, kim loại trần không khớp.
    ("engine", r"dong co dot trong|dong co dien|\bdong co\b|\bengine\b"),
    ("ground", r"mat dat|be mat dat"),
    ("paper", r"to giay|giay trang|trang giay"),
    ("building", r"toa nha|cao oc"),
    ("atmosphere", r"khi quyen|lop khi quyen"),
    ("metal_bar", r"thanh kim loai|mieng kim loai|kim loai sat|kim loai thep|thanh sat|thanh thep"),
    ("angle", r"goc vuong|goc nhon|goc tu|goc hinh hoc"),
    # Đợt 4 (audit tần suất curated pool): phân tử 43, thiên hà 16,
    # hạt nhân 14, protein 13, bản đồ 12, đồng hồ 11, máy tính 7,
    # enzyme 7, điện thoại 6, cánh cửa/lục giác 5.
    ("nucleus", r"hat nhan nguyen tu|hat nhan te bao|\bhat nhan\b"),
    ("molecule", r"phan tu"),
    ("galaxy", r"thien ha|dai ngan ha|milky way"),
    ("protein", r"\bprotein\b|chat dam"),
    ("enzyme", r"\benzyme\b|\benzim\b|men tieu hoa"),
    ("map", r"ban do"),
    ("clock", r"dong ho treo tuong|dong ho deo tay|\bdong ho\b"),
    ("computer", r"may tinh|may vi tinh|\blaptop\b"),
    ("phone", r"dien thoai|smartphone"),
    ("door", r"canh cua|cua ra vao|cua chinh"),
    ("hexagon", r"luc giac"),
    # Đợt 3: nhạc cụ/thể thao/nghề/thực phẩm. Cụm đặc hiệu: trống rỗng,
    # cúp điện, tạ ơn, màu cam/camera, trứng/sữa/cơm trần không khớp.
    ("guitar", r"dan ghi ta|ghi ta|dan guitar|\bguitar\b"),
    ("piano", r"dan piano|dan duong cam|\bpiano\b"),
    ("drum", r"cai trong|trong nhac cu|danh trong|go trong|bo trong nhac"),
    ("trumpet", r"ken trumpet|\btrumpet\b|ken dong"),
    ("trophy", r"cup vo dich|chiec cup|nang cup|cup vang|giai cup"),
    ("medal", r"huy chuong"),
    ("dumbbell", r"qua ta|ta tay|nang ta|tap ta|don ta"),
    ("bicycle", r"xe dap"),
    ("doctor", r"bac si"),
    ("teacher", r"giao vien|thay giao|co giao"),
    ("farmer", r"nong dan"),
    ("astronaut", r"phi hanh gia"),
    ("bread", r"banh mi|banh my|o banh mi"),
    ("egg", r"qua trung|trung ga|trung vit|long do trung"),
    ("milk", r"ly sua|hop sua|sua tuoi|chai sua"),
    ("rice_bowl", r"bat com|chen com|dia com|com trang"),
    ("banana", r"qua chuoi|nai chuoi|chuoi chin"),
    ("orange_fruit", r"qua cam|cam sanh|trai cam"),
    # Đợt 2: tàu hỏa trước tàu biển; cụm đặc hiệu tránh false positive
    # (vàng ươm/màu vàng, than thở, dầu ăn, năm tháng, bóng tối...).
    ("train", r"tau hoa|tau dien|dau may xe lua|toa tau"),
    ("ship", r"tau bien|tau thuy|thuyen buom|con thuyen|tau cho hang"),
    ("gold_bar", r"thoi vang|vang mieng|kim loai vang|vang nguyen chat|vang 24k"),
    ("oil_barrel", r"thung dau|dau mo|dau tho|gieng dau|mo dau"),
    ("coal", r"than da|than mo|vien than|cuc than|than to ong"),
    ("cat", r"con meo|meo nha|meo con|meo muop"),
    ("dog", r"con cho|cho nha|cho con|cho canh"),
    ("satellite", r"ve tinh|tram vu tru"),
    ("airplane", r"may bay|phi co|may bay phan luc"),
    ("car", r"o to|xe hoi|xe o to|xe con"),
    ("seed", r"hat giong|hat mam|mam cay|hat dau xanh"),
    ("mushroom", r"cay nam|nam rom|nam huong|mu nam|nam an"),
    ("mirror", r"guong phang|guong soi|tam guong|guong cau"),
    ("wheel", r"banh xe|vanh xe|lop xe"),
    ("ball", r"qua bong|bong da|bong ro|bong chuyen|bong ban"),
    ("flask", r"binh tam giac|binh erlenmeyer|binh non"),
    ("test_tube", r"ong nghiem|ong phan ung"),
    ("magnet", r"nam cham"),
    ("nail", r"dinh sat|cay dinh|dinh thep|dinh kim loai|mui dinh|dau dinh|dong dinh"),
    ("pendulum", r"con lac|qua lac"),
    ("spring", r"lo xo"),
    ("lens", r"thau kinh|kinh lup|kinh hien vi|kinh thien van"),
    ("battery", r"cuc pin|pin dien|ac quy|nguon dien mot chieu"),
    ("crystal", r"tinh the|kim cuong|pha le"),
    ("dna", r"\badn\b|\bdna\b|chuoi xoan kep|gen di truyen"),
    ("virus", r"vi rut|\bvirus\b"),
    ("cell", r"te bao(?! vi khuan)|mang te bao|nhan te bao"),
    ("butterfly", r"con buom|buom buom|canh buom"),
    ("bee", r"con ong|ong mat|to ong"),
    ("bird", r"con chim|chim canh|chim se|chim dai bang|dai bang"),
    ("dice", r"xuc xac|gieo xuc|mat xuc"),
    ("coin", r"dong xu|tung xu|mat ngua mat sap"),
    ("triangle", r"hinh tam giac|tam giac vuong|tam giac deu|tam giac can|\btam giac\b"),
    ("circle_shape", r"hinh tron|duong tron|tam duong tron"),
    ("square_shape", r"hinh vuong|canh hinh vuong"),
    ("mountain", r"ngon nui|dinh nui|day nui|nui cao|\bnui\b(?!\s+lua)"),
    ("river", r"dong song|bo song|mat song|song dai|\bsong\b"),
    ("sea", r"mat bien|bo bien|nuoc bien|song bien|\bbien\b"),
    ("robot", r"ro bot|\brobot\b|canh tay robot"),
    ("lock", r"o khoa|khoa cua|khoa mat ma"),
    ("key", r"chia khoa"),
]
_EXTRA_RES = [(name, re.compile(pat)) for name, pat in EXTRA_PICTOGRAM_PATTERNS]
_EXTRA_NOISE = re.compile(
    r"may moc|can bang|ho so|ho khau|moi nguoi|nguoi xem|"
    r"dong y|dong thoi|khoa hoc|khoa luan|tao ra|tao thanh|"
    r"sinh vien|hoc sinh|bien doi|bien thanh|song song|song sot|"
    r"tam ly|tam trang|tron ven|vuong goc|vuong mac|guong mat|"
    r"vang uom|mau vang|than tho|than phien|dau an|bong toi|bong den|"
    r"trong rong|trong trai|cup dien|ta on|mau cam|\bcamera\b|"
    r"dinh ninh|dinh tai|dinh chi|dinh huong|dinh luat|dinh nghia|"
    r"long may|long mi|long nao|bi kich|bi thuong|bua chu|bua ngai|"
    r"lich su|ca nhan|ca hai|tat ca|ca mau|ca biet"
)
# "táo" fold thành "tao" trùng "tạo": chỉ khớp khi còn dấu hoặc cụm rõ.
_APPLE_RAW = re.compile(r"quả táo|trái táo|cây táo|táo đỏ|táo xanh")
_APPLE_FOLDED = re.compile(r"qua tao|trai tao|cay tao|tao do|tao xanh")


def icon_for_element_extra(label: Any) -> Optional[str]:
    """Map cụm element tiếng Việt -> tên pictogram mở rộng/None."""
    raw = " ".join(str(label or "").split()).strip().lower()
    if not raw:
        return None
    if _APPLE_RAW.search(raw):
        return "apple"
    folded = _EXTRA_NOISE.sub(" ", _fold_vi(raw))
    if not folded:
        return None
    if _APPLE_FOLDED.search(folded):
        return "apple"
    for name, pattern in _EXTRA_RES:
        if pattern.search(folded):
            return name
    return None


def _icon_frame(box: Box) -> Tuple[int, int, float]:
    x0, y0, x1, y1 = box
    return (x0 + x1) // 2, (y0 + y1) // 2, max(10.0, min(x1 - x0, y1 - y0) / 2.0)


def _w(s: float, f: float = 0.07) -> int:
    return max(2, int(s * f))


# ---------------------------------------------------------------- vật lý

def _icon_magnet(draw, box, t, label=""):
    """Nam châm chữ U sạch: cực đỏ/xanh, khe giữa trống nền thật.

    Thân U vẽ bằng hai chân chữ nhật + cung dày hai nửa màu, không
    khoét khe bằng hình chữ nhật màu nền (lộ khối đen trên nền sáng).
    """
    cx, cy, s = _icon_frame(box)
    sway = 0.05 * s * math.sin(t * 2.0)
    cx += sway
    half = 0.55 * s            # nửa bề ngang ngoài
    lw = 0.34 * s              # bề dày chân nam châm
    top = cy - 0.72 * s
    arc_cy = cy + 0.22 * s     # tâm cung đáy
    x0, x1 = cx - half, cx + half
    # Đường sức từ cong phía trên, nối hai cực (vẽ trước thân).
    for i in range(3):
        r = (0.52 + 0.20 * i) * s
        lift = 0.06 * s * math.sin(t * 3.0 + i * 1.3)
        draw.arc([cx - r, top - r * 0.62 + lift, cx + r, top + r * 0.55 + lift],
                 195, 345, fill=GOLD, width=_w(s, 0.045))
    # Cung đáy: nửa trái đỏ, nửa phải xanh, dày đúng bề chân.
    arc_box = [x0, arc_cy - half, x1, arc_cy + half]
    draw.arc(arc_box, 90, 180, fill=RED, width=int(lw))
    draw.arc(arc_box, 0, 90, fill=CYAN, width=int(lw))
    # Hai chân cực.
    draw.rectangle([x0, top, x0 + lw, arc_cy], fill=RED)
    draw.rectangle([x1 - lw, top, x1, arc_cy], fill=CYAN)
    # Đầu cực sáng.
    draw.rectangle([x0, top, x0 + lw, top + 0.28 * s], fill=(254, 202, 202))
    draw.rectangle([x1 - lw, top, x1, top + 0.28 * s], fill=(186, 230, 253))
    # Viền mảnh quanh thân: mép ngoài/trong cung + cạnh chân.
    inner = half - lw
    draw.arc(arc_box, 0, 180, fill=WHITE, width=3)
    draw.arc([cx - inner, arc_cy - inner, cx + inner, arc_cy + inner],
             0, 180, fill=WHITE, width=3)
    for xx in (x0, x0 + lw, x1 - lw, x1):
        draw.line([(xx, top), (xx, arc_cy)], fill=WHITE, width=3)
    draw.line([(x0, top), (x0 + lw, top)], fill=WHITE, width=3)
    draw.line([(x1 - lw, top), (x1, top)], fill=WHITE, width=3)


def _icon_nail(draw, box, t, label=""):
    """Cây đinh thép chéo: rung và bị hút về phía trên-trái (về nam châm)."""
    cx, cy, s = _icon_frame(box)
    # Chu kỳ hút: trượt về góc trên-trái rồi giật lại, kèm rung nhỏ.
    pull = 0.5 + 0.5 * math.sin(t * 2.6)
    dx = -0.16 * s * pull + 0.02 * s * math.sin(t * 17.0)
    dy = -0.13 * s * pull + 0.015 * s * math.cos(t * 19.0)
    cx += dx
    cy += dy
    ang = -0.72 + 0.10 * math.sin(t * 2.6)  # trục đinh chéo, đầu đinh trên-trái
    ux, uy = math.cos(ang), math.sin(ang)   # hướng từ mũ đinh tới mũi
    vx, vy = -uy, ux                        # hướng vuông góc
    head = (cx - 0.62 * s * ux, cy - 0.62 * s * uy)
    tip = (cx + 0.78 * s * ux, cy + 0.78 * s * uy)
    shaft_w = 0.11 * s
    # Vệt chuyển động phía sau mũi đinh (ngược hướng hút).
    for i in range(3):
        off = (0.25 + 0.22 * i) * s
        mx = cx + off * 0.55 + 0.18 * s
        my = cy + off * 0.42 + 0.16 * s
        draw.line([(mx, my), (mx + 0.22 * s, my + 0.17 * s)],
                  fill=(148, 163, 184), width=_w(s, 0.05))
    # Thân đinh thuôn dần tới mũi nhọn.
    body = [
        (head[0] + shaft_w * vx, head[1] + shaft_w * vy),
        (tip[0], tip[1]),
        (head[0] - shaft_w * vx, head[1] - shaft_w * vy),
    ]
    draw.polygon(body, fill=(203, 213, 225), outline=WHITE, width=3)
    # Gờ sáng dọc thân.
    draw.line([(head[0] + shaft_w * 0.4 * vx, head[1] + shaft_w * 0.4 * vy),
               (cx + 0.45 * s * ux + shaft_w * 0.15 * vx,
                cy + 0.45 * s * uy + shaft_w * 0.15 * vy)],
              fill=(248, 250, 252), width=_w(s, 0.05))
    # Mũ đinh: đĩa dẹt vuông góc trục.
    hw = 0.34 * s
    ht = 0.10 * s
    cap = [
        (head[0] + hw * vx - ht * ux, head[1] + hw * vy - ht * uy),
        (head[0] - hw * vx - ht * ux, head[1] - hw * vy - ht * uy),
        (head[0] - hw * vx + ht * ux, head[1] - hw * vy + ht * uy),
        (head[0] + hw * vx + ht * ux, head[1] + hw * vy + ht * uy),
    ]
    draw.polygon(cap, fill=(100, 116, 139), outline=WHITE, width=3)
    draw.line([cap[0], cap[3]], fill=(226, 232, 240), width=_w(s, 0.05))
    # Tia hút nhỏ ở phía mũ đinh hướng về nam châm.
    for i, fo in enumerate((-0.4, 0.0, 0.4)):
        px = head[0] - 0.30 * s + fo * 0.3 * s
        py = head[1] - 0.30 * s + abs(fo) * 0.2 * s
        r = (0.06 + 0.04 * math.sin(t * 5.0 + i * 2.0)) * s
        draw.line([(px - r, py), (px + r, py)], fill=CYAN, width=3)
        draw.line([(px, py - r), (px, py + r)], fill=CYAN, width=3)


def _icon_spring(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    stretch = 1.0 + 0.16 * math.sin(t * 3.0)
    top, bot = cy - 0.82 * s, cy + 0.82 * s
    draw.line([(cx - 0.62 * s, top), (cx + 0.62 * s, top)], fill=WHITE, width=_w(s))
    draw.line([(cx - 0.62 * s, bot), (cx + 0.62 * s, bot)], fill=WHITE, width=_w(s))
    turns, pts = 6, []
    y0, y1 = top + 0.10 * s, bot - 0.10 * s
    mid = (y0 + y1) / 2
    for i in range(turns * 2 + 1):
        f = i / (turns * 2)
        y = mid + (y0 + f * (y1 - y0) - mid) * stretch
        x = cx + (0.42 * s if i % 2 else -0.42 * s) if 0 < i < turns * 2 else cx
        pts.append((x, y))
    draw.line(pts, fill=CYAN, width=_w(s, 0.09), joint="curve")
    # Khối nặng treo dưới.
    draw.rounded_rectangle([cx - 0.34 * s, bot - 0.02 * s,
                            cx + 0.34 * s, bot + 0.02 * s + 0.001],
                           radius=2, fill=GOLD)


def _icon_pendulum(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    pivot = (cx, cy - 0.85 * s)
    ang = 0.55 * math.sin(t * 2.2)
    length = 1.45 * s
    bx = pivot[0] + length * math.sin(ang)
    by = pivot[1] + length * math.cos(ang)
    draw.line([(cx - 0.7 * s, pivot[1]), (cx + 0.7 * s, pivot[1])],
              fill=WHITE, width=_w(s))
    # Vệt quỹ đạo mờ.
    draw.arc([pivot[0] - length, pivot[1] - length,
              pivot[0] + length, pivot[1] + length], 35, 145,
             fill=SLATE, width=_w(s, 0.04))
    draw.line([pivot, (bx, by)], fill=CYAN, width=_w(s, 0.06))
    r = 0.30 * s
    draw.ellipse([bx - r, by - r, bx + r, by + r], fill=ORANGE,
                 outline=WHITE, width=3)
    draw.ellipse([bx - r * 0.45, by - r * 0.5, bx + r * 0.1, by + r * 0.05],
                 fill=(254, 215, 170))
    pr = 0.07 * s
    draw.ellipse([pivot[0] - pr, pivot[1] - pr, pivot[0] + pr, pivot[1] + pr],
                 fill=GOLD)


def _icon_lens(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # Thấu kính hội tụ hai mặt lồi.
    pts_l = [(cx - 0.38 * s * math.sin(math.pi * i / 20),
              cy - 0.85 * s + 1.7 * s * i / 20) for i in range(21)]
    pts_r = [(cx + 0.38 * s * math.sin(math.pi * i / 20),
              cy + 0.85 * s - 1.7 * s * i / 20) for i in range(21)]
    draw.polygon(pts_l + pts_r, fill=(125, 211, 252), outline=WHITE, width=3)
    # Tia sáng hội tụ qua tiêu điểm.
    focus = (cx + 0.95 * s, cy)
    for fy in (-0.62, 0.0, 0.62):
        y = cy + fy * s
        draw.line([(cx - 1.0 * s, y), (cx - 0.15 * s, y)], fill=GOLD, width=_w(s, 0.05))
        draw.line([(cx + 0.15 * s, y), focus], fill=GOLD, width=_w(s, 0.05))
    r = 0.08 * s
    draw.ellipse([focus[0] - r, focus[1] - r, focus[0] + r, focus[1] + r], fill=RED)


def _icon_battery(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    x0, x1 = cx - 0.85 * s, cx + 0.70 * s
    y0, y1 = cy - 0.42 * s, cy + 0.42 * s
    draw.rounded_rectangle([x0, y0, x1, y1], radius=int(0.12 * s),
                           outline=WHITE, width=_w(s, 0.08))
    draw.rectangle([x1, cy - 0.18 * s, x1 + 0.16 * s, cy + 0.18 * s], fill=WHITE)
    level = 0.72 + 0.10 * math.sin(t * 2.0)
    draw.rounded_rectangle([x0 + 0.08 * s, y0 + 0.08 * s,
                            x0 + 0.08 * s + (x1 - x0 - 0.16 * s) * level,
                            y1 - 0.08 * s], radius=int(0.08 * s), fill=GREEN)
    # Tia sét nhỏ giữa pin.
    bx, by, bs = cx - 0.05 * s, cy, 0.30 * s
    draw.polygon([(bx + 0.35 * bs, by - bs), (bx - 0.55 * bs, by + 0.15 * bs),
                  (bx - 0.05 * bs, by + 0.15 * bs), (bx - 0.35 * bs, by + bs),
                  (bx + 0.55 * bs, by - 0.15 * bs), (bx + 0.05 * bs, by - 0.15 * bs)],
                 fill=(8, 12, 28))


# ------------------------------------------------------------------- hóa

def _bubbles(draw, cx, cy, s, t, n=6, spread=0.3, col=(186, 230, 253)):
    for i in range(n):
        fx = ((i * 37) % 10) / 10 - 0.5
        rise = ((t * 0.42 + i / n) % 1.0)
        px = cx + fx * 2 * spread * s + 0.05 * s * math.sin(t * 3.1 + i * 1.7)
        py = cy + 0.55 * s - rise * 1.05 * s
        r = (0.06 + 0.04 * ((i * 13) % 3)) * s * (0.7 + 0.5 * rise)
        draw.ellipse([px - r, py - r, px + r, py + r], fill=col)
        draw.ellipse([px - r * 0.35, py - r * 0.45, px + r * 0.1, py],
                     fill=(240, 249, 255))



def _icon_test_tube(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    tilt = 0.17 * math.sin(t * 1.9)
    x0, x1 = cx - 0.30 * s, cx + 0.30 * s
    top, bot = cy - 0.88 * s, cy + 0.62 * s
    draw.rounded_rectangle([x0 - 0.08 * s, top - 0.06 * s, x1 + 0.08 * s, top + 0.10 * s],
                           radius=int(0.07 * s), outline=WHITE, width=_w(s, 0.06))
    draw.line([(x0, top), (x0 + tilt * s, bot)], fill=WHITE, width=_w(s, 0.07))
    draw.line([(x1, top), (x1 + tilt * s, bot)], fill=WHITE, width=_w(s, 0.07))
    draw.arc([x0 + tilt * s, bot - 0.30 * s, x1 + tilt * s, bot + 0.30 * s],
             0, 180, fill=WHITE, width=_w(s, 0.07))
    # Mực dung dịch dao động rõ + mặt sóng.
    ly = cy + (0.02 + 0.16 * math.sin(t * 2.3)) * s
    wave = [(x0 + 0.05 * s + i * 0.075 * s,
             ly + 0.045 * s * math.sin(t * 5.0 + i * 1.4)) for i in range(8)]
    draw.polygon(wave + [(x1 + tilt * s - 0.05 * s, bot),
                         (x0 + tilt * s + 0.05 * s, bot)], fill=(34, 211, 238))
    draw.pieslice([x0 + tilt * s + 0.04 * s, bot - 0.26 * s,
                   x1 + tilt * s - 0.04 * s, bot + 0.26 * s], 0, 180,
                  fill=(34, 211, 238))
    draw.line(wave, fill=(207, 250, 254), width=_w(s, 0.05))
    _bubbles(draw, cx + tilt * s * 0.6, cy + 0.02 * s, s, t, n=10, spread=0.17)
    # Hơi bốc lên miệng ống.
    for i in range(3):
        ph = (t * 0.55 + i / 3.0) % 1.0
        hx = cx + 0.10 * s * math.sin(t * 2.6 + i * 2.1)
        hy = top - 0.10 * s - ph * 0.34 * s
        r = (0.05 + 0.07 * ph) * s
        draw.ellipse([hx - r, hy - r, hx + r, hy + r], outline=(186, 230, 253), width=3)



def _icon_flask(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    sway = 0.04 * s * math.sin(t * 2.1)
    cx += sway
    neck_x0, neck_x1 = cx - 0.20 * s, cx + 0.20 * s
    top, shoulder, bot = cy - 0.88 * s, cy - 0.18 * s, cy + 0.82 * s
    base_x0, base_x1 = cx - 0.78 * s, cx + 0.78 * s
    draw.rectangle([neck_x0 - 0.07 * s, top - 0.05 * s, neck_x1 + 0.07 * s, top + 0.09 * s],
                   outline=WHITE, width=_w(s, 0.06))
    outline_pts = [(neck_x0, top), (neck_x0, shoulder), (base_x0, bot),
                   (base_x1, bot), (neck_x1, shoulder), (neck_x1, top)]
    draw.polygon(outline_pts, outline=WHITE, width=_w(s, 0.07))
    # Mực dung dịch lên xuống + mặt sóng nghiêng theo nhịp đun.
    ly = cy + (0.26 + 0.15 * math.sin(t * 2.6)) * s
    lx = 0.78 * s - (bot - ly) / (bot - shoulder) * 0.58 * s
    tilt_y = 0.07 * s * math.sin(t * 3.4)
    wave = [(cx - lx + i * (2 * lx) / 7.0,
             ly + tilt_y * (i / 3.5 - 1.0) + 0.04 * s * math.sin(t * 5.6 + i * 1.3))
            for i in range(8)]
    draw.polygon(wave + [(base_x1 - 0.04 * s, bot - 0.03 * s),
                         (base_x0 + 0.04 * s, bot - 0.03 * s)], fill=PINK)
    draw.line(wave, fill=(253, 224, 235), width=_w(s, 0.05))
    _bubbles(draw, cx, cy + 0.16 * s, s, t, n=13, spread=0.36,
             col=(251, 207, 232))
    # Hơi thoát cổ bình + ngọn lửa đun dưới đáy nhấp theo t.
    for i in range(3):
        ph = (t * 0.6 + i / 3.0) % 1.0
        hx = cx + 0.12 * s * math.sin(t * 3.0 + i * 2.1)
        hy = top - 0.08 * s - ph * 0.30 * s
        r = (0.05 + 0.08 * ph) * s
        draw.ellipse([hx - r, hy - r, hx + r, hy + r], outline=(251, 207, 232), width=3)
    fh = (0.20 + 0.09 * math.sin(t * 6.0)) * s
    draw.polygon([(cx - 0.30 * s, bot + 0.10 * s), (cx, bot + 0.10 * s - fh),
                  (cx + 0.30 * s, bot + 0.10 * s)], fill=ORANGE)
    draw.polygon([(cx - 0.15 * s, bot + 0.10 * s), (cx, bot + 0.10 * s - fh * 0.62),
                  (cx + 0.15 * s, bot + 0.10 * s)], fill=GOLD)



def _icon_crystal(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.05 * s * math.sin(t * 2.0)
    cy += bob
    top_y, mid_y, bot_y = cy - 0.72 * s, cy - 0.18 * s, cy + 0.88 * s
    pts = [(cx - 0.55 * s, top_y), (cx + 0.55 * s, top_y),
           (cx + 0.82 * s, mid_y), (cx, bot_y), (cx - 0.82 * s, mid_y)]
    # Mặt cắt đổi sắc độ theo pha quét sáng.
    glow = 0.5 + 0.5 * math.sin(t * 2.8)
    base = (int(70 + 60 * glow), int(200 + 40 * glow), 249)
    draw.polygon(pts, fill=base, outline=WHITE, width=3)
    draw.polygon([(cx - 0.55 * s, top_y), (cx, top_y), (cx, bot_y),
                  (cx - 0.82 * s, mid_y)], fill=(165, 243, 252))
    draw.line([(cx - 0.82 * s, mid_y), (cx + 0.82 * s, mid_y)], fill=WHITE, width=2)
    for fx in (-0.55, -0.18, 0.18, 0.55):
        draw.line([(cx + fx * s, top_y), (cx + fx * 1.35 * s, mid_y)],
                  fill=(224, 242, 254), width=2)
        draw.line([(cx + fx * 1.35 * s, mid_y), (cx, bot_y)],
                  fill=(224, 242, 254), width=2)
    # Dải sáng quét chéo qua tinh thể, chu kỳ ~2,2s.
    ph = (t * 0.45) % 1.0
    bx = cx - 1.05 * s + ph * 2.1 * s
    band = [(bx, top_y - 0.1 * s), (bx + 0.34 * s, top_y - 0.1 * s),
            (bx + 0.34 * s - 0.55 * s, bot_y), (bx - 0.55 * s, bot_y)]
    # Kẹp dải sáng trong thân tinh thể bằng mặt nạ đa giác đơn giản:
    # chỉ vẽ phần giao xấp xỉ qua các đoạn ngang theo từng hàng.
    for row in range(14):
        fy = row / 13.0
        yy = top_y + fy * (bot_y - top_y)
        half = 0.82 * s if yy <= mid_y else 0.82 * s * (bot_y - yy) / max(1.0, bot_y - mid_y)
        x_lo = max(cx - half, bx - 0.55 * s * fy)
        x_hi = min(cx + half, bx + 0.34 * s - 0.55 * s * fy)
        if x_hi > x_lo:
            draw.line([(x_lo, yy), (x_hi, yy)], fill=(240, 249, 255),
                      width=max(2, int((bot_y - top_y) / 14)))
    # Tia lấp lánh deterministic, to hơn và xoay nhẹ.
    for i, (fx, fy) in enumerate(((-0.78, -0.88), (0.84, -0.62), (0.62, 0.30), (-0.66, 0.42))):
        r = (0.13 + 0.08 * math.sin(t * 4.2 + i * 2.1)) * s
        px, py = cx + fx * s, cy + fy * s
        ang = 0.5 * math.sin(t * 2.4 + i)
        for da in (0.0, math.pi / 2):
            draw.line([(px - r * math.cos(ang + da), py - r * math.sin(ang + da)),
                       (px + r * math.cos(ang + da), py + r * math.sin(ang + da))],
                      fill=GOLD, width=4)


# ------------------------------------------------------------------ sinh

def _icon_cell(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    wob = 0.03 * s * math.sin(t * 2.0)
    r = 0.82 * s
    draw.ellipse([cx - r, cy - r * 0.88 + wob, cx + r, cy + r * 0.88 - wob],
                 fill=(134, 239, 172), outline=GREEN, width=_w(s, 0.08))
    nr = 0.36 * s
    draw.ellipse([cx - nr, cy - nr, cx + nr, cy + nr], fill=VIOLET,
                 outline=WHITE, width=3)
    draw.ellipse([cx - nr * 0.4, cy - nr * 0.4, cx + nr * 0.35, cy + nr * 0.35],
                 fill=(76, 29, 149))
    for i in range(7):
        ang = i * math.tau / 7 + t * 0.3
        px, py = cx + 0.62 * s * math.cos(ang), cy + 0.55 * s * math.sin(ang)
        draw.ellipse([px - 0.07 * s, py - 0.05 * s, px + 0.07 * s, py + 0.05 * s],
                     fill=ORANGE)


def _icon_dna(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    top, bot = cy - 0.88 * s, cy + 0.88 * s
    steps = 26
    left, right = [], []
    for i in range(steps + 1):
        f = i / steps
        y = top + f * (bot - top)
        ph = f * math.tau * 1.6 + t * 1.2
        left.append((cx + 0.48 * s * math.sin(ph), y))
        right.append((cx - 0.48 * s * math.sin(ph), y))
    for i in range(0, steps + 1, 3):
        draw.line([left[i], right[i]],
                  fill=(GREEN, GOLD, PINK, CYAN)[(i // 3) % 4], width=_w(s, 0.055))
    draw.line(left, fill=CYAN, width=_w(s, 0.09))
    draw.line(right, fill=PINK, width=_w(s, 0.09))
    for pts, col in ((left, CYAN), (right, PINK)):
        for px, py in pts[::3]:
            r = 0.07 * s
            draw.ellipse([px - r, py - r, px + r, py + r], fill=col, outline=WHITE, width=2)


def _icon_virus(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    pulse = 1.0 + 0.04 * math.sin(t * 3.0)
    r = 0.52 * s * pulse
    for i in range(12):
        ang = i * math.tau / 12 + t * 0.25
        x0, y0 = cx + r * 0.9 * math.cos(ang), cy + r * 0.9 * math.sin(ang)
        x1, y1 = cx + r * 1.45 * math.cos(ang), cy + r * 1.45 * math.sin(ang)
        draw.line([(x0, y0), (x1, y1)], fill=RED, width=_w(s, 0.06))
        kr = 0.11 * s
        draw.ellipse([x1 - kr, y1 - kr, x1 + kr, y1 + kr], fill=ORANGE,
                     outline=WHITE, width=2)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(190, 24, 93),
                 outline=WHITE, width=3)
    for fx, fy in ((-0.2, -0.15), (0.22, 0.05), (-0.05, 0.28), (0.12, -0.32)):
        px, py = cx + fx * s, cy + fy * s
        draw.ellipse([px - 0.09 * s, py - 0.09 * s, px + 0.09 * s, py + 0.09 * s],
                     fill=(251, 207, 232))


def _icon_bird(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    flap = 0.18 * s * math.sin(t * 6.0)
    # Thân + đầu + mỏ + đuôi + cánh.
    draw.polygon([(cx - 0.55 * s, cy + 0.05 * s), (cx - 0.95 * s, cy - 0.28 * s),
                  (cx - 0.88 * s, cy + 0.30 * s)], fill=(37, 99, 235))
    draw.ellipse([cx - 0.62 * s, cy - 0.30 * s, cx + 0.42 * s, cy + 0.48 * s],
                 fill=CYAN, outline=WHITE, width=3)
    draw.ellipse([cx + 0.18 * s, cy - 0.62 * s, cx + 0.72 * s, cy - 0.08 * s],
                 fill=(125, 211, 252), outline=WHITE, width=3)
    draw.polygon([(cx + 0.68 * s, cy - 0.42 * s), (cx + 1.0 * s, cy - 0.30 * s),
                  (cx + 0.66 * s, cy - 0.16 * s)], fill=ORANGE, outline=WHITE, width=2)
    draw.ellipse([cx - 0.38 * s, cy - 0.12 * s - flap, cx + 0.28 * s,
                  cy + 0.34 * s - flap], fill=(37, 99, 235), outline=WHITE, width=2)
    er = 0.055 * s
    draw.ellipse([cx + 0.48 * s - er, cy - 0.42 * s - er,
                  cx + 0.48 * s + er, cy - 0.42 * s + er], fill=(8, 12, 28))
    for fx in (-0.1, 0.18):
        draw.line([(cx + fx * s, cy + 0.46 * s), (cx + fx * s, cy + 0.78 * s)],
                  fill=ORANGE, width=_w(s, 0.05))


def _icon_bee(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    flap = 0.12 * s * abs(math.sin(t * 10.0))
    # Cánh mờ.
    for fx in (-0.28, 0.22):
        draw.ellipse([cx + fx * s - 0.34 * s, cy - 0.78 * s - flap,
                      cx + fx * s + 0.34 * s, cy - 0.22 * s - flap],
                     fill=(224, 242, 254), outline=CYAN, width=2)
    # Thân sọc vàng đen.
    draw.ellipse([cx - 0.72 * s, cy - 0.38 * s, cx + 0.72 * s, cy + 0.52 * s],
                 fill=GOLD, outline=WHITE, width=3)
    for fx in (-0.38, -0.05, 0.28):
        draw.line([(cx + fx * s, cy - 0.34 * s), (cx + fx * s, cy + 0.48 * s)],
                  fill=(30, 27, 20), width=_w(s, 0.16))
    # Đầu + mắt + ngòi.
    draw.ellipse([cx + 0.45 * s, cy - 0.30 * s, cx + 0.92 * s, cy + 0.28 * s],
                 fill=(30, 27, 20), outline=WHITE, width=2)
    draw.ellipse([cx + 0.66 * s, cy - 0.16 * s, cx + 0.82 * s, cy + 0.02 * s],
                 fill=WHITE)
    draw.polygon([(cx - 0.70 * s, cy - 0.02 * s), (cx - 1.0 * s, cy + 0.10 * s),
                  (cx - 0.70 * s, cy + 0.22 * s)], fill=(30, 27, 20))


def _icon_butterfly(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    flap = 0.55 + 0.45 * abs(math.sin(t * 5.0))
    for side in (-1, 1):
        wx = 0.85 * s * flap
        draw.ellipse([cx + (0.05 * s if side > 0 else -wx),
                      cy - 0.78 * s, cx + (wx if side > 0 else -0.05 * s),
                      cy - 0.02 * s], fill=VIOLET, outline=WHITE, width=3)
        draw.ellipse([cx + (0.05 * s if side > 0 else -wx * 0.8),
                      cy + 0.02 * s, cx + (wx * 0.8 if side > 0 else -0.05 * s),
                      cy + 0.66 * s], fill=PINK, outline=WHITE, width=3)
        for fy, fr in ((-0.42, 0.13), (0.30, 0.10)):
            px = cx + side * wx * 0.55
            py = cy + fy * s
            draw.ellipse([px - fr * s, py - fr * s, px + fr * s, py + fr * s],
                         fill=GOLD)
    draw.ellipse([cx - 0.11 * s, cy - 0.62 * s, cx + 0.11 * s, cy + 0.72 * s],
                 fill=(30, 27, 20), outline=WHITE, width=2)
    for side in (-1, 1):
        draw.arc([cx + (0 if side > 0 else -0.5 * s), cy - 1.0 * s,
                  cx + (0.5 * s if side > 0 else 0), cy - 0.45 * s],
                 270 if side > 0 else 180, 360 if side > 0 else 270,
                 fill=WHITE, width=3)


def _icon_apple(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    sway = 0.03 * s * math.sin(t * 2.0)
    for fx in (-0.34, 0.34):
        draw.ellipse([cx + fx * s - 0.48 * s + sway, cy - 0.38 * s,
                      cx + fx * s + 0.48 * s + sway, cy + 0.82 * s],
                     fill=(220, 38, 38), outline=WHITE, width=3)
    draw.ellipse([cx - 0.55 * s + sway, cy - 0.05 * s, cx - 0.15 * s + sway,
                  cy + 0.45 * s], fill=(248, 113, 113))
    draw.line([(cx + sway, cy - 0.38 * s), (cx + 0.10 * s + sway, cy - 0.78 * s)],
              fill=(120, 72, 20), width=_w(s, 0.09))
    draw.ellipse([cx + 0.08 * s + sway, cy - 0.92 * s, cx + 0.68 * s + sway,
                  cy - 0.52 * s], fill=GREEN, outline=WHITE, width=2)


# ------------------------------------------------------------------ toán


_DICE_PIPS = {
    1: [(0, 0)],
    2: [(-0.38, -0.38), (0.38, 0.38)],
    3: [(-0.38, -0.38), (0, 0), (0.38, 0.38)],
    4: [(-0.38, -0.38), (0.38, -0.38), (-0.38, 0.38), (0.38, 0.38)],
    5: [(-0.38, -0.38), (0.38, -0.38), (0, 0), (-0.38, 0.38), (0.38, 0.38)],
    6: [(-0.38, -0.42), (0.38, -0.42), (-0.38, 0), (0.38, 0),
        (-0.38, 0.42), (0.38, 0.42)],
}


def _icon_dice(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bounce = 0.10 * s * abs(math.sin(t * 3.2))
    shake = 0.06 * s * math.sin(t * 5.2)
    ang = 0.20 * math.sin(t * 2.7)
    cx += shake
    cy -= bounce
    half = 0.70 * s
    corners = []
    for fx, fy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        px, py = fx * half, fy * half
        corners.append((cx + px * math.cos(ang) - py * math.sin(ang),
                        cy + px * math.sin(ang) + py * math.cos(ang)))
    draw.polygon(corners, fill=WHITE, outline=SLATE, width=_w(s, 0.07))
    # Mặt chấm đổi theo t: mỗi ~1,1s một mặt, deterministic.
    face = 1 + int(t * 0.9) % 6
    for fx, fy in _DICE_PIPS[face]:
        px, py = fx * s, fy * s
        qx = cx + px * math.cos(ang) - py * math.sin(ang)
        qy = cy + px * math.sin(ang) + py * math.cos(ang)
        r = 0.14 * s
        draw.ellipse([qx - r, qy - r, qx + r, qy + r], fill=(190, 24, 93))
    # Bóng đổ dưới xúc xắc co theo độ nảy.
    sw = (0.62 - 0.25 * abs(math.sin(t * 3.2))) * s
    draw.ellipse([cx - sw, cy + half + bounce + 0.06 * s,
                  cx + sw, cy + half + bounce + 0.20 * s], fill=(30, 41, 59))



def _icon_coin(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # Lật rõ: squash gần 0 ở cạnh, nảy dọc theo nhịp lật.
    flip = math.cos(t * 3.8)
    squash = 0.10 + 0.90 * abs(flip)
    bob = 0.14 * s * abs(math.sin(t * 3.8))
    cy -= bob
    r = 0.80 * s
    edge = (180, 83, 9) if flip < 0 else (217, 119, 6)
    face_col = (253, 224, 71) if flip < 0 else GOLD
    draw.ellipse([cx - r * squash, cy - r, cx + r * squash, cy + r],
                 fill=face_col, outline=edge, width=_w(s, 0.08))
    r2 = 0.60 * s
    draw.ellipse([cx - r2 * squash, cy - r2, cx + r2 * squash, cy + r2],
                 outline=edge, width=3)
    if squash > 0.4:
        if flip >= 0:
            pts = []
            for i in range(10):
                ang = -math.pi / 2 + i * math.pi / 5
                rr = (0.42 if i % 2 == 0 else 0.18) * s
                pts.append((cx + rr * squash * math.cos(ang), cy + rr * math.sin(ang)))
            draw.polygon(pts, fill=edge)
        else:
            # Mặt sau: vòng tròn + chấm giữa phân biệt hai mặt.
            draw.ellipse([cx - 0.34 * s * squash, cy - 0.34 * s,
                          cx + 0.34 * s * squash, cy + 0.34 * s],
                         outline=edge, width=_w(s, 0.07))
            draw.ellipse([cx - 0.10 * s * squash, cy - 0.10 * s,
                          cx + 0.10 * s * squash, cy + 0.10 * s], fill=edge)
    # Tia sáng quanh đồng xu khi lật.
    for i in range(4):
        ang = t * 1.8 + i * math.pi / 2
        px, py = cx + 0.98 * s * math.cos(ang), cy + 0.98 * s * math.sin(ang)
        rr = 0.07 * s
        draw.line([(px - rr, py), (px + rr, py)], fill=GOLD, width=3)
        draw.line([(px, py - rr), (px, py + rr)], fill=GOLD, width=3)


def _icon_triangle(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    pts = [(cx, cy - 0.85 * s), (cx - 0.85 * s, cy + 0.75 * s),
           (cx + 0.85 * s, cy + 0.75 * s)]
    draw.polygon(pts, fill=(167, 139, 250), outline=WHITE, width=_w(s, 0.07))
    # Đường cao nét đứt + dấu góc vuông.
    for i in range(6):
        y = cy - 0.85 * s + i * 0.27 * s
        draw.line([(cx, y), (cx, y + 0.14 * s)], fill=WHITE, width=3)
    draw.rectangle([cx, cy + 0.48 * s, cx + 0.27 * s, cy + 0.75 * s],
                   outline=WHITE, width=3)


def _icon_circle_shape(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    r = 0.82 * s
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(56, 189, 248),
                 outline=WHITE, width=_w(s, 0.07))
    # Bán kính quay theo t + tâm.
    ang = t * 1.4
    draw.line([(cx, cy), (cx + r * math.cos(ang), cy + r * math.sin(ang))],
              fill=GOLD, width=_w(s, 0.07))
    draw.ellipse([cx - 0.08 * s, cy - 0.08 * s, cx + 0.08 * s, cy + 0.08 * s],
                 fill=WHITE)


def _icon_square_shape(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    half = 0.74 * s
    draw.rectangle([cx - half, cy - half, cx + half, cy + half],
                   fill=(52, 211, 153), outline=WHITE, width=_w(s, 0.07))
    # Hai đường chéo + dấu góc vuông bốn góc.
    draw.line([(cx - half, cy - half), (cx + half, cy + half)], fill=WHITE, width=3)
    draw.line([(cx + half, cy - half), (cx - half, cy + half)], fill=WHITE, width=3)
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        gx, gy = cx + sx * half, cy + sy * half
        draw.rectangle([min(gx, gx - sx * 0.24 * s), min(gy, gy - sy * 0.24 * s),
                        max(gx, gx - sx * 0.24 * s), max(gy, gy - sy * 0.24 * s)],
                       outline=GOLD, width=3)


# --------------------------------------------------------------- địa lý

def _icon_mountain(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    base = cy + 0.80 * s
    draw.polygon([(cx - 1.0 * s, base), (cx - 0.18 * s, cy - 0.85 * s),
                  (cx + 0.55 * s, base)], fill=(71, 85, 110),
                 outline=WHITE, width=3)
    draw.polygon([(cx - 0.05 * s, base), (cx + 0.52 * s, cy - 0.38 * s),
                  (cx + 1.0 * s, base)], fill=(100, 116, 139),
                 outline=WHITE, width=3)
    # Tuyết đỉnh chính.
    draw.polygon([(cx - 0.40 * s, cy - 0.42 * s), (cx - 0.18 * s, cy - 0.85 * s),
                  (cx + 0.04 * s, cy - 0.42 * s), (cx - 0.08 * s, cy - 0.52 * s),
                  (cx - 0.18 * s, cy - 0.38 * s), (cx - 0.28 * s, cy - 0.52 * s)],
                 fill=WHITE)
    draw.line([(cx - 1.0 * s, base), (cx + 1.0 * s, base)], fill=GREEN,
              width=_w(s, 0.08))


def _icon_river(draw, box, t, label=""):
    x0, y0, x1, y1 = box
    cx, cy, s = _icon_frame(box)
    # Bờ sông hai bên.
    draw.rectangle([x0 + 4, y0 + 4, x1 - 4, y1 - 4], fill=(34, 100, 60))
    pts_l, pts_r = [], []
    for i in range(21):
        f = i / 20
        y = y0 + 6 + f * (y1 - y0 - 12)
        bend = 0.38 * s * math.sin(f * math.tau * 1.2)
        wdt = (0.30 + 0.16 * f) * s
        pts_l.append((cx + bend - wdt, y))
        pts_r.append((cx + bend + wdt, y))
    draw.polygon(pts_l + pts_r[::-1], fill=(37, 99, 235))
    # Dòng chảy sáng chạy xuống theo t.
    for k in range(4):
        f = (k / 4 + t * 0.12) % 1.0
        y = y0 + 10 + f * (y1 - y0 - 20)
        bend = 0.38 * s * math.sin(f * math.tau * 1.2)
        draw.arc([cx + bend - 0.22 * s, y - 0.10 * s,
                  cx + bend + 0.22 * s, y + 0.14 * s], 20, 160,
                 fill=(186, 230, 253), width=3)


def _icon_sea(draw, box, t, label=""):
    x0, y0, x1, y1 = box
    cx, cy, s = _icon_frame(box)
    # Trời + mặt trời nhỏ.
    draw.rectangle([x0 + 4, y0 + 4, x1 - 4, cy - 0.15 * s], fill=(125, 200, 245))
    sr = 0.30 * s
    sx, sy = cx + 0.55 * s, cy - 0.62 * s
    draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=GOLD,
                 outline=WHITE, width=3)
    # Mặt biển sóng.
    pts = [(x0 + 4, y1 - 4)]
    for i in range(33):
        f = i / 32
        x = x0 + 4 + f * (x1 - x0 - 8)
        y = cy - 0.10 * s + 0.10 * s * math.sin(f * math.tau * 3 + t * 2.5)
        pts.append((x, y))
    pts.append((x1 - 4, y1 - 4))
    draw.polygon(pts, fill=(2, 105, 180))
    for row, fy in enumerate((0.25, 0.55)):
        for k in range(3):
            fx = -0.65 + k * 0.6 + 0.08 * math.sin(t * 2 + row)
            px, py = cx + fx * s, cy + fy * s
            draw.arc([px - 0.20 * s, py - 0.10 * s, px + 0.20 * s, py + 0.12 * s],
                     20, 160, fill=(186, 230, 253), width=3)


# ------------------------------------------------------------- công nghệ

def _icon_robot(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.03 * s * math.sin(t * 2.5)
    # Ăng-ten + đầu.
    draw.line([(cx, cy - 0.55 * s + bob), (cx, cy - 0.88 * s + bob)],
              fill=WHITE, width=_w(s, 0.06))
    draw.ellipse([cx - 0.10 * s, cy - 1.0 * s + bob, cx + 0.10 * s,
                  cy - 0.80 * s + bob], fill=RED, outline=WHITE, width=2)
    draw.rounded_rectangle([cx - 0.58 * s, cy - 0.58 * s + bob,
                            cx + 0.58 * s, cy + 0.12 * s + bob],
                           radius=int(0.16 * s), fill=(148, 163, 184),
                           outline=WHITE, width=3)
    for fx in (-0.28, 0.28):
        blink = 0.05 if (t % 3.0) > 2.85 else 0.11
        draw.ellipse([cx + fx * s - 0.11 * s, cy - 0.36 * s + bob,
                      cx + fx * s + 0.11 * s,
                      cy - 0.36 * s + 2 * blink * s + bob], fill=CYAN)
    draw.rounded_rectangle([cx - 0.24 * s, cy - 0.12 * s + bob,
                            cx + 0.24 * s, cy + 0.04 * s + bob],
                           radius=max(1, int(0.04 * s)), fill=(30, 41, 59))
    # Thân + tay + bánh xe.
    draw.rounded_rectangle([cx - 0.48 * s, cy + 0.20 * s + bob,
                            cx + 0.48 * s, cy + 0.68 * s + bob],
                           radius=int(0.12 * s), fill=(100, 116, 139),
                           outline=WHITE, width=3)
    draw.ellipse([cx - 0.16 * s, cy + 0.32 * s + bob, cx + 0.16 * s,
                  cy + 0.58 * s + bob], fill=GOLD)
    wave = 0.25 * s * math.sin(t * 3.0)
    draw.line([(cx - 0.48 * s, cy + 0.30 * s + bob),
               (cx - 0.85 * s, cy + 0.55 * s + bob)], fill=WHITE, width=_w(s, 0.09))
    draw.line([(cx + 0.48 * s, cy + 0.30 * s + bob),
               (cx + 0.85 * s, cy + 0.05 * s + bob - wave)],
              fill=WHITE, width=_w(s, 0.09))
    for fx in (-0.30, 0.30):
        draw.ellipse([cx + fx * s - 0.16 * s, cy + 0.68 * s + bob,
                      cx + fx * s + 0.16 * s, cy + 0.98 * s + bob],
                     fill=(30, 41, 59), outline=WHITE, width=2)


def _icon_key(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    sway = 0.06 * math.sin(t * 2.0)
    # Vòng chìa + thân chéo + răng.
    hx, hy = cx - 0.48 * s, cy - 0.42 * s
    r = 0.36 * s
    draw.ellipse([hx - r, hy - r, hx + r, hy + r], outline=GOLD,
                 width=_w(s, 0.16))
    ex, ey = cx + 0.78 * s, cy + 0.72 * s + sway * s
    draw.line([(hx + 0.24 * s, hy + 0.24 * s), (ex, ey)], fill=GOLD,
              width=_w(s, 0.15))
    for f, ln in ((0.72, 0.30), (0.92, 0.38)):
        px = hx + 0.24 * s + f * (ex - hx - 0.24 * s)
        py = hy + 0.24 * s + f * (ey - hy - 0.24 * s)
        draw.line([(px, py), (px - ln * s * 0.4, py + ln * s)], fill=GOLD,
                  width=_w(s, 0.12))


def _icon_lock(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # Càng khóa.
    draw.arc([cx - 0.42 * s, cy - 0.92 * s, cx + 0.42 * s, cy + 0.05 * s],
             180, 360, fill=(203, 213, 225), width=_w(s, 0.16))
    draw.line([(cx - 0.42 * s, cy - 0.45 * s), (cx - 0.42 * s, cy - 0.05 * s)],
              fill=(203, 213, 225), width=_w(s, 0.16))
    draw.line([(cx + 0.42 * s, cy - 0.45 * s), (cx + 0.42 * s, cy - 0.05 * s)],
              fill=(203, 213, 225), width=_w(s, 0.16))
    # Thân khóa + lỗ khóa.
    draw.rounded_rectangle([cx - 0.68 * s, cy - 0.08 * s, cx + 0.68 * s,
                            cy + 0.82 * s], radius=int(0.14 * s),
                           fill=ORANGE, outline=WHITE, width=3)
    glow = 0.5 + 0.5 * math.sin(t * 3.0)
    kr = 0.16 * s
    draw.ellipse([cx - kr, cy + 0.22 * s - kr, cx + kr, cy + 0.22 * s + kr],
                 fill=(30, 41, 59))
    draw.polygon([(cx - 0.09 * s, cy + 0.30 * s), (cx + 0.09 * s, cy + 0.30 * s),
                  (cx + 0.14 * s, cy + 0.60 * s), (cx - 0.14 * s, cy + 0.60 * s)],
                 fill=(30, 41, 59))
    if glow > 0.75:
        draw.ellipse([cx - kr * 1.7, cy + 0.22 * s - kr * 1.7,
                      cx + kr * 1.7, cy + 0.22 * s + kr * 1.7],
                     outline=GOLD, width=2)


# ------------------------------------------------- đợt 2: tài nguyên/xe/cây

def _icon_gold_bar(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    shine = 0.5 + 0.5 * math.sin(t * 3.0)
    # Hai thỏi vàng xếp chồng hình thang.
    for dy, dx, col in ((0.42, -0.08, (217, 160, 20)), (-0.05, 0.10, GOLD)):
        y0, y1 = cy + dy * s - 0.34 * s, cy + dy * s + 0.34 * s
        pts = [(cx + dx * s - 0.62 * s, y1), (cx + dx * s - 0.42 * s, y0),
               (cx + dx * s + 0.42 * s, y0), (cx + dx * s + 0.62 * s, y1)]
        draw.polygon(pts, fill=col, outline=WHITE, width=3)
        draw.line([(cx + dx * s - 0.42 * s, y0), (cx + dx * s + 0.42 * s, y0)],
                  fill=(254, 240, 138), width=_w(s, 0.07))
    # Tia lấp lánh.
    for fx, fy in ((-0.72, -0.62), (0.75, -0.45), (0.55, 0.55)):
        r = (0.08 + 0.06 * shine) * s
        px, py = cx + fx * s, cy + fy * s
        draw.line([(px - r, py), (px + r, py)], fill=WHITE, width=3)
        draw.line([(px, py - r), (px, py + r)], fill=WHITE, width=3)


def _icon_coal(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    glow = 0.5 + 0.5 * math.sin(t * 2.6)
    # Cục than đen góc cạnh xếp đống + vệt sáng than hồng.
    rocks = [(-0.45, 0.35, 0.48), (0.38, 0.40, 0.52), (-0.02, -0.18, 0.55),
             (0.62, -0.05, 0.34), (-0.66, -0.02, 0.32)]
    for i, (fx, fy, fr) in enumerate(rocks):
        px, py, r = cx + fx * s, cy + fy * s, fr * s
        pts = [(px + r * math.cos(a + i), py + r * 0.78 * math.sin(a + i))
               for a in (0.2, 1.2, 2.4, 3.4, 4.5, 5.6)]
        draw.polygon(pts, fill=(35, 38, 48), outline=(148, 163, 184), width=3)
        draw.line([pts[1], pts[3]], fill=(100, 116, 139), width=2)
    for fx, fy in ((-0.15, 0.18), (0.30, 0.42), (-0.45, 0.45)):
        r = (0.05 + 0.04 * glow) * s
        px, py = cx + fx * s, cy + fy * s
        draw.ellipse([px - r, py - r, px + r, py + r], fill=ORANGE)


def _icon_oil_barrel(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    drip = (t * 0.35) % 1.0
    x0, x1 = cx - 0.52 * s, cx + 0.52 * s
    y0, y1 = cy - 0.85 * s, cy + 0.85 * s
    draw.rounded_rectangle([x0, y0, x1, y1], radius=int(0.12 * s),
                           fill=(30, 64, 110), outline=WHITE, width=3)
    for fy in (-0.55, 0.0, 0.55):
        draw.line([(x0, cy + fy * s), (x1, cy + fy * s)], fill=CYAN, width=_w(s, 0.07))
    draw.ellipse([x0, y0 - 0.10 * s, x1, y0 + 0.14 * s], fill=(56, 110, 170),
                 outline=WHITE, width=3)
    # Giọt dầu đen giữa thùng.
    dy = cy - 0.28 * s + drip * 0.10 * s
    draw.polygon([(cx, dy - 0.30 * s), (cx - 0.20 * s, dy + 0.18 * s),
                  (cx + 0.20 * s, dy + 0.18 * s)], fill=(10, 12, 20))
    draw.ellipse([cx - 0.20 * s, dy - 0.02 * s, cx + 0.20 * s, dy + 0.34 * s],
                 fill=(10, 12, 20), outline=GOLD, width=2)


def _pet_face(draw, cx, cy, s, t, fur, ear="pointy", snout=False):
    bob = 0.03 * s * math.sin(t * 2.4)
    cy += bob
    if ear == "pointy":
        for side in (-1, 1):
            draw.polygon([(cx + side * 0.62 * s, cy - 0.38 * s),
                          (cx + side * 0.78 * s, cy - 0.95 * s),
                          (cx + side * 0.18 * s, cy - 0.68 * s)],
                         fill=fur, outline=WHITE, width=3)
            draw.polygon([(cx + side * 0.55 * s, cy - 0.48 * s),
                          (cx + side * 0.65 * s, cy - 0.80 * s),
                          (cx + side * 0.30 * s, cy - 0.62 * s)], fill=PINK)
    else:  # tai cụp chó
        for side in (-1, 1):
            draw.ellipse([cx + side * 0.72 * s - 0.26 * s, cy - 0.72 * s,
                          cx + side * 0.72 * s + 0.26 * s, cy + 0.18 * s],
                         fill=(120, 72, 20), outline=WHITE, width=3)
    draw.ellipse([cx - 0.78 * s, cy - 0.72 * s, cx + 0.78 * s, cy + 0.80 * s],
                 fill=fur, outline=WHITE, width=3)
    for fx in (-0.34, 0.34):
        draw.ellipse([cx + fx * s - 0.11 * s, cy - 0.28 * s,
                      cx + fx * s + 0.11 * s, cy - 0.02 * s], fill=(20, 24, 36))
        draw.ellipse([cx + fx * s - 0.04 * s, cy - 0.24 * s,
                      cx + fx * s + 0.03 * s, cy - 0.15 * s], fill=WHITE)
    if snout:
        draw.ellipse([cx - 0.36 * s, cy + 0.08 * s, cx + 0.36 * s, cy + 0.62 * s],
                     fill=(254, 243, 199), outline=WHITE, width=2)
        draw.ellipse([cx - 0.16 * s, cy + 0.10 * s, cx + 0.16 * s, cy + 0.34 * s],
                     fill=(20, 24, 36))
        draw.arc([cx - 0.24 * s, cy + 0.22 * s, cx + 0.24 * s, cy + 0.62 * s],
                 15, 165, fill=(120, 72, 20), width=3)
        draw.ellipse([cx - 0.13 * s, cy + 0.48 * s, cx + 0.13 * s, cy + 0.82 * s],
                     fill=PINK, outline=WHITE, width=2)
    else:
        draw.polygon([(cx - 0.11 * s, cy + 0.12 * s), (cx + 0.11 * s, cy + 0.12 * s),
                      (cx, cy + 0.28 * s)], fill=PINK, outline=WHITE, width=2)
        draw.arc([cx - 0.28 * s, cy + 0.18 * s, cx, cy + 0.48 * s], 0, 150,
                 fill=(90, 50, 30), width=3)
        draw.arc([cx, cy + 0.18 * s, cx + 0.28 * s, cy + 0.48 * s], 30, 180,
                 fill=(90, 50, 30), width=3)
        for side in (-1, 1):
            for k, fy in enumerate((0.10, 0.26, 0.42)):
                draw.line([(cx + side * 0.30 * s, cy + fy * s),
                           (cx + side * 0.95 * s, cy + (fy - 0.10 + k * 0.10) * s)],
                          fill=WHITE, width=2)


def _icon_cat(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    _pet_face(draw, cx, cy, s, t, (251, 146, 60), ear="pointy")
    # Vằn trán.
    for fx in (-0.22, 0.0, 0.22):
        draw.line([(cx + fx * s, cy - 0.68 * s), (cx + fx * s, cy - 0.46 * s)],
                  fill=(194, 95, 20), width=_w(s, 0.06))


def _icon_dog(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    _pet_face(draw, cx, cy, s, t, (217, 164, 94), ear="floppy", snout=True)


def _icon_satellite(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    drift = 0.05 * s * math.sin(t * 1.8)
    cy += drift
    # Hai tấm pin mặt trời.
    for side in (-1, 1):
        x0 = cx + (0.28 * s if side > 0 else -1.0 * s)
        x1 = cx + (1.0 * s if side > 0 else -0.28 * s)
        draw.rectangle([x0, cy - 0.34 * s, x1, cy + 0.30 * s],
                       fill=(37, 99, 235), outline=WHITE, width=3)
        for k in range(1, 3):
            gx = x0 + k * (x1 - x0) / 3
            draw.line([(gx, cy - 0.34 * s), (gx, cy + 0.30 * s)], fill=CYAN, width=2)
        draw.line([(x0, cy - 0.02 * s), (x1, cy - 0.02 * s)], fill=CYAN, width=2)
    draw.line([(cx - 0.30 * s, cy), (cx + 0.30 * s, cy)], fill=WHITE, width=_w(s, 0.08))
    # Thân + đĩa anten + sóng phát.
    draw.rounded_rectangle([cx - 0.28 * s, cy - 0.46 * s, cx + 0.28 * s, cy + 0.46 * s],
                           radius=int(0.10 * s), fill=GOLD, outline=WHITE, width=3)
    draw.pieslice([cx - 0.34 * s, cy + 0.30 * s, cx + 0.34 * s, cy + 0.86 * s],
                  0, 180, fill=(203, 213, 225), outline=WHITE, width=3)
    for k in range(3):
        r = (0.45 + 0.28 * k + 0.10 * ((t * 0.8) % 1.0)) * s
        draw.arc([cx - r, cy + 0.55 * s - r * 0.55, cx + r, cy + 0.55 * s + r * 0.55],
                 35, 145, fill=CYAN, width=3)


def _icon_airplane(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.05 * s * math.sin(t * 2.2)
    cy += bob
    # Vệt mây.
    for fx, fy in ((-0.85, 0.55), (-0.45, 0.72)):
        draw.line([(cx + fx * s, cy + fy * s), (cx + (fx + 0.45) * s, cy + fy * s)],
                  fill=(186, 230, 253), width=_w(s, 0.06))
    # Cánh + đuôi + thân.
    draw.polygon([(cx - 0.05 * s, cy + 0.05 * s), (cx - 0.55 * s, cy + 0.78 * s),
                  (cx - 0.12 * s, cy + 0.78 * s), (cx + 0.28 * s, cy + 0.12 * s)],
                 fill=(37, 99, 235), outline=WHITE, width=3)
    draw.polygon([(cx - 0.78 * s, cy - 0.10 * s), (cx - 1.0 * s, cy - 0.62 * s),
                  (cx - 0.62 * s, cy - 0.60 * s), (cx - 0.48 * s, cy - 0.12 * s)],
                 fill=RED, outline=WHITE, width=3)
    draw.polygon([(cx - 0.95 * s, cy - 0.18 * s), (cx + 0.55 * s, cy - 0.30 * s),
                  (cx + 1.0 * s, cy - 0.02 * s), (cx + 0.55 * s, cy + 0.22 * s),
                  (cx - 0.95 * s, cy + 0.20 * s)], fill=WHITE, outline=SLATE, width=3)
    for k in range(5):
        px = cx + (-0.45 + k * 0.24) * s
        draw.ellipse([px - 0.07 * s, cy - 0.20 * s, px + 0.07 * s, cy - 0.04 * s],
                     fill=CYAN)
    draw.polygon([(cx + 0.72 * s, cy - 0.18 * s), (cx + 1.0 * s, cy - 0.02 * s),
                  (cx + 0.72 * s, cy + 0.10 * s)], fill=(125, 211, 252))


def _wheels(draw, cx, cy, s, t, offsets):
    for fx in offsets:
        px, py, r = cx + fx * s, cy, 0.20 * s
        draw.ellipse([px - r, py - r, px + r, py + r], fill=(20, 24, 36),
                     outline=WHITE, width=3)
        ang = t * 4.0
        for k in range(3):
            a = ang + k * math.tau / 3
            draw.line([(px, py), (px + r * 0.8 * math.cos(a), py + r * 0.8 * math.sin(a))],
                      fill=(203, 213, 225), width=3)
        draw.ellipse([px - 0.06 * s, py - 0.06 * s, px + 0.06 * s, py + 0.06 * s],
                     fill=GOLD)


def _icon_car(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.02 * s * abs(math.sin(t * 5.0))
    # Thân + cabin + cửa sổ + đèn.
    draw.rounded_rectangle([cx - 0.95 * s, cy - 0.02 * s - bob, cx + 0.95 * s,
                            cy + 0.48 * s - bob], radius=int(0.16 * s),
                           fill=RED, outline=WHITE, width=3)
    draw.polygon([(cx - 0.58 * s, cy - bob), (cx - 0.34 * s, cy - 0.52 * s - bob),
                  (cx + 0.34 * s, cy - 0.52 * s - bob), (cx + 0.62 * s, cy - bob)],
                 fill=(185, 28, 28), outline=WHITE, width=3)
    draw.polygon([(cx - 0.44 * s, cy - 0.06 * s - bob), (cx - 0.26 * s, cy - 0.42 * s - bob),
                  (cx - 0.03 * s, cy - 0.42 * s - bob), (cx - 0.03 * s, cy - 0.06 * s - bob)],
                 fill=(186, 230, 253))
    draw.polygon([(cx + 0.05 * s, cy - 0.06 * s - bob), (cx + 0.05 * s, cy - 0.42 * s - bob),
                  (cx + 0.28 * s, cy - 0.42 * s - bob), (cx + 0.48 * s, cy - 0.06 * s - bob)],
                 fill=(186, 230, 253))
    draw.ellipse([cx + 0.78 * s, cy + 0.10 * s - bob, cx + 0.95 * s, cy + 0.28 * s - bob],
                 fill=GOLD)
    draw.line([(cx - 1.0 * s, cy + 0.72 * s), (cx + 1.0 * s, cy + 0.72 * s)],
              fill=SLATE, width=_w(s, 0.06))
    _wheels(draw, cx, cy + 0.52 * s - bob, s, t, (-0.58, 0.58))


def _icon_train(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.015 * s * abs(math.sin(t * 7.0))
    # Đầu tàu + toa + cửa sổ.
    draw.rounded_rectangle([cx - 0.95 * s, cy - 0.48 * s - bob, cx + 0.10 * s,
                            cy + 0.42 * s - bob], radius=int(0.12 * s),
                           fill=(37, 99, 235), outline=WHITE, width=3)
    draw.polygon([(cx + 0.10 * s, cy - 0.48 * s - bob), (cx + 0.72 * s, cy - 0.48 * s - bob),
                  (cx + 0.98 * s, cy + 0.05 * s - bob), (cx + 0.98 * s, cy + 0.42 * s - bob),
                  (cx + 0.10 * s, cy + 0.42 * s - bob)],
                 fill=(29, 78, 216), outline=WHITE, width=3)
    for k in range(3):
        px = cx + (-0.78 + k * 0.34) * s
        draw.rounded_rectangle([px, cy - 0.34 * s - bob, px + 0.24 * s, cy - 0.02 * s - bob],
                               radius=4, fill=(186, 230, 253))
    draw.polygon([(cx + 0.42 * s, cy - 0.36 * s - bob), (cx + 0.68 * s, cy - 0.36 * s - bob),
                  (cx + 0.84 * s, cy - 0.02 * s - bob), (cx + 0.42 * s, cy - 0.02 * s - bob)],
                 fill=(186, 230, 253))
    draw.line([(cx - 0.95 * s, cy + 0.16 * s - bob), (cx + 0.98 * s, cy + 0.16 * s - bob)],
              fill=GOLD, width=_w(s, 0.08))
    draw.ellipse([cx + 0.82 * s, cy + 0.20 * s - bob, cx + 0.98 * s, cy + 0.38 * s - bob],
                 fill=GOLD)
    # Đường ray + tà vẹt chạy.
    draw.line([(cx - 1.0 * s, cy + 0.74 * s), (cx + 1.0 * s, cy + 0.74 * s)],
              fill=WHITE, width=_w(s, 0.06))
    for k in range(6):
        px = cx + (-0.9 + ((k / 6 + t * 0.25) % 1.0) * 1.8) * s
        draw.line([(px, cy + 0.68 * s), (px, cy + 0.84 * s)], fill=SLATE, width=3)
    _wheels(draw, cx, cy + 0.52 * s - bob, s, t, (-0.68, -0.18, 0.62))


def _icon_ship(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.05 * s * math.sin(t * 2.0)
    cy += bob
    # Ống khói + cabin + thân tàu.
    draw.rectangle([cx - 0.62 * s, cy - 0.78 * s, cx - 0.34 * s, cy - 0.28 * s],
                   fill=RED, outline=WHITE, width=3)
    for k in range(3):
        f = (k / 3 + t * 0.22) % 1.0
        px, py = cx - 0.48 * s - f * 0.35 * s, cy - 0.88 * s - f * 0.25 * s
        r = (0.08 + f * 0.10) * s
        draw.ellipse([px - r, py - r, px + r, py + r], fill=(203, 213, 225))
    draw.rounded_rectangle([cx - 0.28 * s, cy - 0.52 * s, cx + 0.42 * s, cy - 0.08 * s],
                           radius=int(0.08 * s), fill=WHITE, outline=SLATE, width=3)
    for k in range(3):
        px = cx + (-0.16 + k * 0.22) * s
        draw.ellipse([px - 0.06 * s, cy - 0.38 * s, px + 0.06 * s, cy - 0.22 * s],
                     fill=CYAN)
    draw.polygon([(cx - 0.95 * s, cy - 0.08 * s), (cx + 0.95 * s, cy - 0.08 * s),
                  (cx + 0.68 * s, cy + 0.48 * s), (cx - 0.58 * s, cy + 0.48 * s)],
                 fill=(185, 28, 28), outline=WHITE, width=3)
    draw.line([(cx - 0.88 * s, cy + 0.12 * s), (cx + 0.88 * s, cy + 0.12 * s)],
              fill=GOLD, width=_w(s, 0.07))
    # Sóng nước.
    for row, fy in enumerate((0.62, 0.84)):
        pts = [(cx + (-1.0 + i / 16) * s,
                cy + fy * s + 0.06 * s * math.sin(i * 1.4 + t * 3 + row))
               for i in range(33)]
        draw.line(pts, fill=CYAN, width=_w(s, 0.06))


def _icon_seed(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    grow = 0.85 + 0.15 * math.sin(t * 1.8)
    # Đất + hạt + mầm hai lá.
    draw.pieslice([cx - 0.95 * s, cy + 0.28 * s, cx + 0.95 * s, cy + 1.05 * s],
                  0, 180, fill=(120, 72, 20), outline=WHITE, width=3)
    draw.ellipse([cx - 0.30 * s, cy + 0.30 * s, cx + 0.30 * s, cy + 0.72 * s],
                 fill=(217, 164, 94), outline=WHITE, width=3)
    draw.arc([cx - 0.18 * s, cy + 0.36 * s, cx + 0.18 * s, cy + 0.66 * s],
             300, 80, fill=(146, 100, 40), width=3)
    top = cy + 0.34 * s - 0.85 * s * grow
    draw.line([(cx, cy + 0.36 * s), (cx, top)], fill=GREEN, width=_w(s, 0.09))
    for side in (-1, 1):
        draw.ellipse([cx + (0.02 * s if side > 0 else -0.62 * s), top - 0.30 * s,
                      cx + (0.62 * s if side > 0 else -0.02 * s), top + 0.12 * s],
                     fill=GREEN, outline=WHITE, width=3)
        draw.line([(cx, top - 0.08 * s), (cx + side * 0.52 * s, top - 0.18 * s)],
                  fill=(187, 247, 208), width=2)
    for fx in (-0.6, -0.25, 0.3, 0.65):
        draw.ellipse([cx + fx * s - 0.05 * s, cy + 0.72 * s,
                      cx + fx * s + 0.05 * s, cy + 0.82 * s], fill=(80, 48, 16))


def _icon_mushroom(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    sway = 0.03 * s * math.sin(t * 2.0)
    # Thân nấm + mũ đỏ chấm trắng + cỏ.
    draw.polygon([(cx - 0.26 * s + sway, cy + 0.78 * s), (cx - 0.18 * s + sway, cy - 0.05 * s),
                  (cx + 0.18 * s + sway, cy - 0.05 * s), (cx + 0.30 * s + sway, cy + 0.78 * s)],
                 fill=(254, 243, 199), outline=WHITE, width=3)
    draw.pieslice([cx - 0.88 * s + sway, cy - 0.88 * s, cx + 0.88 * s + sway, cy + 0.28 * s],
                  180, 360, fill=(220, 38, 38), outline=WHITE, width=3)
    draw.rectangle([cx - 0.88 * s + sway, cy - 0.16 * s, cx + 0.88 * s + sway, cy - 0.02 * s],
                   fill=(185, 28, 28))
    for fx, fy, fr in ((-0.48, -0.48, 0.14), (0.05, -0.66, 0.17), (0.52, -0.42, 0.12),
                       (-0.15, -0.30, 0.09), (0.34, -0.68, 0.09)):
        px, py = cx + fx * s + sway, cy + fy * s
        draw.ellipse([px - fr * s, py - fr * s, px + fr * s, py + fr * s], fill=WHITE)
    for fx in (-0.8, -0.55, 0.55, 0.82):
        draw.line([(cx + fx * s, cy + 0.85 * s), (cx + (fx - 0.08) * s, cy + 0.52 * s)],
                  fill=GREEN, width=_w(s, 0.06))
        draw.line([(cx + fx * s, cy + 0.85 * s), (cx + (fx + 0.10) * s, cy + 0.56 * s)],
                  fill=GREEN, width=_w(s, 0.06))


def _icon_mirror(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    glint = (t * 0.35) % 1.0
    # Khung gương bầu dục + chân đế.
    draw.ellipse([cx - 0.58 * s, cy - 0.92 * s, cx + 0.58 * s, cy + 0.52 * s],
                 fill=GOLD, outline=WHITE, width=3)
    draw.ellipse([cx - 0.46 * s, cy - 0.80 * s, cx + 0.46 * s, cy + 0.40 * s],
                 fill=(186, 230, 253), outline=(217, 160, 20), width=3)
    # Vệt sáng chéo chạy + tia phản xạ.
    gx = cx - 0.42 * s + glint * 0.84 * s
    draw.line([(gx - 0.22 * s, cy + 0.30 * s), (gx + 0.18 * s, cy - 0.68 * s)],
              fill=WHITE, width=_w(s, 0.10))
    draw.line([(cx - 0.95 * s, cy - 0.55 * s), (cx - 0.30 * s, cy - 0.18 * s)],
              fill=GOLD, width=_w(s, 0.06))
    draw.line([(cx - 0.30 * s, cy - 0.18 * s), (cx + 0.30 * s, cy - 0.55 * s)],
              fill=ORANGE, width=_w(s, 0.06))
    draw.line([(cx, cy + 0.52 * s), (cx, cy + 0.78 * s)], fill=GOLD, width=_w(s, 0.10))
    draw.line([(cx - 0.45 * s, cy + 0.85 * s), (cx + 0.45 * s, cy + 0.85 * s)],
              fill=GOLD, width=_w(s, 0.10))


def _icon_wheel(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    r = 0.88 * s
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(20, 24, 36),
                 outline=WHITE, width=_w(s, 0.08))
    r2 = 0.62 * s
    draw.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], outline=(148, 163, 184),
                 width=_w(s, 0.07))
    ang = t * 2.6
    for k in range(6):
        a = ang + k * math.tau / 6
        draw.line([(cx, cy), (cx + r2 * math.cos(a), cy + r2 * math.sin(a))],
                  fill=(203, 213, 225), width=_w(s, 0.08))
    draw.ellipse([cx - 0.20 * s, cy - 0.20 * s, cx + 0.20 * s, cy + 0.20 * s],
                 fill=GOLD, outline=WHITE, width=3)
    # Gai lốp.
    for k in range(12):
        a = ang * 0.5 + k * math.tau / 12
        draw.line([(cx + r * 0.86 * math.cos(a), cy + r * 0.86 * math.sin(a)),
                   (cx + r * math.cos(a), cy + r * math.sin(a))],
                  fill=(100, 116, 139), width=3)


def _icon_ball(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bounce = 0.10 * s * abs(math.sin(t * 3.2))
    cy -= bounce
    r = 0.80 * s
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=WHITE,
                 outline=SLATE, width=_w(s, 0.07))
    # Ngũ giác đen giữa + mảng đen quanh (bóng đá).
    def pent(px, py, pr, rot=0.0):
        return [(px + pr * math.cos(-math.pi / 2 + rot + k * math.tau / 5),
                 py + pr * math.sin(-math.pi / 2 + rot + k * math.tau / 5))
                for k in range(5)]
    draw.polygon(pent(cx, cy, 0.34 * s), fill=(20, 24, 36))
    for k in range(5):
        a = -math.pi / 2 + k * math.tau / 5
        px, py = cx + r * 0.92 * math.cos(a), cy + r * 0.92 * math.sin(a)
        draw.polygon(pent(px, py, 0.26 * s, a), fill=(20, 24, 36))
        draw.line([(cx + 0.34 * s * math.cos(a), cy + 0.34 * s * math.sin(a)),
                   (px, py)], fill=SLATE, width=3)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=SLATE, width=_w(s, 0.06))
    # Bóng đổ mặt đất.
    gy = cy + bounce + 0.92 * s
    draw.ellipse([cx - 0.55 * s, gy - 0.08 * s, cx + 0.55 * s, gy + 0.08 * s],
                 fill=(51, 65, 85))


# ------------------------------------------------- nhạc cụ / thể thao

def _music_note(draw, x, y, s, col=GOLD):
    draw.ellipse([x - 0.09 * s, y - 0.07 * s, x + 0.09 * s, y + 0.07 * s], fill=col)
    draw.line([(x + 0.08 * s, y), (x + 0.08 * s, y - 0.34 * s)], fill=col, width=_w(s, 0.05))
    draw.polygon([(x + 0.08 * s, y - 0.34 * s), (x + 0.24 * s, y - 0.26 * s),
                  (x + 0.08 * s, y - 0.16 * s)], fill=col)


def _icon_guitar(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    vib = 0.015 * s * math.sin(t * 14.0)
    # Cần đàn chéo lên phải + đầu đàn.
    draw.line([(cx - 0.05 * s, cy + 0.05 * s), (cx + 0.72 * s, cy - 0.72 * s)],
              fill=(146, 64, 14), width=_w(s, 0.20))
    draw.line([(cx - 0.05 * s, cy + 0.05 * s), (cx + 0.72 * s, cy - 0.72 * s)],
              fill=(217, 164, 65), width=_w(s, 0.12))
    draw.ellipse([cx + 0.58 * s, cy - 0.92 * s, cx + 0.92 * s, cy - 0.58 * s],
                 fill=(146, 64, 14), outline=WHITE, width=3)
    for k in range(4):  # phím đàn
        f = 0.25 + 0.16 * k
        px, py = cx - 0.05 * s + 0.77 * s * f, cy + 0.05 * s - 0.77 * s * f
        draw.line([(px - 0.07 * s, py - 0.07 * s), (px + 0.07 * s, py + 0.07 * s)],
                  fill=WHITE, width=2)
    # Thân đàn hai bầu.
    draw.ellipse([cx - 0.88 * s, cy - 0.18 * s, cx + 0.28 * s, cy + 0.98 * s],
                 fill=(217, 119, 6), outline=WHITE, width=_w(s, 0.06))
    draw.ellipse([cx - 0.52 * s, cy - 0.42 * s, cx + 0.34 * s, cy + 0.44 * s],
                 fill=(245, 158, 11), outline=WHITE, width=_w(s, 0.05))
    draw.ellipse([cx - 0.30 * s, cy - 0.02 * s, cx + 0.10 * s, cy + 0.38 * s],
                 fill=(41, 24, 10), outline=(146, 64, 14), width=_w(s, 0.05))
    for k in range(-1, 2):  # dây rung
        off = k * 0.05 * s
        draw.line([(cx - 0.55 * s, cy + 0.62 * s + off),
                   (cx - 0.10 * s + vib, cy + 0.18 * s + off),
                   (cx + 0.70 * s, cy - 0.70 * s + off)], fill=WHITE, width=2)
    _music_note(draw, cx - 0.72 * s, cy - 0.55 * s + 0.05 * s * math.sin(t * 3.0), s)


def _icon_piano(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # Nắp đàn grand mở chéo + thân.
    draw.polygon([(cx - 0.85 * s, cy - 0.05 * s), (cx + 0.25 * s, cy - 0.88 * s),
                  (cx + 0.55 * s, cy - 0.72 * s), (cx - 0.35 * s, cy - 0.05 * s)],
                 fill=(30, 41, 59), outline=WHITE, width=3)
    draw.line([(cx + 0.38 * s, cy - 0.78 * s), (cx + 0.38 * s, cy - 0.08 * s)],
              fill=GOLD, width=_w(s, 0.05))
    draw.rounded_rectangle([cx - 0.90 * s, cy - 0.10 * s, cx + 0.90 * s, cy + 0.38 * s],
                           radius=int(0.08 * s), fill=(15, 23, 42), outline=WHITE, width=3)
    # Phím trắng/đen, phím nhấn sáng chạy theo t.
    n = 10
    kw = 1.70 * s / n
    hot = int(t * 2.5) % n
    for i in range(n):
        x0 = cx - 0.85 * s + i * kw
        draw.rectangle([x0, cy + 0.06 * s, x0 + kw - 2, cy + 0.34 * s],
                       fill=GOLD if i == hot else WHITE)
    for i in range(n - 1):
        if i % 7 in (2, 6):
            continue
        x0 = cx - 0.85 * s + (i + 1) * kw - kw * 0.28
        draw.rectangle([x0, cy + 0.06 * s, x0 + kw * 0.56, cy + 0.22 * s],
                       fill=(2, 6, 23))
    for dx in (-0.72, 0.72):  # chân đàn
        draw.rectangle([cx + dx * s - 0.05 * s, cy + 0.38 * s,
                        cx + dx * s + 0.05 * s, cy + 0.88 * s], fill=(30, 41, 59))
    _music_note(draw, cx + 0.72 * s, cy - 0.55 * s + 0.05 * s * math.cos(t * 3.0), s, CYAN)


def _icon_drum(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    squash = 0.03 * s * abs(math.sin(t * 6.0))
    # Thân trống + mặt trống.
    draw.rectangle([cx - 0.72 * s, cy - 0.28 * s + squash, cx + 0.72 * s, cy + 0.68 * s],
                   fill=RED, outline=WHITE, width=3)
    for k in range(-2, 3):  # dây chằng zigzag
        x0 = cx + k * 0.30 * s
        draw.line([(x0, cy - 0.20 * s + squash), (x0 + 0.15 * s, cy + 0.58 * s)],
                  fill=WHITE, width=_w(s, 0.045))
        draw.line([(x0 + 0.30 * s, cy - 0.20 * s + squash), (x0 + 0.15 * s, cy + 0.58 * s)],
                  fill=WHITE, width=_w(s, 0.045))
    draw.ellipse([cx - 0.76 * s, cy - 0.52 * s + squash, cx + 0.76 * s, cy - 0.04 * s + squash],
                 fill=(254, 243, 199), outline=WHITE, width=_w(s, 0.06))
    # Hai dùi gõ luân phiên.
    for side, phase in ((-1, 0.0), (1, math.pi)):
        hit = max(0.0, math.sin(t * 6.0 + phase))
        hx, hy = cx + side * 0.72 * s, cy - 0.95 * s + 0.35 * s * hit
        tx, ty = cx + side * 0.28 * s, cy - 0.34 * s + squash
        draw.line([(hx, hy), (tx, ty)], fill=(217, 164, 65), width=_w(s, 0.07))
        draw.ellipse([tx - 0.09 * s, ty - 0.09 * s, tx + 0.09 * s, ty + 0.09 * s], fill=WHITE)
    _music_note(draw, cx - 0.80 * s, cy - 0.62 * s, s * 0.8, PINK)


def _icon_trumpet(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    puff = 0.03 * s * math.sin(t * 5.0)
    # Ống chính + loa kèn loe phải.
    draw.rectangle([cx - 0.88 * s, cy - 0.10 * s, cx + 0.42 * s, cy + 0.10 * s],
                   fill=GOLD, outline=WHITE, width=3)
    draw.polygon([(cx + 0.40 * s, cy - 0.14 * s), (cx + 0.92 * s, cy - 0.52 * s - puff),
                  (cx + 0.92 * s, cy + 0.52 * s + puff), (cx + 0.40 * s, cy + 0.14 * s)],
                 fill=(245, 197, 66), outline=WHITE, width=3)
    draw.ellipse([cx + 0.80 * s, cy - 0.52 * s - puff, cx + 0.98 * s, cy + 0.52 * s + puff],
                 fill=(180, 120, 10), outline=WHITE, width=3)
    # Ống vòng dưới + 3 piston nhấn luân phiên.
    draw.arc([cx - 0.55 * s, cy + 0.05 * s, cx + 0.30 * s, cy + 0.62 * s],
             0, 180, fill=GOLD, width=_w(s, 0.09))
    for i in range(3):
        x = cx - 0.28 * s + i * 0.26 * s
        press = 0.07 * s if int(t * 3.0) % 3 == i else 0.0
        draw.rectangle([x - 0.08 * s, cy - 0.42 * s + press, x + 0.08 * s, cy + 0.28 * s],
                       fill=(217, 164, 65), outline=WHITE, width=2)
        draw.ellipse([x - 0.11 * s, cy - 0.52 * s + press, x + 0.11 * s, cy - 0.36 * s + press],
                     fill=WHITE)
    draw.rectangle([cx - 0.98 * s, cy - 0.07 * s, cx - 0.86 * s, cy + 0.07 * s], fill=WHITE)
    _music_note(draw, cx + 0.55 * s, cy - 0.78 * s + 0.04 * s * math.sin(t * 4.0), s * 0.85)


def _star(draw, cx, cy, r, col=GOLD, rot=-math.pi / 2):
    pts = []
    for k in range(10):
        rr = r if k % 2 == 0 else r * 0.45
        a = rot + k * math.pi / 5
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    draw.polygon(pts, fill=col, outline=WHITE, width=2)



def _icon_trophy(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.07 * s * math.sin(t * 2.6)
    cy += bob
    for side in (-1, 1):
        hx = cx + side * 0.60 * s
        draw.arc([hx - 0.30 * s, cy - 0.66 * s, hx + 0.30 * s, cy + 0.02 * s],
                 90 if side < 0 else 270, 270 if side < 0 else 90,
                 fill=GOLD, width=_w(s, 0.10))
    draw.polygon([(cx - 0.58 * s, cy - 0.78 * s), (cx + 0.58 * s, cy - 0.78 * s),
                  (cx + 0.42 * s, cy + 0.10 * s), (cx + 0.16 * s, cy + 0.34 * s),
                  (cx - 0.16 * s, cy + 0.34 * s), (cx - 0.42 * s, cy + 0.10 * s)],
                 fill=(245, 197, 66), outline=WHITE, width=3)
    draw.rectangle([cx - 0.62 * s, cy - 0.88 * s, cx + 0.62 * s, cy - 0.72 * s],
                   fill=GOLD, outline=WHITE, width=2)
    _star(draw, cx, cy - 0.30 * s, (0.30 + 0.05 * math.sin(t * 4.0)) * s, WHITE)
    # Dải sáng quét rộng, nhanh hơn, kẹp trong thân cúp theo từng hàng.
    ph = (t * 0.55) % 1.0
    bx = cx - 0.95 * s + ph * 1.9 * s
    for row in range(12):
        fy = row / 11.0
        yy = cy - 0.72 * s + fy * 1.0 * s
        half = (0.56 - 0.34 * fy) * s
        x_lo = max(cx - half, bx - 0.30 * s * fy)
        x_hi = min(cx + half, bx + 0.30 * s - 0.30 * s * fy)
        if x_hi > x_lo:
            draw.line([(x_lo, yy), (x_hi, yy)], fill=(255, 251, 214),
                      width=max(2, int(1.0 * s / 12)))
    # Tia lấp lánh quanh cúp.
    for i, (fx, fy) in enumerate(((-0.85, -0.80), (0.88, -0.55), (-0.80, 0.05), (0.84, 0.28))):
        r = (0.10 + 0.07 * math.sin(t * 4.6 + i * 1.9)) * s
        px, py = cx + fx * s, cy + fy * s
        draw.line([(px - r, py), (px + r, py)], fill=GOLD, width=4)
        draw.line([(px, py - r), (px, py + r)], fill=GOLD, width=4)
    draw.rectangle([cx - 0.12 * s, cy + 0.34 * s, cx + 0.12 * s, cy + 0.62 * s],
                   fill=(217, 164, 65), outline=WHITE, width=2)
    draw.rounded_rectangle([cx - 0.48 * s, cy + 0.62 * s, cx + 0.48 * s, cy + 0.86 * s],
                           radius=int(0.06 * s), fill=(146, 64, 14), outline=WHITE, width=3)


def _icon_medal(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    swing = 0.08 * s * math.sin(t * 2.2)
    # Dây đeo hai dải đỏ/xanh.
    draw.polygon([(cx - 0.55 * s, cy - 0.92 * s), (cx - 0.12 * s, cy - 0.92 * s),
                  (cx + swing - 0.05 * s, cy - 0.05 * s), (cx + swing - 0.42 * s, cy - 0.05 * s)],
                 fill=RED, outline=WHITE, width=2)
    draw.polygon([(cx + 0.12 * s, cy - 0.92 * s), (cx + 0.55 * s, cy - 0.92 * s),
                  (cx + swing + 0.42 * s, cy - 0.05 * s), (cx + swing + 0.05 * s, cy - 0.05 * s)],
                 fill=CYAN, outline=WHITE, width=2)
    mx, my = cx + swing, cy + 0.38 * s
    draw.ellipse([mx - 0.52 * s, my - 0.52 * s, mx + 0.52 * s, my + 0.52 * s],
                 fill=(245, 197, 66), outline=WHITE, width=_w(s, 0.07))
    draw.ellipse([mx - 0.40 * s, my - 0.40 * s, mx + 0.40 * s, my + 0.40 * s],
                 outline=(180, 120, 10), width=_w(s, 0.05))
    _star(draw, mx, my, 0.30 * s, WHITE, -math.pi / 2 + 0.15 * math.sin(t * 2.2))


def _icon_dumbbell(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    cy += 0.10 * s * math.sin(t * 3.0)  # nâng lên xuống
    draw.rectangle([cx - 0.62 * s, cy - 0.09 * s, cx + 0.62 * s, cy + 0.09 * s],
                   fill=SLATE, outline=WHITE, width=2)
    for side in (-1, 1):
        for i, (off, h, col) in enumerate(((0.62, 0.62, (51, 65, 85)),
                                           (0.78, 0.48, (71, 85, 105)),
                                           (0.92, 0.34, (100, 116, 139)))):
            x = cx + side * off * s
            draw.rounded_rectangle([x - 0.09 * s, cy - h * s, x + 0.09 * s, cy + h * s],
                                   radius=int(0.05 * s), fill=col, outline=WHITE, width=2)
    for dx in (-0.30, 0.0, 0.30):  # vân tay cầm
        draw.line([(cx + dx * s, cy - 0.09 * s), (cx + dx * s, cy + 0.09 * s)],
                  fill=WHITE, width=2)


def _icon_bicycle(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    wy, wr = cy + 0.48 * s, 0.40 * s
    wheels = [(cx - 0.58 * s, wy), (cx + 0.58 * s, wy)]
    for wx, _ in wheels:
        draw.ellipse([wx - wr, wy - wr, wx + wr, wy + wr], outline=WHITE, width=_w(s, 0.07))
        for k in range(6):  # nan hoa quay
            a = t * 4.0 + k * math.tau / 6
            draw.line([(wx, wy), (wx + wr * 0.92 * math.cos(a), wy + wr * 0.92 * math.sin(a))],
                      fill=SLATE, width=2)
        draw.ellipse([wx - 0.06 * s, wy - 0.06 * s, wx + 0.06 * s, wy + 0.06 * s], fill=GOLD)
    seat = (cx - 0.28 * s, cy - 0.42 * s)
    head = (cx + 0.42 * s, cy - 0.38 * s)
    crank = (cx - 0.02 * s, cy + 0.42 * s)
    for a, b in [(wheels[0], seat), (seat, head), (head, wheels[1]),
                 (seat, crank), (crank, head), (crank, wheels[0])]:
        draw.line([a, b], fill=RED, width=_w(s, 0.07))
    draw.line([(seat[0] - 0.20 * s, seat[1] - 0.06 * s), (seat[0] + 0.14 * s, seat[1] - 0.06 * s)],
              fill=WHITE, width=_w(s, 0.09))  # yên
    draw.line([(head[0], head[1]), (head[0] + 0.10 * s, head[1] - 0.22 * s),
               (head[0] + 0.30 * s, head[1] - 0.22 * s)], fill=WHITE, width=_w(s, 0.06))
    pa = t * 4.0  # bàn đạp quay
    for k in (0, math.pi):
        px, py = crank[0] + 0.20 * s * math.cos(pa + k), crank[1] + 0.20 * s * math.sin(pa + k)
        draw.line([crank, (px, py)], fill=GOLD, width=_w(s, 0.05))
        draw.line([(px - 0.10 * s, py), (px + 0.10 * s, py)], fill=WHITE, width=_w(s, 0.05))


# ------------------------------------------------------------- nghề nghiệp

def _person_base(draw, cx, cy, s, skin=(251, 207, 170), shirt=CYAN, bob=0.0):
    cy += bob
    draw.ellipse([cx - 0.30 * s, cy - 0.92 * s, cx + 0.30 * s, cy - 0.32 * s],
                 fill=skin, outline=WHITE, width=3)
    for dx in (-0.12, 0.12):  # mắt + miệng cười
        draw.ellipse([cx + dx * s - 0.035 * s, cy - 0.68 * s,
                      cx + dx * s + 0.035 * s, cy - 0.61 * s], fill=(30, 41, 59))
    draw.arc([cx - 0.13 * s, cy - 0.62 * s, cx + 0.13 * s, cy - 0.40 * s],
             15, 165, fill=(30, 41, 59), width=_w(s, 0.045))
    draw.rounded_rectangle([cx - 0.46 * s, cy - 0.28 * s, cx + 0.46 * s, cy + 0.92 * s],
                           radius=int(0.16 * s), fill=shirt, outline=WHITE, width=3)
    return cy


def _icon_doctor(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    cy = _person_base(draw, cx, cy, s, shirt=WHITE, bob=0.02 * s * math.sin(t * 2.0))
    # Tóc + áo blouse mở cổ chữ V + áo trong xanh.
    draw.pieslice([cx - 0.30 * s, cy - 0.96 * s, cx + 0.30 * s, cy - 0.36 * s],
                  180, 360, fill=(71, 45, 25))
    draw.polygon([(cx - 0.18 * s, cy - 0.28 * s), (cx + 0.18 * s, cy - 0.28 * s),
                  (cx, cy + 0.22 * s)], fill=(14, 165, 183))
    # Chữ thập đỏ ngực + ống nghe.
    px, py = cx + 0.28 * s, cy + 0.18 * s
    draw.rectangle([px - 0.05 * s, py - 0.15 * s, px + 0.05 * s, py + 0.15 * s], fill=RED)
    draw.rectangle([px - 0.15 * s, py - 0.05 * s, px + 0.15 * s, py + 0.05 * s], fill=RED)
    draw.arc([cx - 0.34 * s, cy - 0.30 * s, cx + 0.10 * s, cy + 0.42 * s],
             300, 160, fill=(30, 41, 59), width=_w(s, 0.06))
    pulse = 0.05 * s + 0.02 * s * abs(math.sin(t * 4.0))
    draw.ellipse([cx - 0.30 * s - pulse, cy + 0.38 * s - pulse,
                  cx - 0.30 * s + pulse, cy + 0.38 * s + pulse],
                 fill=SLATE, outline=WHITE, width=2)


def _icon_teacher(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # Bảng xanh phía sau lệch trái + phấn viết chạy.
    draw.rounded_rectangle([cx - 0.95 * s, cy - 0.92 * s, cx + 0.10 * s, cy + 0.28 * s],
                           radius=int(0.06 * s), fill=(22, 101, 52), outline=(146, 64, 14),
                           width=_w(s, 0.07))
    for i in range(3):
        y = cy - 0.66 * s + i * 0.30 * s
        wdt = (0.72 - 0.14 * i) * s * (0.65 + 0.35 * abs(math.sin(t * 1.5 + i)))
        draw.line([(cx - 0.80 * s, y), (cx - 0.80 * s + wdt, y)], fill=WHITE, width=_w(s, 0.05))
    px = cx + 0.48 * s
    py = _person_base(draw, px, cy + 0.10 * s, s * 0.92, shirt=VIOLET,
                      bob=0.02 * s * math.cos(t * 2.0))
    draw.pieslice([px - 0.28 * s, py - 0.88 * s, px + 0.28 * s, py - 0.32 * s],
                  180, 360, fill=(30, 27, 25))
    # Que chỉ bảng vẫy nhẹ.
    tip = (cx - 0.05 * s, cy - 0.45 * s + 0.10 * s * math.sin(t * 2.6))
    draw.line([(px - 0.30 * s, py + 0.25 * s), tip], fill=(217, 164, 65), width=_w(s, 0.055))
    draw.ellipse([tip[0] - 0.05 * s, tip[1] - 0.05 * s, tip[0] + 0.05 * s, tip[1] + 0.05 * s],
                 fill=GOLD)


def _icon_farmer(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # Ruộng lúa chân khung, bông lúa đung đưa.
    draw.rectangle([cx - 0.95 * s, cy + 0.62 * s, cx + 0.95 * s, cy + 0.95 * s],
                   fill=(22, 101, 52))
    for i in range(7):
        x = cx - 0.82 * s + i * 0.27 * s
        sway = 0.06 * s * math.sin(t * 2.8 + i)
        draw.line([(x, cy + 0.95 * s), (x + sway, cy + 0.55 * s)], fill=GREEN, width=_w(s, 0.045))
        draw.ellipse([x + sway - 0.06 * s, cy + 0.42 * s, x + sway + 0.06 * s, cy + 0.62 * s],
                     fill=GOLD)
    cy = _person_base(draw, cx - 0.12 * s, cy - 0.05 * s, s * 0.95, shirt=(234, 179, 8),
                      bob=0.02 * s * math.sin(t * 2.0))
    px = cx - 0.12 * s
    # Nón lá.
    draw.polygon([(px - 0.52 * s, cy - 0.72 * s), (px + 0.52 * s, cy - 0.72 * s),
                  (px, cy - 1.02 * s)], fill=(217, 164, 65), outline=WHITE, width=2)
    draw.line([(px - 0.52 * s, cy - 0.72 * s), (px + 0.52 * s, cy - 0.72 * s)],
              fill=(146, 64, 14), width=_w(s, 0.05))
    # Cuốc vác vai.
    hx, hy = px + 0.78 * s, cy - 0.78 * s + 0.04 * s * math.sin(t * 2.0)
    draw.line([(px + 0.30 * s, cy + 0.45 * s), (hx, hy)], fill=(146, 64, 14), width=_w(s, 0.07))
    draw.polygon([(hx - 0.05 * s, hy), (hx + 0.30 * s, hy + 0.10 * s),
                  (hx + 0.26 * s, hy + 0.30 * s), (hx - 0.02 * s, hy + 0.16 * s)],
                 fill=SLATE, outline=WHITE, width=2)


def _icon_astronaut(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    cy += 0.06 * s * math.sin(t * 1.6)  # trôi không trọng lực
    # Ba lô sau lưng + thân bộ đồ trắng.
    draw.rounded_rectangle([cx - 0.62 * s, cy - 0.35 * s, cx - 0.34 * s, cy + 0.62 * s],
                           radius=int(0.10 * s), fill=SLATE, outline=WHITE, width=2)
    draw.rounded_rectangle([cx - 0.46 * s, cy - 0.28 * s, cx + 0.46 * s, cy + 0.92 * s],
                           radius=int(0.18 * s), fill=WHITE, outline=SLATE, width=3)
    # Bảng điều khiển ngực nhấp nháy.
    draw.rounded_rectangle([cx - 0.26 * s, cy + 0.08 * s, cx + 0.26 * s, cy + 0.48 * s],
                           radius=int(0.06 * s), fill=(226, 232, 240), outline=SLATE, width=2)
    for i, col in enumerate((RED, GREEN, CYAN)):
        on = int(t * 2.0) % 3 == i
        x = cx - 0.15 * s + i * 0.15 * s
        draw.ellipse([x - 0.045 * s, cy + 0.16 * s, x + 0.045 * s, cy + 0.25 * s],
                     fill=col if on else (148, 163, 184))
    draw.line([(cx - 0.18 * s, cy + 0.38 * s), (cx + 0.18 * s, cy + 0.38 * s)],
              fill=SLATE, width=_w(s, 0.04))
    # Mũ bảo hiểm kính vàng + mặt trong.
    draw.ellipse([cx - 0.44 * s, cy - 1.02 * s, cx + 0.44 * s, cy - 0.14 * s],
                 fill=WHITE, outline=SLATE, width=_w(s, 0.06))
    draw.ellipse([cx - 0.34 * s, cy - 0.92 * s, cx + 0.34 * s, cy - 0.24 * s],
                 fill=(251, 207, 170), outline=(217, 164, 65), width=_w(s, 0.07))
    for dx in (-0.13, 0.13):
        draw.ellipse([cx + dx * s - 0.04 * s, cy - 0.66 * s,
                      cx + dx * s + 0.04 * s, cy - 0.58 * s], fill=(30, 41, 59))
    draw.arc([cx - 0.14 * s, cy - 0.60 * s, cx + 0.14 * s, cy - 0.36 * s],
             15, 165, fill=(30, 41, 59), width=_w(s, 0.045))
    glint = cx - 0.22 * s + 0.10 * s * math.sin(t * 1.6)
    draw.line([(glint, cy - 0.88 * s), (glint - 0.14 * s, cy - 0.45 * s)],
              fill=(255, 255, 255), width=_w(s, 0.06))
    _star(draw, cx + 0.78 * s, cy - 0.80 * s, 0.14 * s, GOLD)
    _star(draw, cx - 0.82 * s, cy - 0.55 * s, 0.10 * s, WHITE)


# -------------------------------------------------------------- thực phẩm

def _steam(draw, cx, cy, s, t, n=3):
    for i in range(n):
        x = cx + (i - (n - 1) / 2) * 0.34 * s
        ph = t * 2.4 + i * 1.3
        pts = [(x + 0.07 * s * math.sin(ph + k * 1.2), cy - k * 0.13 * s) for k in range(4)]
        draw.line(pts, fill=(203, 225, 255), width=_w(s, 0.05))


def _icon_bread(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    _steam(draw, cx, cy - 0.55 * s, s, t)
    # Ổ bánh mì: bầu dục phồng + đế phẳng.
    draw.rounded_rectangle([cx - 0.88 * s, cy - 0.42 * s, cx + 0.88 * s, cy + 0.62 * s],
                           radius=int(0.42 * s), fill=(217, 144, 54), outline=WHITE, width=3)
    draw.rounded_rectangle([cx - 0.88 * s, cy + 0.28 * s, cx + 0.88 * s, cy + 0.62 * s],
                           radius=int(0.16 * s), fill=(180, 106, 32))
    for i in range(4):  # vết khứa chéo mặt bánh
        x = cx - 0.55 * s + i * 0.37 * s
        draw.line([(x - 0.12 * s, cy - 0.22 * s), (x + 0.12 * s, cy + 0.08 * s)],
                  fill=(254, 243, 199), width=_w(s, 0.09))
    draw.ellipse([cx - 0.70 * s, cy + 0.72 * s, cx + 0.70 * s, cy + 0.88 * s],
                 fill=(51, 65, 85))


def _icon_egg(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    wob = 0.05 * math.sin(t * 2.6)  # lắc nhẹ như sắp nở
    pts = []
    for k in range(41):
        a = k * math.tau / 40
        r = 1.0 - 0.22 * max(0.0, -math.sin(a))  # đầu nhỏ phía trên
        x = cx + 0.58 * s * r * math.cos(a)
        y = cy + 0.78 * s * math.sin(a)
        dx, dy = x - cx, y - (cy + 0.78 * s)
        pts.append((cx + dx * math.cos(wob) - dy * math.sin(wob),
                    cy + 0.78 * s + dx * math.sin(wob) + dy * math.cos(wob)))
    draw.polygon(pts, fill=(255, 248, 230), outline=WHITE, width=3)
    draw.ellipse([cx - 0.34 * s, cy - 0.48 * s, cx - 0.05 * s, cy - 0.05 * s],
                 fill=(255, 255, 255))
    # Vết nứt răng cưa giữa trứng.
    crack = [(cx - 0.42 * s + i * 0.14 * s,
              cy + 0.18 * s + (0.09 * s if i % 2 else -0.09 * s)) for i in range(7)]
    draw.line(crack, fill=(180, 150, 100), width=_w(s, 0.045))
    draw.ellipse([cx - 0.55 * s, cy + 0.78 * s, cx + 0.55 * s, cy + 0.92 * s],
                 fill=(51, 65, 85))


def _icon_milk(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.02 * s * math.sin(t * 2.2)
    cy += bob
    # Hộp sữa mái dốc.
    draw.polygon([(cx - 0.48 * s, cy - 0.42 * s), (cx, cy - 0.88 * s),
                  (cx + 0.48 * s, cy - 0.42 * s)], fill=(147, 197, 253),
                 outline=WHITE, width=3)
    draw.line([(cx, cy - 0.88 * s), (cx, cy - 0.42 * s)], fill=WHITE, width=_w(s, 0.05))
    draw.rectangle([cx - 0.48 * s, cy - 0.42 * s, cx + 0.48 * s, cy + 0.90 * s],
                   fill=WHITE, outline=SLATE, width=3)
    draw.rectangle([cx - 0.48 * s, cy + 0.42 * s, cx + 0.48 * s, cy + 0.90 * s],
                   fill=(59, 130, 246))
    # Giọt sữa nhãn giữa.
    drop = [(cx, cy - 0.28 * s)]
    for k in range(21):
        a = k * math.tau / 20
        r = 0.24 * s * (1.0 - 0.45 * max(0.0, -math.sin(a)))
        drop.append((cx + r * math.cos(a), cy + 0.02 * s + 0.30 * s * math.sin(a)))
    draw.polygon(drop, fill=(147, 197, 253), outline=(59, 130, 246), width=2)
    # Ống hút.
    draw.line([(cx + 0.18 * s, cy - 0.62 * s), (cx + 0.55 * s, cy - 0.98 * s)],
              fill=RED, width=_w(s, 0.09))
    draw.line([(cx + 0.55 * s, cy - 0.98 * s), (cx + 0.78 * s, cy - 0.98 * s)],
              fill=RED, width=_w(s, 0.09))


def _icon_rice_bowl(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    _steam(draw, cx, cy - 0.62 * s, s, t)
    # Đũa gắp cơm.
    lift = 0.05 * s * abs(math.sin(t * 2.2))
    for dx in (0.0, 0.13):
        draw.line([(cx + 0.95 * s, cy - 0.95 * s - lift),
                   (cx + (0.18 + dx) * s, cy - 0.30 * s - lift)],
                  fill=(146, 64, 14), width=_w(s, 0.06))
    # Cơm vun trắng.
    draw.pieslice([cx - 0.72 * s, cy - 0.72 * s, cx + 0.72 * s, cy + 0.30 * s],
                  180, 360, fill=WHITE, outline=SLATE, width=2)
    for i in range(9):  # hạt cơm
        a = i * 2.4 + t * 0.0
        x = cx + 0.52 * s * math.cos(a) * (0.4 + 0.1 * (i % 3))
        y = cy - 0.38 * s + 0.16 * s * math.sin(a * 1.7)
        draw.ellipse([x - 0.07 * s, y - 0.03 * s, x + 0.07 * s, y + 0.03 * s],
                     fill=(241, 245, 249), outline=(203, 213, 225), width=1)
    # Bát + đế + hoa văn.
    draw.pieslice([cx - 0.88 * s, cy - 0.78 * s, cx + 0.88 * s, cy + 0.72 * s],
                  0, 180, fill=(37, 99, 235), outline=WHITE, width=3)
    draw.rectangle([cx - 0.88 * s, cy - 0.20 * s, cx + 0.88 * s, cy - 0.06 * s],
                   fill=(147, 197, 253))
    draw.rectangle([cx - 0.34 * s, cy + 0.68 * s, cx + 0.34 * s, cy + 0.86 * s],
                   fill=(30, 64, 175), outline=WHITE, width=2)


def _icon_banana(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    sway = 0.04 * s * math.sin(t * 2.0)
    stem = (cx + sway, cy - 0.78 * s)
    # Ba quả chuối cong từ cuống chung, vẽ bằng chuỗi đĩa thuôn dần.
    for dx, col in ((-0.62, (234, 179, 8)), (0.0, (250, 204, 21)),
                    (0.62, (253, 224, 71))):
        ctrl = (cx + dx * 1.25 * s + sway, cy - 0.05 * s)
        tip = (cx + dx * 0.55 * s + sway, cy + 0.78 * s)
        for k in range(25):
            f = k / 24
            x = (1 - f) ** 2 * stem[0] + 2 * (1 - f) * f * ctrl[0] + f ** 2 * tip[0]
            y = (1 - f) ** 2 * stem[1] + 2 * (1 - f) * f * ctrl[1] + f ** 2 * tip[1]
            r = (0.20 - 0.11 * f) * s
            draw.ellipse([x - r, y - r, x + r, y + r], fill=col)
        draw.ellipse([tip[0] - 0.05 * s, tip[1] - 0.05 * s,
                      tip[0] + 0.05 * s, tip[1] + 0.05 * s], fill=(146, 64, 14))
    # Cuống nải xanh nối đỉnh ba quả + đốm chín.
    draw.rounded_rectangle([stem[0] - 0.11 * s, cy - 0.98 * s,
                            stem[0] + 0.11 * s, cy - 0.62 * s],
                           radius=int(0.05 * s), fill=(101, 163, 13),
                           outline=WHITE, width=2)
    for dx, dy in ((-0.55, 0.30), (0.02, 0.52), (0.55, 0.28)):
        draw.ellipse([cx + dx * s - 0.045 * s, cy + dy * s - 0.045 * s,
                      cx + dx * s + 0.045 * s, cy + dy * s + 0.045 * s],
                     fill=(146, 64, 14))


def _icon_orange_fruit(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    cy += 0.03 * s * abs(math.sin(t * 2.8))
    r = 0.72 * s
    draw.ellipse([cx - r, cy - r + 0.12 * s, cx + r, cy + r + 0.12 * s],
                 fill=(249, 115, 22), outline=WHITE, width=3)
    for i in range(14):  # lỗ vỏ cam
        a = i * 2.399
        rr = r * (0.35 + 0.5 * ((i * 37) % 10) / 10)
        x, y = cx + rr * math.cos(a), cy + 0.12 * s + rr * math.sin(a)
        draw.ellipse([x - 0.03 * s, y - 0.03 * s, x + 0.03 * s, y + 0.03 * s],
                     fill=(234, 88, 12))
    draw.ellipse([cx - 0.48 * s, cy - 0.42 * s, cx - 0.10 * s, cy - 0.02 * s],
                 fill=(253, 186, 116))
    # Cuống + lá xanh.
    draw.line([(cx, cy - 0.58 * s), (cx + 0.05 * s, cy - 0.82 * s)],
              fill=(101, 163, 13), width=_w(s, 0.08))
    leaf = [(cx + 0.05 * s, cy - 0.80 * s), (cx + 0.55 * s, cy - 0.98 * s),
            (cx + 0.62 * s, cy - 0.66 * s), (cx + 0.28 * s, cy - 0.58 * s)]
    draw.polygon(leaf, fill=GREEN, outline=WHITE, width=2)
    draw.line([(cx + 0.08 * s, cy - 0.78 * s), (cx + 0.55 * s, cy - 0.88 * s)],
              fill=(22, 101, 52), width=_w(s, 0.04))


def _icon_molecule(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box); a = t * 0.7
    pts = [(cx, cy, 0.34, RED), (cx - 0.58*s*math.cos(a), cy - 0.42*s*math.sin(a)-0.25*s, 0.24, WHITE),
           (cx + 0.58*s*math.cos(a), cy + 0.42*s*math.sin(a)-0.25*s, 0.24, WHITE),
           (cx + 0.45*s*math.sin(a), cy + 0.58*s, 0.20, CYAN)]
    for x,y,_,_ in pts[1:]: draw.line([(cx,cy),(x,y)], fill=SLATE, width=_w(s,0.10))
    for x,y,r,col in pts:
        draw.ellipse([x-r*s,y-r*s,x+r*s,y+r*s], fill=col, outline=WHITE, width=3)
        draw.ellipse([x-r*s*0.45,y-r*s*0.55,x-r*s*0.05,y-r*s*0.15], fill=(255,255,255))

def _icon_galaxy(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    for arm in range(3):
        for k in range(26):
            f=k/25; ang=arm*2.09+f*3.6+t*0.25; r=(0.08+0.82*f)*s
            x=cx+r*math.cos(ang); y=cy+0.55*r*math.sin(ang); rad=(0.09-0.05*f)*s
            col=(253,224,71) if f<0.3 else (167,139,250) if f<0.7 else CYAN
            draw.ellipse([x-rad,y-rad*0.7,x+rad,y+rad*0.7], fill=col)
    draw.ellipse([cx-0.22*s,cy-0.16*s,cx+0.22*s,cy+0.16*s], fill=(254,249,195), outline=WHITE, width=3)

def _icon_nucleus(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    for i in range(14):
        a=i*2.399+t*0.3; r=0.48*s*((i*37)%10)/10+0.12*s
        x=cx+r*math.cos(a); y=cy+r*math.sin(a)*0.9; rad=0.20*s
        draw.ellipse([x-rad,y-rad,x+rad,y+rad], fill=RED if i%2 else CYAN, outline=WHITE, width=2)
    for tilt in (0.4,1.45,2.5):
        pts=[(cx+0.88*s*math.cos(tilt+u+t*0.8)*math.cos(tilt)-0.34*s*math.sin(tilt+u+t*0.8)*math.sin(tilt),
              cy+0.88*s*math.cos(tilt+u+t*0.8)*math.sin(tilt)+0.34*s*math.sin(tilt+u+t*0.8)*math.cos(tilt)) for u in [j*0.3 for j in range(22)]]
        draw.line(pts+[pts[0]], fill=GOLD, width=_w(s,0.035))

def _icon_protein(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box); pts=[]
    for k in range(30):
        f=k/29; x=cx+(f-0.5)*1.55*s; y=cy+0.48*s*math.sin(f*9+t*2)
        pts.append((x,y))
    draw.line(pts, fill=VIOLET, width=_w(s,0.16), joint="curve")
    for i,(x,y) in enumerate(pts[::3]):
        r=0.16*s; draw.ellipse([x-r,y-r,x+r,y+r], fill=(PINK,CYAN,GOLD,GREEN)[i%4], outline=WHITE, width=2)

def _icon_enzyme(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box); bob=0.05*s*math.sin(t*2.4)
    draw.pieslice([cx-0.78*s,cy-0.78*s+bob,cx+0.78*s,cy+0.78*s+bob],40,320,fill=GREEN,outline=WHITE,width=3)
    draw.polygon([(cx+0.15*s,cy+bob),(cx+0.85*s,cy-0.42*s+bob),(cx+0.85*s,cy+0.42*s+bob)],fill=(8,12,28))
    x=cx+0.52*s; y=cy+bob; r=0.24*s
    draw.ellipse([x-r,y-r,x+r,y+r],fill=GOLD,outline=WHITE,width=3)

def _icon_map(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box); wob=0.03*s*math.sin(t*1.8)
    pts=[(cx-0.85*s,cy-0.55*s+wob),(cx-0.3*s,cy-0.75*s),(cx+0.3*s,cy-0.5*s-wob),(cx+0.85*s,cy-0.7*s),(cx+0.85*s,cy+0.65*s),(cx+0.3*s,cy+0.45*s),(cx-0.3*s,cy+0.7*s),(cx-0.85*s,cy+0.5*s)]
    draw.polygon(pts,fill=(254,243,199),outline=WHITE,width=3)
    for fx in (-0.3,0.3): draw.line([(cx+fx*s,cy-0.65*s),(cx+fx*s,cy+0.55*s)],fill=(217,180,90),width=2)
    route=[(cx-0.6*s,cy+0.35*s),(cx-0.2*s,cy-0.05*s),(cx+0.25*s,cy+0.2*s),(cx+0.55*s,cy-0.3*s)]
    draw.line(route,fill=RED,width=_w(s,0.06),joint="curve")
    x,y=route[-1]; draw.ellipse([x-0.13*s,y-0.34*s,x+0.13*s,y-0.08*s],fill=RED,outline=WHITE,width=2)
    draw.polygon([(x-0.09*s,y-0.12*s),(x+0.09*s,y-0.12*s),(x,y+0.08*s)],fill=RED)

def _icon_clock(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box); r=0.82*s
    draw.ellipse([cx-r,cy-r,cx+r,cy+r],fill=(248,250,252),outline=GOLD,width=_w(s,0.10))
    for i in range(12):
        a=i*math.pi/6; draw.line([(cx+0.68*s*math.cos(a),cy+0.68*s*math.sin(a)),(cx+0.78*s*math.cos(a),cy+0.78*s*math.sin(a))],fill=SLATE,width=_w(s,0.04))
    for ang,length,col,w in ((t*0.5-1.57,0.45,SLATE,0.09),(t*2.0-1.57,0.65,SLATE,0.06),(t*6.0-1.57,0.72,RED,0.035)):
        draw.line([(cx,cy),(cx+length*s*math.cos(ang),cy+length*s*math.sin(ang))],fill=col,width=_w(s,w))
    draw.ellipse([cx-0.09*s,cy-0.09*s,cx+0.09*s,cy+0.09*s],fill=RED,outline=WHITE,width=2)

def _icon_computer(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    draw.rounded_rectangle([cx-0.85*s,cy-0.72*s,cx+0.85*s,cy+0.42*s],radius=int(0.08*s),fill=(15,23,42),outline=WHITE,width=3)
    draw.rectangle([cx-0.72*s,cy-0.59*s,cx+0.72*s,cy+0.29*s],fill=(14,116,144))
    for i in range(4):
        y=cy+(-0.42+0.18*i)*s; w=(0.45+0.12*math.sin(t*3+i))*s
        draw.rounded_rectangle([cx-0.58*s,y,cx-0.58*s+w,y+0.08*s],radius=3,fill=(125,211,252))
    draw.rectangle([cx-0.12*s,cy+0.42*s,cx+0.12*s,cy+0.68*s],fill=SLATE)
    draw.rounded_rectangle([cx-0.45*s,cy+0.68*s,cx+0.45*s,cy+0.82*s],radius=4,fill=SLATE,outline=WHITE,width=2)

def _icon_phone(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box); bob=0.03*s*math.sin(t*2.2)
    draw.rounded_rectangle([cx-0.42*s,cy-0.88*s+bob,cx+0.42*s,cy+0.88*s+bob],radius=int(0.14*s),fill=(15,23,42),outline=WHITE,width=3)
    draw.rounded_rectangle([cx-0.32*s,cy-0.68*s+bob,cx+0.32*s,cy+0.62*s+bob],radius=int(0.06*s),fill=(76,29,149))
    for i,col in enumerate((CYAN,GREEN,GOLD,PINK)):
        x=cx+(-0.18+0.36*(i%2))*s; y=cy+(-0.38+0.36*(i//2))*s+bob; r=0.11*s
        draw.rounded_rectangle([x-r,y-r,x+r,y+r],radius=4,fill=col)
    draw.ellipse([cx-0.05*s,cy+0.70*s+bob,cx+0.05*s,cy+0.80*s+bob],fill=WHITE)

def _icon_door(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box); open_f=0.5+0.5*math.sin(t*1.4)
    draw.rectangle([cx-0.55*s,cy-0.88*s,cx+0.55*s,cy+0.88*s],fill=(120,72,30),outline=WHITE,width=3)
    inset=0.42*s*open_f
    draw.polygon([(cx-0.45*s,cy-0.78*s),(cx+0.45*s-inset,cy-0.62*s),(cx+0.45*s-inset,cy+0.72*s),(cx-0.45*s,cy+0.78*s)],fill=(180,110,50),outline=(254,243,199),width=2)
    draw.rectangle([cx-0.32*s,cy-0.58*s,cx+0.18*s-inset*0.5,cy-0.05*s],outline=(254,243,199),width=3)
    draw.rectangle([cx-0.32*s,cy+0.15*s,cx+0.18*s-inset*0.5,cy+0.58*s],outline=(254,243,199),width=3)
    x=cx+0.32*s-inset; draw.ellipse([x-0.07*s,cy-0.07*s,x+0.07*s,cy+0.07*s],fill=GOLD,outline=WHITE,width=2)

def _icon_hexagon(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box); rot=t*0.35
    pts=[(cx+0.82*s*math.cos(rot+i*math.pi/3),cy+0.82*s*math.sin(rot+i*math.pi/3)) for i in range(6)]
    draw.polygon(pts,fill=(8,145,178),outline=WHITE,width=3)
    pts2=[(cx+0.5*s*math.cos(-rot+i*math.pi/3),cy+0.5*s*math.sin(-rot+i*math.pi/3)) for i in range(6)]
    draw.polygon(pts2,outline=GOLD,width=_w(s,0.05))
    draw.ellipse([cx-0.12*s,cy-0.12*s,cx+0.12*s,cy+0.12*s],fill=GOLD,outline=WHITE,width=2)


def _icon_engine(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # Thân máy + xi-lanh, piston lên xuống, bánh đà quay phải.
    draw.rounded_rectangle([cx-0.82*s,cy-0.05*s,cx+0.28*s,cy+0.72*s],radius=int(0.10*s),fill=(71,85,105),outline=WHITE,width=3)
    for i in range(3):
        y=cy+(0.12+0.20*i)*s
        draw.line([(cx-0.70*s,y),(cx+0.16*s,y)],fill=(148,163,184),width=_w(s,0.05))
    draw.rectangle([cx-0.62*s,cy-0.78*s,cx-0.02*s,cy-0.02*s],fill=(100,116,139),outline=WHITE,width=3)
    py=cy-0.42*s+0.20*s*math.sin(t*6.0)
    draw.rectangle([cx-0.56*s,py-0.10*s,cx-0.08*s,py+0.10*s],fill=GOLD,outline=WHITE,width=2)
    draw.line([(cx-0.32*s,py+0.10*s),(cx-0.32*s,cy+0.34*s)],fill=WHITE,width=_w(s,0.07))
    # tia lửa bu-gi nhấp nháy
    if math.sin(t*6.0) > 0.55:
        draw.line([(cx-0.32*s,cy-0.92*s),(cx-0.20*s,cy-0.72*s),(cx-0.38*s,cy-0.72*s)],fill=(253,224,71),width=_w(s,0.06))
    fx, fy, fr = cx+0.52*s, cy+0.30*s, 0.40*s
    draw.ellipse([fx-fr,fy-fr,fx+fr,fy+fr],fill=(30,41,59),outline=GOLD,width=_w(s,0.09))
    for i in range(4):
        a=t*3.2+i*math.pi/2
        draw.line([(fx,fy),(fx+fr*0.9*math.cos(a),fy+fr*0.9*math.sin(a))],fill=GOLD,width=_w(s,0.06))
    draw.ellipse([fx-0.10*s,fy-0.10*s,fx+0.10*s,fy+0.10*s],fill=WHITE,outline=SLATE,width=2)
    draw.line([(cx-0.32*s,cy+0.34*s),(fx,fy)],fill=WHITE,width=_w(s,0.05))

def _icon_ground(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # Lớp đất cắt ngang: cỏ trên, đất nâu, đá cuội dưới.
    draw.rectangle([cx-0.92*s,cy+0.02*s,cx+0.92*s,cy+0.78*s],fill=(120,72,30),outline=WHITE,width=3)
    draw.rectangle([cx-0.92*s,cy-0.10*s,cx+0.92*s,cy+0.10*s],fill=(22,163,74),outline=WHITE,width=2)
    for i in range(13):
        x=cx+(-0.84+0.14*i)*s; sway=0.10*s*math.sin(t*2.6+i*1.1)
        draw.line([(x,cy-0.06*s),(x+sway,cy-0.42*s)],fill=GREEN,width=_w(s,0.045))
        draw.line([(x+0.04*s,cy-0.06*s),(x+0.10*s+sway,cy-0.30*s)],fill=(134,239,172),width=_w(s,0.035))
    for i,(fx,fy,r) in enumerate(((-0.6,0.34,0.13),(-0.15,0.52,0.16),(0.35,0.32,0.12),(0.68,0.56,0.14),(0.05,0.24,0.09))):
        x,y=cx+fx*s,cy+fy*s
        draw.ellipse([x-r*s,y-r*0.7*s,x+r*s,y+r*0.7*s],fill=(148,163,184),outline=WHITE,width=2)
    # rễ cây nhỏ đâm xuống
    for fx in (-0.45,0.15,0.6):
        pts=[(cx+fx*s,cy+0.08*s),(cx+(fx+0.06)*s,cy+0.30*s),(cx+(fx-0.04)*s,cy+0.52*s)]
        draw.line(pts,fill=(217,180,90),width=_w(s,0.04),joint="curve")

def _icon_paper(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    flip=0.5+0.5*math.sin(t*1.8)
    # tờ giấy trắng, góc dưới-phải lật lên theo nhịp
    draw.polygon([(cx-0.58*s,cy-0.88*s),(cx+0.58*s,cy-0.88*s),(cx+0.58*s,cy+0.88*s),(cx-0.58*s,cy+0.88*s)],
                 fill=(248,250,252),outline=WHITE,width=3)
    for i in range(6):
        y=cy+(-0.58+0.20*i)*s; w=0.42*s if i<5 else 0.26*s
        draw.line([(cx-0.40*s,y),(cx-0.40*s+w,y)],fill=(148,163,184),width=_w(s,0.05))
    fold=0.34*s*flip
    draw.polygon([(cx+0.58*s-fold,cy+0.88*s),(cx+0.58*s,cy+0.88*s-fold),(cx+0.58*s-fold,cy+0.88*s-fold)],
                 fill=(203,213,225),outline=SLATE,width=2)
    draw.line([(cx+0.58*s-fold,cy+0.88*s),(cx+0.58*s,cy+0.88*s-fold)],fill=SLATE,width=_w(s,0.04))
    # bút chì gạch dòng cuối
    px=cx-0.40*s+0.42*s*((t*0.35)%1.0); py=cy+0.42*s
    draw.polygon([(px,py),(px+0.30*s,py-0.30*s),(px+0.42*s,py-0.18*s),(px+0.12*s,py+0.12*s)],fill=GOLD,outline=WHITE,width=2)

def _icon_building(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    draw.rectangle([cx-0.78*s,cy-0.30*s,cx-0.18*s,cy+0.88*s],fill=(51,65,85),outline=WHITE,width=3)
    draw.rectangle([cx-0.18*s,cy-0.88*s,cx+0.52*s,cy+0.88*s],fill=(71,85,105),outline=WHITE,width=3)
    draw.rectangle([cx+0.52*s,cy-0.05*s,cx+0.86*s,cy+0.88*s],fill=(51,65,85),outline=WHITE,width=3)
    draw.line([(cx+0.17*s,cy-0.88*s),(cx+0.17*s,cy-1.0*s)],fill=WHITE,width=_w(s,0.04))
    if math.sin(t*3.0)>0:
        draw.ellipse([cx+0.11*s,cy-1.04*s,cx+0.23*s,cy-0.92*s],fill=RED)
    # cửa sổ sáng tắt theo nhịp deterministic
    idx=0
    for bx,bw,top,rows,cols in ((-0.78,0.60,-0.30,4,2),(-0.18,0.70,-0.88,6,3),(0.52,0.34,-0.05,3,1)):
        for r in range(rows):
            for c in range(cols):
                idx+=1
                lit=math.sin(t*1.7+idx*2.39)>-0.15
                x=cx+(bx+0.10+c*(bw-0.18)/max(cols,1))*s; y=cy+(top+0.14+r*0.26)*s
                draw.rectangle([x,y,x+0.11*s,y+0.14*s],fill=(253,224,71) if lit else (30,41,59),outline=(148,163,184),width=1)
    draw.rectangle([cx+0.02*s,cy+0.55*s,cx+0.32*s,cy+0.88*s],fill=(14,116,144),outline=WHITE,width=2)

def _icon_atmosphere(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # hành tinh + các lớp khí quyển vòng quanh, mây trôi trên lớp ngoài
    for r,col,w in ((0.94,(56,189,248,90),0.05),(0.80,CYAN,0.04),(0.68,(125,211,252),0.035)):
        draw.ellipse([cx-r*s,cy-r*s,cx+r*s,cy+r*s],outline=col,width=_w(s,w))
    draw.ellipse([cx-0.52*s,cy-0.52*s,cx+0.52*s,cy+0.52*s],fill=(37,99,235),outline=WHITE,width=3)
    for fx,fy,rx,ry in ((-0.25,-0.18,0.24,0.16),(0.22,0.05,0.20,0.26),(-0.08,0.32,0.16,0.11)):
        draw.ellipse([cx+(fx-rx)*s,cy+(fy-ry)*s,cx+(fx+rx)*s,cy+(fy+ry)*s],fill=GREEN)
    for i in range(6):
        a=t*0.45+i*1.047; r=0.86*s
        x=cx+r*math.cos(a); y=cy+r*math.sin(a)
        draw.ellipse([x-0.16*s,y-0.08*s,x+0.16*s,y+0.08*s],fill=(241,245,249))
        draw.ellipse([x-0.09*s,y-0.14*s,x+0.09*s,y+0.04*s],fill=WHITE)
    # mũi tên gió xoáy lớp trong
    for i in range(3):
        a0=t*0.9+i*2.09
        pts=[(cx+0.62*s*math.cos(a0+u),cy+0.62*s*math.sin(a0+u)) for u in (0,0.25,0.5)]
        draw.line(pts,fill=GOLD,width=_w(s,0.045),joint="curve")

def _icon_metal_bar(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    # thanh kim loại nghiêng, vệt sáng quét dọc thân
    ang=-0.42; L,W=0.92*s,0.24*s
    ux,uy=math.cos(ang),math.sin(ang); vx,vy=-uy,ux
    pts=[(cx+ux*L+vx*W,cy+uy*L+vy*W),(cx+ux*L-vx*W,cy+uy*L-vy*W),
         (cx-ux*L-vx*W,cy-uy*L-vy*W),(cx-ux*L+vx*W,cy-uy*L+vy*W)]
    draw.polygon(pts,fill=(148,163,184),outline=WHITE,width=3)
    draw.line([(cx-ux*L*0.92+vx*W*0.45,cy-uy*L*0.92+vy*W*0.45),
               (cx+ux*L*0.92+vx*W*0.45,cy+uy*L*0.92+vy*W*0.45)],fill=(226,232,240),width=_w(s,0.06))
    f=((t*0.45)%1.0)*1.7-0.85
    gx,gy=cx+ux*L*f,cy+uy*L*f
    draw.line([(gx+vx*W,gy+vy*W),(gx-vx*W,gy-vy*W)],fill=(255,255,255),width=_w(s,0.10))
    for f2 in (-0.55,0.0,0.55):
        x,y=cx+ux*L*f2,cy+uy*L*f2
        draw.ellipse([x-0.055*s,y-0.055*s,x+0.055*s,y+0.055*s],fill=(71,85,105),outline=WHITE,width=2)
    # tia lửa mài ở đầu thanh
    ex,ey=cx+ux*L,cy+uy*L
    for i in range(5):
        a=ang-0.7+i*0.35+0.15*math.sin(t*9+i)
        r=(0.16+0.10*math.sin(t*7+i*2.1))*s
        draw.line([(ex,ey),(ex+r*math.cos(a),ey+r*math.sin(a))],fill=(251,146,60),width=_w(s,0.035))

def _icon_angle(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    vx, vy = cx-0.55*s, cy+0.55*s  # đỉnh góc
    # cung quét đo độ 20..110 độ rồi quay về, hai cạnh + dấu vuông khi ~90
    sweep=20+90*(0.5+0.5*math.sin(t*1.1))
    a1=math.radians(-8); a2=math.radians(-8-sweep)
    L=1.05*s
    p1=(vx+L*math.cos(a1),vy+L*math.sin(a1)); p2=(vx+L*math.cos(a2),vy+L*math.sin(a2))
    # vùng góc tô mờ
    pts=[(vx,vy)]+[(vx+0.62*s*math.cos(math.radians(-8-sweep*u/12)),
                     vy+0.62*s*math.sin(math.radians(-8-sweep*u/12))) for u in range(13)]
    draw.polygon(pts,fill=(8,145,178))
    draw.line([(vx,vy),p1],fill=WHITE,width=_w(s,0.08))
    draw.line([(vx,vy),p2],fill=GOLD,width=_w(s,0.08))
    arc=[(vx+0.62*s*math.cos(math.radians(-8-sweep*u/24)),
          vy+0.62*s*math.sin(math.radians(-8-sweep*u/24))) for u in range(25)]
    draw.line(arc,fill=CYAN,width=_w(s,0.05),joint="curve")
    if abs(sweep-90)<14:  # dấu góc vuông
        d=0.30*s; u1=(math.cos(a1),math.sin(a1)); u2=(math.cos(a2),math.sin(a2))
        draw.line([(vx+u1[0]*d,vy+u1[1]*d),(vx+(u1[0]+u2[0])*d,vy+(u1[1]+u2[1])*d),
                   (vx+u2[0]*d,vy+u2[1]*d)],fill=(253,224,71),width=_w(s,0.05))
    draw.ellipse([vx-0.09*s,vy-0.09*s,vx+0.09*s,vy+0.09*s],fill=RED,outline=WHITE,width=2)
    for p in (p1,p2):
        draw.ellipse([p[0]-0.07*s,p[1]-0.07*s,p[0]+0.07*s,p[1]+0.07*s],fill=WHITE,outline=SLATE,width=2)


def _icon_feather(draw, box, t, label=""):
    """Lông vũ trắng tách sợi: trục cong, sợi tơ dài mềm tách nhau có khe
    hở, gốc lông tơ xòe. Không mảng phiến đặc, không viền/gân lá."""
    cx, cy, s = _icon_frame(box)
    sway = 0.14 * math.sin(t * 2.6)
    ang = -1.02 + sway
    ux, uy = math.cos(ang), math.sin(ang)
    vx, vy = -uy, ux
    base = (cx - 0.95 * s * ux, cy - 0.95 * s * uy)
    tip = (cx + 1.02 * s * ux, cy + 1.02 * s * uy)
    bend = 0.20 * s
    def shaft(u):
        # Trục cong bậc hai, lệch ngang dần về ngọn.
        return (base[0] + (tip[0] - base[0]) * u + vx * bend * u * u,
                base[1] + (tip[1] - base[1]) * u + vy * bend * u * u)
    # Sợi tơ: mỗi sợi một đường cong riêng, độ dài bất đối xứng, khe hở
    # giữa các sợi (bỏ sợi theo nhịp) để không thành mảng lá đặc.
    for i in range(6, 74):
        if i % 7 == 3:
            continue  # khe hở tự nhiên giữa chùm sợi
        u = i / 76.0
        px, py = shaft(u)
        prof = math.sin(math.pi * min(1.0, 0.06 + u * 0.98)) ** 0.62
        flutter = 0.030 * s * math.sin(t * 6.0 + i * 0.85)
        for side, frac in ((1, 0.46), (-1, 0.34)):
            ln = frac * s * prof * (0.86 + 0.14 * math.sin(i * 2.7 + side))
            # Sợi cong về ngọn: điểm giữa lệch trục, đầu sợi rũ xuống.
            mx = px + side * vx * ln * 0.55 + ux * ln * 0.34
            my = py + side * vy * ln * 0.55 + uy * ln * 0.34
            ex = px + side * vx * (ln + flutter) + ux * ln * 0.78
            ey = py + side * vy * (ln + flutter) + uy * ln * 0.78 + 0.05 * s
            # Viền xanh xám đậm dưới lõi trắng: lông đọc rõ trên nền
            # trời sáng cả ở thumbnail (bản cũ trắng trên trắng mờ nhạt).
            draw.line([(px + 4, py + 5), (mx + 4, my + 5), (ex + 4, ey + 5)],
                      fill=(92, 128, 165), width=_w(s, 0.064))
            col = (255, 255, 255) if i % 3 else (232, 244, 255)
            draw.line([(px, py), (mx, my), (ex, ey)],
                      fill=col, width=_w(s, 0.050))
    # Gốc lông tơ xòe dài mềm quanh chân trục.
    for i in range(22):
        a = ang + math.pi + (i / 21.0 - 0.5) * 2.3 + 0.10 * math.sin(t * 3.4 + i)
        ln = (0.34 + 0.16 * abs(math.sin(i * 2.1))) * s
        mx = base[0] + math.cos(a) * ln * 0.55
        my = base[1] + math.sin(a) * ln * 0.55 - 0.04 * s
        ex = base[0] + math.cos(a) * ln
        ey = base[1] + math.sin(a) * ln + 0.07 * s
        draw.line([(base[0] + 3, base[1] + 4), (mx + 3, my + 4),
                   (ex + 3, ey + 4)], fill=(92, 128, 165),
                  width=_w(s, 0.064))
        draw.line([base, (mx, my), (ex, ey)], fill=(248, 252, 255),
                  width=_w(s, 0.050))
    # Trục lông cong nâu đậm, chân trục dài rõ.
    pts = [shaft(i / 28.0) for i in range(29)]
    draw.line([(x + 3, y + 4) for x, y in pts], fill=(71, 105, 140),
              width=_w(s, 0.082))
    draw.line(pts, fill=(146, 96, 48), width=_w(s, 0.066))
    draw.line([(base[0] - ux * 0.30 * s, base[1] - uy * 0.30 * s), base],
              fill=(120, 74, 32), width=_w(s, 0.095))

def _icon_hammer(draw, box, t, label=""):
    """Búa lớn đứng: đầu thép ngang, mặt đập trái, vuốt phải, cán gỗ."""
    cx, cy, s = _icon_frame(box)
    tilt = 0.06 * math.sin(t * 2.0)
    cx += tilt * s
    # Cán gỗ từ đầu búa xuống dưới.
    draw.polygon([(cx - 0.17 * s, cy - 0.45 * s), (cx + 0.17 * s, cy - 0.45 * s),
                  (cx + 0.22 * s, cy + 0.98 * s), (cx - 0.22 * s, cy + 0.98 * s)],
                 fill=(180, 110, 50), outline=(90, 50, 15), width=_w(s, 0.04))
    draw.line([(cx - 0.04 * s, cy - 0.40 * s), (cx - 0.05 * s, cy + 0.88 * s)],
              fill=(220, 160, 90), width=_w(s, 0.05))
    # Đầu búa thép ngang.
    hx0, hx1 = cx - 0.88 * s, cx + 0.42 * s
    hy0, hy1 = cy - 1.00 * s, cy - 0.34 * s
    draw.rectangle([hx0, hy0, hx1, hy1], fill=(100, 116, 139),
                   outline=(30, 41, 59), width=_w(s, 0.05))
    # Mặt đập sáng bên trái.
    draw.rectangle([hx0, hy0, hx0 + 0.16 * s, hy1], fill=(226, 232, 240),
                   outline=(30, 41, 59), width=_w(s, 0.04))
    # Vuốt nhổ đinh cong xuống bên phải, chẻ rãnh giữa.
    claw = [(hx1, hy0 + 0.04 * s), (cx + 0.82 * s, hy0 + 0.10 * s),
            (cx + 0.95 * s, cy - 0.42 * s), (cx + 0.80 * s, cy - 0.18 * s),
            (cx + 0.62 * s, cy - 0.48 * s), (hx1, hy1 - 0.06 * s)]
    draw.polygon(claw, fill=(100, 116, 139), outline=(30, 41, 59), width=_w(s, 0.05))
    draw.line([(cx + 0.86 * s, cy - 0.72 * s), (cx + 0.80 * s, cy - 0.30 * s)],
              fill=(30, 41, 59), width=_w(s, 0.05))
    # Bóng sáng quét trong đầu búa.
    f = ((t * 0.5) % 1.0)
    gx = hx0 + 0.14 * s + (hx1 - hx0 - 0.16 * s) * f
    draw.line([(gx, hy0 + 0.05 * s), (gx - 0.10 * s, hy1 - 0.05 * s)],
              fill=(255, 255, 255), width=_w(s, 0.07))


def _icon_iron_ball(draw, box, t, label=""):
    """Bi sắt lớn: cầu thép sẫm, điểm sáng, vệt sáng quét, bóng đổ."""
    cx, cy, s = _icon_frame(box)
    r = 0.82 * s
    # Bóng đổ dưới bi.
    draw.ellipse([cx - r * 0.85, cy + r * 0.78, cx + r * 0.85, cy + r * 1.02],
                 fill=(30, 41, 59))
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(51, 65, 85),
                 outline=(15, 23, 42), width=_w(s, 0.05))
    # Lớp sáng cầu: vòng cung sáng phía trên-trái.
    for i, (rr, col) in enumerate(((0.86, (71, 85, 105)), (0.66, (100, 116, 139)),
                                   (0.44, (148, 163, 184)))):
        draw.ellipse([cx - r * rr - r * 0.10, cy - r * rr - r * 0.14,
                      cx + r * rr - r * 0.10, cy + r * rr - r * 0.14],
                     fill=col)
    # Điểm sáng chính + vệt sáng quét theo t.
    hx, hy = cx - r * 0.38, cy - r * 0.42
    draw.ellipse([hx - r * 0.20, hy - r * 0.14, hx + r * 0.20, hy + r * 0.14],
                 fill=(255, 255, 255))
    f = ((t * 0.45) % 1.0) * 2.0 - 1.0
    draw.arc([cx - r * 0.92, cy - r * 0.92, cx + r * 0.92, cy + r * 0.92],
             120 + 40 * f, 190 + 40 * f, fill=(226, 232, 240), width=_w(s, 0.06))


def _icon_vacuum_chamber(draw, box, t, label=""):
    """Buồng chân không: chuông thủy tinh, đế thép, đồng hồ áp, ống hút."""
    cx, cy, s = _icon_frame(box)
    x0, x1 = cx - 0.68 * s, cx + 0.68 * s
    top, base_y = cy - 0.85 * s, cy + 0.55 * s
    # Chuông thủy tinh.
    draw.pieslice([x0, top, x1, top + 1.36 * s], 180, 360,
                  fill=(186, 230, 253), outline=(2, 132, 199), width=_w(s, 0.05))
    draw.rectangle([x0, top + 0.68 * s, x1, base_y], fill=(186, 230, 253),
                   outline=(2, 132, 199), width=_w(s, 0.05))
    # Vệt phản chiếu trên kính.
    draw.arc([x0 + 0.12 * s, top + 0.10 * s, x1 - 0.30 * s, base_y - 0.15 * s],
             100, 190, fill=(255, 255, 255), width=_w(s, 0.07))
    # Hai vật nhỏ trong buồng: lông vũ + bi (gợi thí nghiệm rơi).
    _icon_feather(draw, (int(cx - 0.55 * s), int(cy - 0.28 * s),
                         int(cx - 0.02 * s), int(cy + 0.48 * s)), t, label)
    _icon_iron_ball(draw, (int(cx + 0.08 * s), int(cy - 0.02 * s),
                           int(cx + 0.58 * s), int(cy + 0.48 * s)), t, label)
    # Đế thép + ống hút khí sang phải.
    draw.rectangle([cx - 0.85 * s, base_y, cx + 0.85 * s, base_y + 0.30 * s],
                   fill=(71, 85, 105), outline=(15, 23, 42), width=_w(s, 0.04))
    draw.line([(cx + 0.85 * s, base_y + 0.15 * s), (cx + 1.02 * s, base_y + 0.15 * s),
               (cx + 1.02 * s, cy + 0.95 * s)], fill=(2, 132, 199), width=_w(s, 0.09))
    # Đồng hồ áp suất trên đế, kim về vùng chân không theo t.
    gx, gy, gr = cx - 0.55 * s, base_y + 0.15 * s, 0.20 * s
    draw.ellipse([gx - gr, gy - gr, gx + gr, gy + gr], fill=(255, 255, 255),
                 outline=(15, 23, 42), width=_w(s, 0.04))
    needle = math.radians(200 - 70 * (0.5 + 0.5 * math.sin(t * 1.4)))
    draw.line([(gx, gy), (gx + gr * 0.8 * math.cos(needle),
                          gy + gr * 0.8 * math.sin(needle))],
              fill=(220, 38, 38), width=_w(s, 0.045))
    draw.ellipse([gx - 0.04 * s, gy - 0.04 * s, gx + 0.04 * s, gy + 0.04 * s],
                 fill=(15, 23, 42))


def _fish_body(draw, cx, cy, s, t, body, fin, goldfish=False):
    """Thân cá hướng trái, đuôi vẫy; goldfish đuôi xòe đôi + vây dài."""
    wag = 0.20 * s * math.sin(t * 4.2)
    dark = (146, 64, 14) if goldfish else (30, 110, 180)
    # Đuôi: goldfish hai thùy xòe mềm, cá thường một thùy tam giác.
    if goldfish:
        for side in (-1, 1):
            pts = [(cx + 0.38 * s, cy),
                   (cx + 0.98 * s, cy + side * 0.62 * s + wag),
                   (cx + 0.86 * s, cy + side * 0.16 * s + wag * 0.6),
                   (cx + 0.62 * s, cy + side * 0.30 * s)]
            draw.polygon(pts, fill=fin, outline=dark, width=max(2, int(s * 0.04)))
    else:
        draw.polygon([(cx + 0.40 * s, cy),
                      (cx + 0.95 * s, cy - 0.52 * s + wag),
                      (cx + 0.95 * s, cy + 0.52 * s + wag)],
                     fill=fin, outline=dark, width=max(2, int(s * 0.04)))
    # Vây lưng + vây bụng dài cho cá vàng.
    draw.polygon([(cx - 0.10 * s, cy - 0.40 * s), (cx + 0.34 * s, cy - 0.82 * s),
                  (cx + 0.42 * s, cy - 0.28 * s)],
                 fill=fin, outline=dark, width=max(2, int(s * 0.035)))
    if goldfish:
        draw.polygon([(cx - 0.05 * s, cy + 0.38 * s), (cx + 0.30 * s, cy + 0.86 * s),
                      (cx + 0.44 * s, cy + 0.30 * s)],
                     fill=fin, outline=dark, width=max(2, int(s * 0.035)))
    # Thân bầu, bụng sáng.
    draw.ellipse([cx - 0.95 * s, cy - 0.55 * s, cx + 0.58 * s, cy + 0.55 * s],
                 fill=body, outline=dark, width=max(2, int(s * 0.045)))
    draw.ellipse([cx - 0.78 * s, cy + 0.02 * s, cx + 0.30 * s, cy + 0.52 * s],
                 fill=(254, 215, 170) if goldfish else (186, 230, 253))
    # Vảy: cung chồng lớp.
    for fx in (-0.28, 0.02, 0.30):
        for fy in (-0.24, 0.08):
            px, py = cx + fx * s, cy + fy * s
            draw.arc([px - 0.20 * s, py - 0.20 * s, px + 0.20 * s, py + 0.20 * s],
                     300, 70, fill=dark, width=max(2, int(s * 0.035)))
    # Mang + vây ngực.
    draw.arc([cx - 0.72 * s, cy - 0.42 * s, cx - 0.18 * s, cy + 0.42 * s],
             290, 80, fill=dark, width=max(2, int(s * 0.045)))
    flap = 0.16 * s * math.sin(t * 5.2)
    draw.polygon([(cx - 0.30 * s, cy + 0.12 * s),
                  (cx + 0.08 * s, cy + 0.52 * s + flap),
                  (cx + 0.16 * s, cy + 0.10 * s)],
                 fill=fin, outline=dark, width=max(2, int(s * 0.035)))
    # Mắt lớn + miệng + má hồng (goldfish).
    ex, ey = cx - 0.60 * s, cy - 0.16 * s
    r = 0.15 * s
    draw.ellipse([ex - r, ey - r, ex + r, ey + r], fill=(255, 255, 255),
                 outline=dark, width=max(2, int(s * 0.035)))
    draw.ellipse([ex - 0.07 * s, ey - 0.07 * s, ex + 0.07 * s, ey + 0.07 * s],
                 fill=(15, 23, 42))
    draw.ellipse([ex - 0.05 * s, ey - 0.08 * s, ex, ey - 0.03 * s],
                 fill=(255, 255, 255))
    draw.arc([cx - 0.98 * s, cy - 0.02 * s, cx - 0.76 * s, cy + 0.24 * s],
             300, 90, fill=dark, width=max(2, int(s * 0.04)))
    if goldfish:
        draw.ellipse([cx - 0.62 * s, cy + 0.08 * s, cx - 0.34 * s, cy + 0.30 * s],
                     fill=(253, 164, 175))


def _icon_goldfish(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.05 * s * math.sin(t * 2.2)
    _fish_body(draw, cx, cy + bob, s * 0.96, t,
               (249, 115, 22), (253, 186, 116), goldfish=True)
    for i, (dx, dy) in enumerate(((-0.88, -0.62), (-0.66, -0.86))):
        rise = ((t * 0.35 + i * 0.4) % 1.0) * 0.18 * s
        px, py, r = cx + dx * s, cy + dy * s - rise, (0.07 + 0.03 * i) * s
        draw.ellipse([px - r, py - r, px + r, py + r],
                     outline=(56, 189, 248), width=max(2, int(s * 0.035)))


def _icon_fish(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    bob = 0.09 * s * math.sin(t * 3.4)
    _fish_body(draw, cx, cy + bob, s * 0.96, t,
               (80, 190, 245), (45, 150, 220), goldfish=False)
    for dx, dy in ((-0.88, -0.66), (-0.64, -0.88)):
        px, py, r = cx + dx * s, cy + dy * s, 0.08 * s
        draw.ellipse([px - r, py - r, px + r, py + r],
                     outline=CYAN, width=max(2, int(s * 0.035)))


def _icon_fishbowl(draw, box, t, label=""):
    """Bể cá tròn: miệng bể, nước, sỏi, rong và cá vàng rõ trong bể."""
    cx, cy, s = _icon_frame(box)
    # Nước + thân bể bầu.
    draw.ellipse([cx - 0.92 * s, cy - 0.78 * s, cx + 0.92 * s, cy + 1.02 * s],
                 fill=(186, 230, 253))
    draw.pieslice([cx - 0.92 * s, cy - 0.78 * s, cx + 0.92 * s, cy + 1.02 * s],
                  15, 165, fill=(125, 211, 252))
    draw.ellipse([cx - 0.92 * s, cy - 0.78 * s, cx + 0.92 * s, cy + 1.02 * s],
                 outline=(2, 132, 199), width=max(3, int(s * 0.055)))
    # Mặt nước + miệng bể.
    draw.ellipse([cx - 0.62 * s, cy - 0.86 * s, cx + 0.62 * s, cy - 0.52 * s],
                 fill=(186, 230, 253), outline=(2, 132, 199),
                 width=max(3, int(s * 0.05)))
    # Rong hai bên + sỏi đáy.
    for fx, hgt in ((-0.62, 0.85), (-0.44, 0.62), (0.58, 0.78), (0.72, 0.55)):
        pts = [(cx + fx * s + 0.07 * s * math.sin(t * 1.8 + k + fx * 5),
                cy + 0.82 * s - k * hgt * s / 4) for k in range(5)]
        draw.line(pts, fill=(22, 163, 74), width=max(3, int(s * 0.07)))
    for i in range(9):
        px = cx - 0.66 * s + i * 0.165 * s
        py = cy + 0.84 * s - (0.10 * s if i % 2 else 0)
        r = 0.11 * s
        draw.ellipse([px - r, py - r * 0.7, px + r, py + r * 0.7],
                     fill=((251, 191, 36), (244, 114, 182), (148, 163, 184))[i % 3],
                     outline=(71, 85, 105), width=2)
    # Cá vàng lớn trong bể + bong bóng.
    _fish_body(draw, cx - 0.04 * s, cy + 0.08 * s + 0.04 * s * math.sin(t * 2.2),
               s * 0.62, t, (249, 115, 22), (253, 186, 116), goldfish=True)
    for i in range(4):
        f = ((t * 0.30 + i * 0.27) % 1.0)
        px = cx - 0.52 * s + 0.10 * s * math.sin(t * 2 + i)
        py = cy + 0.45 * s - f * 0.95 * s
        r = (0.045 + 0.02 * (i % 2)) * s
        draw.ellipse([px - r, py - r, px + r, py + r],
                     outline=(224, 242, 254), width=max(2, int(s * 0.03)))
    # Vệt sáng kính + đế.
    draw.arc([cx - 0.80 * s, cy - 0.62 * s, cx + 0.30 * s, cy + 0.72 * s],
             105, 175, fill=(255, 255, 255), width=max(3, int(s * 0.06)))
    draw.rectangle([cx - 0.42 * s, cy + 0.94 * s, cx + 0.42 * s, cy + 1.04 * s],
                   fill=(71, 85, 105))


def _icon_brain(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    pulse = 1 + 0.02 * math.sin(t * 2.4)
    s = s * pulse
    for fx, fy, fr in ((-0.38, -0.30, 0.42), (0.05, -0.48, 0.46),
                       (0.45, -0.25, 0.40), (-0.48, 0.18, 0.40),
                       (0.0, 0.05, 0.50), (0.48, 0.22, 0.38),
                       (-0.15, 0.48, 0.38), (0.30, 0.52, 0.34)):
        px, py, r = cx + fx * s, cy + fy * s, fr * s
        draw.ellipse([px - r, py - r, px + r, py + r],
                     fill=(244, 160, 185), outline=(190, 80, 125),
                     width=max(2, int(s * 0.04)))
    draw.line([(cx, cy - 0.72 * s), (cx, cy + 0.72 * s)],
              fill=(190, 80, 125), width=max(3, int(s * 0.055)))
    for dx, dy in ((-0.38, -0.25), (0.35, -0.35), (-0.30, 0.35), (0.32, 0.30)):
        px, py = cx + dx * s, cy + dy * s
        draw.arc([px - 0.20 * s, py - 0.14 * s, px + 0.20 * s, py + 0.14 * s],
                 20, 300, fill=(190, 80, 125), width=max(2, int(s * 0.045)))
    # Cuống não.
    draw.polygon([(cx + 0.18 * s, cy + 0.72 * s), (cx + 0.42 * s, cy + 0.72 * s),
                  (cx + 0.36 * s, cy + 0.98 * s), (cx + 0.22 * s, cy + 0.98 * s)],
                 fill=(244, 160, 185), outline=(190, 80, 125), width=2)



def _icon_calendar(draw, box, t, label=""):
    """Lịch giấy chi tiết: bóng đổ, vòng kim loại, đầu navy, lưới ngày."""
    cx, cy, s = _icon_frame(box)
    x0, x1 = cx - 0.76 * s, cx + 0.76 * s
    y0, y1 = cy - 0.74 * s, cy + 0.90 * s
    # Bóng đổ mềm + hai lớp giấy sau.
    for off, col in ((0.13, (190, 198, 205)), (0.08, (214, 220, 224))):
        draw.rounded_rectangle([x0 + off*s, y0 + off*s, x1 + off*s, y1 + off*0.7*s],
                               radius=int(s*0.09), fill=col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=int(s*0.09),
                           fill=(253, 252, 248), outline=(120, 130, 140),
                           width=max(2, int(s*0.035)))
    # Đầu lịch gradient navy -> teal.
    for i in range(14):
        yy0 = y0 + 0.42*s*i/14; yy1 = y0 + 0.42*s*(i+1)/14 + 1
        c = tuple(int(a + (b-a)*i/13) for a, b in zip((23, 54, 84), (16, 94, 99)))
        draw.rectangle([x0+2, yy0, x1-2, yy1], fill=c)
    draw.rounded_rectangle([x0, y0, x1, y0+0.16*s], radius=int(s*0.09), fill=(23, 54, 84))
    # Chấm vàng trang trí đầu lịch + gạch mảnh.
    for i in range(5):
        px = cx - 0.48*s + i*0.24*s
        draw.ellipse([px-0.035*s, y0+0.20*s, px+0.035*s, y0+0.27*s], fill=(216, 178, 106))
    draw.line([(x0+0.14*s, y0+0.34*s), (x1-0.14*s, y0+0.34*s)], fill=(216, 178, 106), width=max(2, int(s*0.025)))
    # Vòng treo kim loại có highlight.
    for fx in (-0.48, 0.0, 0.48):
        px = cx + fx*s
        draw.line([(px, y0-0.22*s), (px, y0+0.14*s)], fill=(90, 102, 114), width=max(3, int(s*0.075)))
        draw.line([(px-0.02*s, y0-0.22*s), (px-0.02*s, y0+0.14*s)], fill=(205, 214, 220), width=max(1, int(s*0.025)))
        draw.ellipse([px-0.075*s, y0-0.30*s, px+0.075*s, y0-0.15*s], outline=(90, 102, 114), width=max(2, int(s*0.045)))
        draw.ellipse([px-0.045*s, y0+0.08*s, px+0.045*s, y0+0.17*s], fill=(253, 252, 248), outline=(120, 130, 140), width=2)
    # Hàng thứ + lưới ngày số chấm tinh tế.
    for i in range(7):
        px = x0 + (0.20 + i*0.185)*s
        draw.line([(px-0.045*s, y0+0.54*s), (px+0.045*s, y0+0.54*s)], fill=(150, 160, 168), width=max(2, int(s*0.03)))
    hot = int(t*0.8) % 28
    for i in range(28):
        col, row = i % 7, i // 7
        px = x0 + (0.20 + col*0.185)*s
        py = y0 + (0.74 + row*0.24)*s
        if i == hot:
            draw.ellipse([px-0.085*s, py-0.085*s, px+0.085*s, py+0.085*s], fill=(250, 226, 218))
            draw.ellipse([px-0.085*s, py-0.085*s, px+0.085*s, py+0.085*s], outline=(176, 58, 48), width=max(2, int(s*0.04)))
            draw.ellipse([px-0.025*s, py-0.025*s, px+0.025*s, py+0.025*s], fill=(176, 58, 48))
        else:
            draw.ellipse([px-0.028*s, py-0.028*s, px+0.028*s, py+0.028*s], fill=(168, 178, 186))
    # Góc trang lật có bóng gradient.
    draw.polygon([(x1-0.34*s, y1), (x1, y1-0.34*s), (x1, y1)], fill=(226, 234, 238))
    draw.polygon([(x1-0.34*s, y1), (x1, y1-0.34*s), (x1-0.10*s, y1-0.10*s)], fill=(244, 248, 250), outline=(150, 162, 170))



def _icon_birthday_cake(draw, box, t, label=""):
    """Bánh 3 tầng minh họa: gradient, kem chảy, berry bóng, nến glow."""
    cx, cy, s = _icon_frame(box)
    cy += math.sin(t*2.0)*0.015*s
    def shade(c, k):
        return tuple(max(0, min(255, int(v*k))) for v in c)
    def tier(half, top, bot, base, icing):
        # Thân gradient ngang: sáng trái, tối phải (ánh sáng nhất quán).
        steps = 24
        for i in range(steps):
            xa = cx-half*s + 2*half*s*i/steps
            xb = cx-half*s + 2*half*s*(i+1)/steps + 1
            k = 1.10 - 0.34*(i/(steps-1))
            draw.rectangle([xa, top, xb, bot], fill=shade(base, k))
        draw.rounded_rectangle([cx-half*s, top, cx+half*s, bot], radius=int(s*0.07),
                               outline=shade(base, 0.62), width=max(2, int(s*0.035)))
        # Mặt trên elip + kem chảy giọt mềm.
        draw.ellipse([cx-half*s, top-0.10*s, cx+half*s, top+0.10*s], fill=shade(icing, 1.04), outline=shade(icing, 0.78), width=2)
        n = 9
        for i in range(n):
            fx = -half + 2*half*(i+0.5)/n
            drip = (0.10 + 0.09*abs(math.sin(i*2.3))) * s
            px = cx + fx*s
            draw.ellipse([px-0.055*s, top-0.02*s, px+0.055*s, top+drip], fill=icing)
        # Sprinkle vàng mảnh.
        for i in range(10):
            px = cx + (-half+0.12 + (2*half-0.24)*((i*37)%10)/10)*s
            py = top + (bot-top)*(0.45+0.4*((i*53)%7)/7)
            draw.line([(px-0.035*s, py), (px+0.035*s, py-0.02*s)], fill=(216, 178, 106), width=max(2, int(s*0.025)))
    # Bóng + chân đĩa bánh.
    draw.ellipse([cx-0.88*s, cy+0.82*s, cx+0.88*s, cy+0.98*s], fill=(196, 205, 208))
    draw.polygon([(cx-0.10*s, cy+0.72*s), (cx+0.10*s, cy+0.72*s), (cx+0.30*s, cy+0.90*s), (cx-0.30*s, cy+0.90*s)], fill=(150, 160, 168))
    draw.ellipse([cx-0.96*s, cy+0.62*s, cx+0.96*s, cy+0.82*s], fill=(232, 238, 240), outline=(150, 162, 170), width=max(2, int(s*0.035)))
    draw.ellipse([cx-0.80*s, cy+0.65*s, cx+0.80*s, cy+0.78*s], fill=(248, 250, 250))
    tier(0.80, cy+0.30*s, cy+0.68*s, (176, 92, 96), (250, 240, 232))
    tier(0.62, cy-0.02*s, cy+0.34*s, (222, 196, 158), (253, 248, 240))
    tier(0.44, cy-0.32*s, cy+0.02*s, (120, 52, 62), (250, 240, 232))
    # Berry bóng có highlight + lá.
    for fx, fy in ((-0.34, -0.36), (0.0, -0.40), (0.34, -0.36), (-0.55, -0.06), (0.55, -0.06)):
        px, py = cx+fx*s, cy+fy*s
        draw.ellipse([px-0.075*s, py-0.075*s, px+0.075*s, py+0.075*s], fill=(150, 32, 48), outline=(96, 18, 32), width=2)
        draw.ellipse([px-0.035*s, py-0.045*s, px+0.005*s, py-0.01*s], fill=(255, 214, 218))
        draw.polygon([(px, py-0.07*s), (px+0.10*s, py-0.14*s), (px+0.03*s, py-0.04*s)], fill=(74, 116, 84))
    # Nến ngà sọc vàng, lửa glow flicker.
    for i, fx in enumerate((-0.26, 0.0, 0.26)):
        px = cx+fx*s
        for r, col in ((0.20, (252, 238, 205)), (0.14, (252, 228, 178))):
            draw.ellipse([px-r*s, cy-0.86*s, px+r*s, cy-0.50*s], fill=col)
        draw.rounded_rectangle([px-0.045*s, cy-0.62*s, px+0.045*s, cy-0.34*s], radius=int(s*0.025),
                               fill=(250, 246, 238), outline=(196, 178, 150), width=2)
        for k in range(3):
            yy = cy-(0.56-k*0.08)*s
            draw.line([(px-0.045*s, yy+0.03*s), (px+0.045*s, yy)], fill=(196, 150, 84), width=max(2, int(s*0.025)))
        flick = math.sin(t*9+i*2.1)*0.03*s
        fh = (0.24+0.04*math.sin(t*11+i*1.7))*s
        draw.polygon([(px-0.065*s, cy-0.62*s), (px+0.065*s, cy-0.62*s), (px+flick, cy-0.62*s-fh)], fill=(232, 126, 44))
        draw.ellipse([px-0.032*s, cy-0.74*s, px+0.032*s, cy-0.60*s], fill=(254, 230, 150))



def _icon_candle(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    for r, col in ((0.42, (252, 240, 214)), (0.30, (252, 230, 186))):
        draw.ellipse([cx-r*s, cy-0.92*s, cx+r*s, cy-0.18*s], fill=col)
    draw.ellipse([cx-0.46*s, cy+0.74*s, cx+0.46*s, cy+0.96*s], fill=(196, 205, 208))
    draw.rounded_rectangle([cx-0.27*s, cy-0.12*s, cx+0.27*s, cy+0.84*s], radius=int(s*0.07),
                           fill=(250, 246, 238), outline=(196, 178, 150), width=max(2, int(s*0.04)))
    for i in range(12):
        xa = cx-0.27*s + 0.54*s*i/12
        k = 1.05 - 0.22*i/11
        draw.rectangle([xa, cy-0.10*s, xa+0.05*s, cy+0.82*s],
                       fill=tuple(int(v*k) for v in (244, 236, 222)))
    for i in range(4):
        y = cy+0.04*s+i*0.20*s
        draw.line([(cx-0.27*s, y+0.10*s), (cx+0.27*s, y)], fill=(196, 150, 84), width=max(2, int(s*0.045)))
    draw.ellipse([cx-0.44*s, cy+0.72*s, cx+0.44*s, cy+0.94*s], fill=(232, 238, 240), outline=(150, 162, 170), width=3)
    flick = math.sin(t*9)*0.045*s
    draw.polygon([(cx-0.13*s, cy-0.16*s), (cx+0.13*s, cy-0.16*s), (cx+flick, cy-0.82*s)], fill=(232, 126, 44))
    draw.ellipse([cx-0.065*s, cy-0.40*s, cx+0.065*s, cy-0.14*s], fill=(254, 230, 150))
    draw.line([(cx, cy-0.16*s), (cx, cy-0.04*s)], fill=(80, 52, 30), width=max(2, int(s*0.04)))



def _icon_balloon(draw, box, t, label=""):
    cx, cy, s = _icon_frame(box)
    sway = math.sin(t*1.8)*0.08*s; bob = math.cos(t*1.5)*0.045*s
    cx += sway; cy += bob-0.10*s
    base = (168, 74, 84)
    # Gradient ngang bóng bay trưởng thành, không hồng kẹo.
    for i in range(20):
        fx = -0.60 + 1.20*i/20
        half_h = 0.62*math.sqrt(max(0.0, 1-(fx/0.62)**2))
        k = 1.16 - 0.42*(i/19)
        col = tuple(max(0, min(255, int(v*k))) for v in base)
        draw.rectangle([cx+fx*s, cy-0.20*s-half_h*s, cx+(fx+0.07)*s, cy-0.20*s+half_h*s], fill=col)
    draw.ellipse([cx-0.62*s, cy-0.84*s, cx+0.62*s, cy+0.44*s], outline=(110, 44, 54), width=max(2, int(s*0.04)))
    draw.ellipse([cx-0.44*s, cy-0.68*s, cx-0.14*s, cy-0.30*s], fill=(238, 196, 196))
    draw.ellipse([cx-0.38*s, cy-0.62*s, cx-0.22*s, cy-0.42*s], fill=(252, 238, 238))
    draw.polygon([(cx-0.09*s, cy+0.42*s), (cx+0.09*s, cy+0.42*s), (cx, cy+0.58*s)], fill=(110, 44, 54))
    pts = [(cx+math.sin(f*5+t*2.2)*0.12*s, cy+0.58*s+f*0.44*s) for f in (i/12 for i in range(13))]
    draw.line(pts, fill=(110, 104, 96), width=max(2, int(s*0.03)))


EXTRA_PICTOGRAM_DRAWERS: Dict[str, Callable] = {
    "fishbowl": _icon_fishbowl, "goldfish": _icon_goldfish,
    "calendar": _icon_calendar, "birthday_cake": _icon_birthday_cake,
    "candle": _icon_candle, "balloon": _icon_balloon, "brain": _icon_brain, "fish": _icon_fish,
    "feather": _icon_feather, "hammer": _icon_hammer,
    "iron_ball": _icon_iron_ball, "vacuum_chamber": _icon_vacuum_chamber,
    "engine": _icon_engine, "ground": _icon_ground, "paper": _icon_paper,
    "building": _icon_building, "atmosphere": _icon_atmosphere,
    "metal_bar": _icon_metal_bar, "angle": _icon_angle,
    "molecule": _icon_molecule, "galaxy": _icon_galaxy,
    "nucleus": _icon_nucleus, "protein": _icon_protein,
    "enzyme": _icon_enzyme, "map": _icon_map, "clock": _icon_clock,
    "computer": _icon_computer, "phone": _icon_phone, "door": _icon_door,
    "hexagon": _icon_hexagon,
    "guitar": _icon_guitar,
    "piano": _icon_piano,
    "drum": _icon_drum,
    "trumpet": _icon_trumpet,
    "trophy": _icon_trophy,
    "medal": _icon_medal,
    "dumbbell": _icon_dumbbell,
    "bicycle": _icon_bicycle,
    "doctor": _icon_doctor,
    "teacher": _icon_teacher,
    "farmer": _icon_farmer,
    "astronaut": _icon_astronaut,
    "bread": _icon_bread,
    "egg": _icon_egg,
    "milk": _icon_milk,
    "rice_bowl": _icon_rice_bowl,
    "banana": _icon_banana,
    "orange_fruit": _icon_orange_fruit,
    "gold_bar": _icon_gold_bar,
    "coal": _icon_coal,
    "oil_barrel": _icon_oil_barrel,
    "cat": _icon_cat,
    "dog": _icon_dog,
    "satellite": _icon_satellite,
    "airplane": _icon_airplane,
    "car": _icon_car,
    "train": _icon_train,
    "ship": _icon_ship,
    "seed": _icon_seed,
    "mushroom": _icon_mushroom,
    "mirror": _icon_mirror,
    "wheel": _icon_wheel,
    "ball": _icon_ball,
    "magnet": _icon_magnet,
    "nail": _icon_nail,
    "spring": _icon_spring,
    "pendulum": _icon_pendulum,
    "lens": _icon_lens,
    "battery": _icon_battery,
    "test_tube": _icon_test_tube,
    "flask": _icon_flask,
    "crystal": _icon_crystal,
    "cell": _icon_cell,
    "dna": _icon_dna,
    "virus": _icon_virus,
    "bird": _icon_bird,
    "bee": _icon_bee,
    "butterfly": _icon_butterfly,
    "apple": _icon_apple,
    "dice": _icon_dice,
    "coin": _icon_coin,
    "triangle": _icon_triangle,
    "circle_shape": _icon_circle_shape,
    "square_shape": _icon_square_shape,
    "mountain": _icon_mountain,
    "river": _icon_river,
    "sea": _icon_sea,
    "robot": _icon_robot,
    "key": _icon_key,
    "lock": _icon_lock,
}

EXTRA_PICTOGRAM_CATALOG = frozenset(EXTRA_PICTOGRAM_DRAWERS)


def draw_extra_pictogram(draw, icon: str, box: Box, t: float = 0.0,
                         label: str = "") -> bool:
    """Vẽ pictogram mở rộng vào box; False nếu icon không thuộc module."""
    fn = EXTRA_PICTOGRAM_DRAWERS.get(str(icon or ""))
    if fn is None:
        return False
    fn(draw, box, float(t), label)
    return True
