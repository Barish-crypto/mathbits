"""Scene-graph layout engine + renderer (M8.11 phần B).

Thuần PIL + math + random(seed): nhận ``mechanism.graph`` do TS sinh ra
(contract ``scene-graph.v1``) và vẽ thành một stage hình động deterministic.

Contract:
    graph = {
        "version": "scene-graph.v1",
        "seed": int,
        "nodes": [{"id", "kind", "label", "role"?,
                   "state"?: {"temperature", "level", "ratio", "value", "tone"},
                   "values"?: [numbers]}],
        "edges": [{"from", "to", "relation", "label"?}],
    }

Kinds: container, liquid, solid_block, particle_field, node_link,
layer_stack, bar_compare, number_line, grid_cells, arrow_flow, thermometer,
balance, wave, orbit, timeline_steps, tree_nodes, concept_node.
Relations: inside, above, below, beside, flows_to, connects, contrasts,
causes.

API:
    layout_graph(nodes, edges, box) -> {id: (x0, y0, x1, y1)}
    draw_scene_graph(draw, box, t, t_norm, fonts, graph, title, ...)
        -> False khi graph rỗng/hỏng (dispatch fallback primitive cũ,
           chưa vẽ gì lên khung), ngược lại list[str] warnings
           (rỗng nếu sạch; kind lạ vẽ concept_node + warning).
    is_valid_graph(graph) -> bool

Nhãn đi qua callback ``draw_label`` của renderer chính
(``_draw_anchored_label``) để chống chồng nhãn toàn stage, và chữ qua
callback ``clean_text`` để lọc meta. Không callback thì dùng bản nội bộ.
Màu ngữ nghĩa theo ``state.tone``: hot cam, cold xanh, positive xanh lá,
negative đỏ, accent vàng, neutral xám-xanh. Không có thanh cam generic:
mọi kind vẽ đúng hình của nó, kind lạ thành thẻ khái niệm.
"""
from __future__ import annotations

import math
import random
import zlib
from typing import Any, Callable, Dict, List, Optional, Tuple

from PIL import Image, ImageDraw

Box = Tuple[int, int, int, int]
Color = Tuple[int, int, int]

GRAPH_VERSION = "scene-graph.v1"
MAX_NODES = 12
MAX_EDGES = 24

NODE_KINDS = frozenset({
    "container", "liquid", "solid_block", "particle_field", "node_link",
    "layer_stack", "bar_compare", "number_line", "grid_cells", "arrow_flow",
    "thermometer", "balance", "wave", "orbit", "timeline_steps",
    "tree_nodes", "concept_node",
})
RELATIONS = frozenset({
    "inside", "above", "below", "beside",
    "flows_to", "connects", "contrasts", "causes",
})

WHITE: Color = (241, 245, 249)
SLATE: Color = (100, 116, 139)
SLATE_DARK: Color = (51, 65, 85)
PANEL_FILL = (8, 12, 28, 208)  # bán trong suốt: tương phản trên ảnh asset
PANEL_OUTLINE: Color = (56, 78, 110)
GOLD: Color = (250, 204, 21)
CYAN: Color = (56, 189, 248)
GREEN: Color = (52, 211, 153)
RED: Color = (248, 113, 113)
VIOLET: Color = (167, 139, 250)
PINK: Color = (244, 114, 182)

TONE_COLORS: Dict[str, Color] = {
    "hot": (251, 113, 60),
    "cold": (56, 189, 248),
    "positive": (52, 211, 153),
    "negative": (248, 113, 113),
    "accent": (250, 204, 21),
    "neutral": (148, 163, 184),
}

_KIND_DEFAULT_COLOR: Dict[str, Color] = {
    "container": CYAN,
    "liquid": (59, 130, 246),
    "solid_block": (186, 230, 253),
    "particle_field": CYAN,
    "node_link": VIOLET,
    "layer_stack": CYAN,
    "bar_compare": CYAN,
    "number_line": GOLD,
    "grid_cells": CYAN,
    "arrow_flow": GREEN,
    "thermometer": RED,
    "balance": GOLD,
    "wave": CYAN,
    "orbit": VIOLET,
    "timeline_steps": GREEN,
    "tree_nodes": GREEN,
    "concept_node": GOLD,
}

# Trọng số cột/hàng khi chia lưới: nhiệt kế hẹp, thanh/sóng cần rộng, cốc cao.
_KIND_WEIGHT: Dict[str, Tuple[float, float]] = {
    "container": (1.2, 1.35),
    "liquid": (1.05, 1.1),
    "solid_block": (1.0, 0.95),
    "particle_field": (1.1, 1.0),
    "node_link": (1.1, 1.0),
    "layer_stack": (1.0, 0.95),
    "bar_compare": (1.3, 0.78),
    "number_line": (1.3, 0.62),
    "grid_cells": (1.0, 0.95),
    "arrow_flow": (1.15, 0.72),
    "thermometer": (0.52, 1.2),
    "balance": (1.2, 0.92),
    "wave": (1.3, 0.82),
    "orbit": (1.0, 1.0),
    "timeline_steps": (1.3, 0.68),
    "tree_nodes": (1.1, 1.0),
    "concept_node": (0.95, 0.82),
}

# Kind rộng: chuỗi flows_to/causes chứa kind này xếp dọc thay vì ngang.
_WIDE_KINDS = frozenset({
    "wave", "bar_compare", "number_line", "timeline_steps", "layer_stack",
})

# Thứ tự vẽ node: cha/nền trước, vật nổi + nhiệt kế sau cùng.
_DRAW_ORDER: Dict[str, int] = {
    "container": 0, "liquid": 1, "particle_field": 2, "layer_stack": 3,
    "grid_cells": 3, "node_link": 4, "wave": 4, "orbit": 4,
    "bar_compare": 5, "number_line": 5, "timeline_steps": 5,
    "tree_nodes": 5, "balance": 5, "arrow_flow": 5, "concept_node": 6,
    "solid_block": 7, "thermometer": 8,
}


# ---------------------------------------------------------------------------
# Helpers số/màu
# ---------------------------------------------------------------------------

def _clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, float(v)))


def _lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * _clamp(t)


def _lerp_rgb(c1: Color, c2: Color, t: float) -> Color:
    t = _clamp(t)
    return (
        int(c1[0] + (c2[0] - c1[0]) * t),
        int(c1[1] + (c2[1] - c1[1]) * t),
        int(c1[2] + (c2[2] - c1[2]) * t),
    )


def _shade(c: Color, f: float) -> Color:
    """f<1 tối đi, f>1 sáng lên (kẹp 0..255)."""
    return tuple(max(0, min(255, int(v * f))) for v in c)  # type: ignore[return-value]


def _ease_out(t: float) -> float:
    t = _clamp(t)
    return 1.0 - (1.0 - t) ** 3


def _ease_inout(t: float) -> float:
    t = _clamp(t)
    return 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2


def _fmt_num(v: float, decimals: Optional[int] = None) -> str:
    """Số kiểu Việt: 0,92 · 80 · 1,5 (không tự sinh số, chỉ định dạng).

    ``decimals`` cố định số thập phân cho cả nhóm so sánh: 0,917 đi cùng
    1,000 (không rút thành 0,92 / 1 làm mất độ chính xác của dữ liệu).
    """
    if decimals is not None:
        return f"{v:.{decimals}f}".replace(".", ",")
    if abs(v - round(v)) < 1e-9:
        return str(int(round(v)))
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return s.replace(".", ",")


def _group_decimals(values: List[float]) -> int:
    """Số thập phân chung của nhóm: giá trị cần nhiều nhất quyết định.

    Bỏ 0 thừa từng giá trị trước (0,920 -> 2), rồi cả nhóm cùng số thập
    phân đó (0,917 + 1 -> 3: "0,917" / "1,000"). Tối đa 4.
    """
    needed = 0
    for v in values:
        for d in range(5):
            if abs(round(v, d) - v) < 1e-9:
                needed = max(needed, d)
                break
        else:
            needed = max(needed, 4)
    return needed


def _stable_seed(seed: int, node_id: str) -> int:
    return (int(seed) * 1_000_003) ^ zlib.crc32(str(node_id).encode("utf-8"))


def _num(v: Any) -> Optional[float]:
    if isinstance(v, bool):
        return None
    try:
        f = float(v)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def _frac(v: Optional[float], default: float) -> float:
    """Chuẩn hoá tỉ lệ: 0..1 giữ nguyên, 1< v <=100 hiểu là phần trăm."""
    if v is None:
        return default
    if v > 1.0:
        v = v / 100.0 if v <= 100.0 else 1.0
    return _clamp(v)


def _state(node: Dict[str, Any]) -> Dict[str, Any]:
    st = node.get("state")
    return st if isinstance(st, dict) else {}


def _tone_color(node: Dict[str, Any]) -> Color:
    tone = str(_state(node).get("tone") or "").strip().lower()
    if tone in TONE_COLORS:
        return TONE_COLORS[tone]
    return _KIND_DEFAULT_COLOR.get(str(node.get("kind")), GOLD)


def _temp_frac(node: Dict[str, Any]) -> float:
    """temperature 80 -> 0.8 (°C/100), 0.8 -> 0.8; thiếu thì ratio/level."""
    st = _state(node)
    temp = _num(st.get("temperature"))
    if temp is not None:
        return _clamp(temp / 100.0) if temp > 1.5 else _clamp(temp)
    for key in ("ratio", "level", "value"):
        v = _num(st.get(key))
        if v is not None:
            return _frac(v, 0.5)
    return 0.5


def _explicit_temp_frac(node: Dict[str, Any]) -> Optional[float]:
    """Chỉ temperature khai thật; level/ratio không được suy thành nóng/lạnh."""
    temp = _num(_state(node).get("temperature"))
    if temp is None:
        return None
    return _clamp(temp / 100.0) if temp > 1.5 else _clamp(temp)


def _level_frac(node: Dict[str, Any], default: float = 0.7) -> float:
    st = _state(node)
    for key in ("level", "ratio"):
        v = _num(st.get(key))
        if v is not None:
            return _frac(v, default)
    return default


# ---------------------------------------------------------------------------
# Chuẩn hoá graph
# ---------------------------------------------------------------------------

def _normalize_graph(
    graph: Any,
) -> Optional[Tuple[List[Dict[str, Any]], List[Dict[str, Any]], int, List[str]]]:
    """Trả (nodes, edges, seed, warnings) hoặc None nếu graph hỏng/rỗng."""
    if not isinstance(graph, dict):
        return None
    version = graph.get("version")
    if version is not None and str(version) != GRAPH_VERSION:
        return None
    raw_nodes = graph.get("nodes")
    if not isinstance(raw_nodes, list) or not raw_nodes:
        return None
    warnings: List[str] = []
    nodes: List[Dict[str, Any]] = []
    seen_ids = set()
    for i, raw in enumerate(raw_nodes):
        if not isinstance(raw, dict):
            warnings.append(f"scene-graph node #{i} không phải object: bỏ qua")
            continue
        nid = str(raw.get("id") or f"node{i}").strip() or f"node{i}"
        if nid in seen_ids:
            warnings.append(f"scene-graph node id trùng '{nid}': bỏ qua bản sau")
            continue
        seen_ids.add(nid)
        kind = str(raw.get("kind") or "").strip()
        if kind not in NODE_KINDS:
            warnings.append(
                f"scene-graph node '{nid}' kind lạ '{kind or '(trống)'}': vẽ concept_node"
            )
            kind = "concept_node"
        values = []
        if isinstance(raw.get("values"), list):
            values = [v for v in (_num(x) for x in raw["values"]) if v is not None][:12]
        nodes.append({
            "id": nid,
            "kind": kind,
            "label": str(raw.get("label") or ""),
            "role": str(raw.get("role") or ""),
            "state": raw.get("state") if isinstance(raw.get("state"), dict) else {},
            "values": values,
        })
        if len(nodes) >= MAX_NODES:
            if len(raw_nodes) > MAX_NODES:
                warnings.append(f"scene-graph quá {MAX_NODES} node: cắt bớt để đọc được")
            break
    if not nodes:
        return None
    ids = {n["id"] for n in nodes}
    edges: List[Dict[str, Any]] = []
    raw_edges = graph.get("edges")
    if isinstance(raw_edges, list):
        for raw in raw_edges[:MAX_EDGES]:
            if not isinstance(raw, dict):
                continue
            frm, to = str(raw.get("from") or ""), str(raw.get("to") or "")
            rel = str(raw.get("relation") or "").strip()
            if frm not in ids or to not in ids or frm == to:
                warnings.append(
                    f"scene-graph edge '{frm}'->'{to}' không có node đích: bỏ qua"
                )
                continue
            if rel not in RELATIONS:
                warnings.append(
                    f"scene-graph relation lạ '{rel}' ({frm}->{to}): vẽ như connects"
                )
                rel = "connects"
            edges.append({
                "from": frm, "to": to, "relation": rel,
                "label": str(raw.get("label") or ""),
            })
    seed = _num(graph.get("seed"))
    return nodes, edges, int(seed) if seed is not None else 0, warnings


def is_valid_graph(graph: Any) -> bool:
    """Graph dùng được làm đường chính không (nodes không rỗng, đúng version)."""
    return _normalize_graph(graph) is not None


def _parent_map(
    nodes: List[Dict[str, Any]], edges: List[Dict[str, Any]]
) -> Dict[str, str]:
    """child_id -> parent_id từ edge inside.

    Quy ước from inside to; riêng container luôn là cha bất kể chiều khai
    (liquid/solid/thermometer trong cốc/bể) để chịu được cả hai cách sinh.
    """
    by_id = {n["id"]: n for n in nodes}
    parent: Dict[str, str] = {}
    for e in edges:
        if e["relation"] != "inside":
            continue
        frm, to = e["from"], e["to"]
        if by_id[frm]["kind"] == "container" and by_id[to]["kind"] != "container":
            child, par = to, frm
        else:
            child, par = frm, to
        if child in parent or child == par:
            continue
        # Chống vòng: par không được là con cháu của child.
        cur, cycle = par, False
        while cur in parent:
            cur = parent[cur]
            if cur == child:
                cycle = True
                break
        if not cycle:
            parent[child] = par
    return parent


# ---------------------------------------------------------------------------
# Layout engine
# ---------------------------------------------------------------------------

def layout_graph(
    nodes: List[Dict[str, Any]],
    edges: List[Dict[str, Any]],
    box: Box,
) -> Dict[str, Box]:
    """Đặt node vào ``box`` theo quan hệ; chừa dải tiêu đề trên + nhãn dưới.

    - contrasts/beside: hai cột cạnh nhau.
    - inside: node con nằm trong hộp cha (liquid đáy bể, solid cắt mặt
      nước, thermometer dải phải, còn lại lưới trong cha).
    - above/below: xếp dọc đúng thứ tự.
    - flows_to/causes/connects: chuỗi theo thứ tự topo đơn giản (BFS quan
      hệ), ngang khi <=3 node hẹp, dọc khi nhiều node/kind rộng.
    - Không quan hệ: lưới co giãn theo số node.
    Trả {id: (x0,y0,x1,y1)}; hộp node cấp cao nhất không chồng nhau.
    """
    norm = _normalize_graph({"version": GRAPH_VERSION, "nodes": nodes, "edges": edges})
    if norm is None:
        return {}
    nnodes, nedges, _seed, _warn = norm
    return _layout_normalized(nnodes, nedges, box)


def _layout_normalized(
    nodes: List[Dict[str, Any]], edges: List[Dict[str, Any]], box: Box
) -> Dict[str, Box]:
    x0, y0, x1, y1 = (int(v) for v in box)
    w, h = max(80, x1 - x0), max(80, y1 - y0)
    parent = _parent_map(nodes, edges)
    children: Dict[str, List[str]] = {}
    for child, par in parent.items():
        children.setdefault(par, []).append(child)
    by_id = {n["id"]: n for n in nodes}
    # Giữ thứ tự khai báo cho con trong cha.
    order = {n["id"]: i for i, n in enumerate(nodes)}
    for lst in children.values():
        lst.sort(key=lambda nid: order[nid])
    top = [n for n in nodes if n["id"] not in parent]

    coords = _grid_coords(top, edges)
    cols = max(c for c, _r in coords.values()) + 1
    rows = max(r for _c, r in coords.values()) + 1

    title_h = 84 if h >= 520 else (64 if h >= 340 else 48)
    pad_x = 30 if w >= 520 else 18
    content = (x0 + pad_x, y0 + title_h, x1 - pad_x, y1 - 20)
    cw, ch = content[2] - content[0], content[3] - content[1]
    gap_x = 64 if cols > 1 else 0
    gap_y = 26 if rows > 1 else 0

    col_w = [0.0] * cols
    row_w = [0.0] * rows
    col_kinds: List[set] = [set() for _ in range(cols)]
    row_kinds: List[set] = [set() for _ in range(rows)]
    for n in top:
        c, r = coords[n["id"]]
        kw, kh = _KIND_WEIGHT.get(n["kind"], (1.0, 1.0))
        col_w[c] = max(col_w[c], kw)
        row_w[r] = max(row_w[r], kh)
        col_kinds[c].add(n["kind"])
        row_kinds[r].add(n["kind"])
    # Hàng chỉ có mũi tên/thẻ khái niệm: cap chiều cao hàng (node 110 +
    # dải nhãn), phần thừa dồn cho hàng nội dung thay vì phình mũi tên.
    # Cột chỉ có nhiệt kế: cap bề rộng, cốc bên cạnh được rộng hơn.
    row_caps: List[Optional[int]] = []
    for kinds in row_kinds:
        if kinds <= {"arrow_flow", "concept_node"}:
            row_caps.append(190 if "arrow_flow" in kinds else 126)
        else:
            row_caps.append(None)
    col_caps: List[Optional[int]] = [
        150 if kinds == {"thermometer"} else None for kinds in col_kinds
    ]
    col_px = _weighted_spans(content[0], cw, col_w, gap_x, col_caps)
    row_px = _weighted_spans(content[1], ch, row_w, gap_y, row_caps)

    boxes: Dict[str, Box] = {}
    for n in top:
        c, r = coords[n["id"]]
        cell = (col_px[c][0], row_px[r][0], col_px[c][1], row_px[r][1])
        boxes[n["id"]] = _node_box_in_cell(n, cell)
    for n in top:
        _place_children(n["id"], boxes, children, by_id)
    return boxes


def _weighted_spans(
    start: int, total: int, weights: List[float], gap: int,
    caps: Optional[List[Optional[int]]] = None,
) -> List[Tuple[int, int]]:
    """Chia ``total`` theo trọng số; span có cap bị kẹp, phần thừa chia lại
    cho các span còn lại. Mọi span đều cap thì khối căn giữa."""
    n = len(weights)
    avail = max(n * 40, total - gap * (n - 1))
    caps = caps or [None] * n
    sizes = [0] * n
    fixed = [False] * n
    while True:
        free = [i for i in range(n) if not fixed[i]]
        if not free:
            break
        remain = avail - sum(sizes[i] for i in range(n) if fixed[i])
        wsum = sum(weights[i] for i in free) or 1.0
        over = [
            i for i in free
            if caps[i] is not None and remain * weights[i] / wsum > caps[i]  # type: ignore[operator]
        ]
        if not over:
            for i in free:
                sizes[i] = int(remain * weights[i] / wsum)
            sizes[free[-1]] += remain - sum(sizes[i] for i in free)
            break
        for i in over:
            sizes[i] = int(caps[i])  # type: ignore[arg-type]
            fixed[i] = True
    used = sum(sizes) + gap * (n - 1)
    cur = start + (max(0, (total - used) // 2) if all(fixed) else 0)
    spans = []
    for size in sizes:
        spans.append((cur, cur + size))
        cur += size + gap
    return spans


def _node_box_in_cell(node: Dict[str, Any], cell: Box) -> Box:
    cx0, cy0, cx1, cy1 = cell
    cell_w, cell_h = cx1 - cx0, cy1 - cy0
    # Chừa dải nhãn dưới node (nhãn neo qua _draw_anchored_label).
    label_reserve = int(min(78, max(52, cell_h * 0.30))) if cell_h > 170 else int(cell_h * 0.34)
    kind = node["kind"]
    if kind == "concept_node":
        label_reserve = min(label_reserve, 16)  # nhãn nằm trong thẻ
    elif kind == "thermometer":
        # Nhãn dài 2 dòng: chừa đủ để pill nằm trọn trong stage.
        label_reserve = max(label_reserve, 96) if cell_h > 300 else label_reserve
    node_h = max(60, cell_h - label_reserve)
    node_w = cell_w
    if kind == "thermometer":
        node_w = int(min(cell_w, 92))
        node_h = int(min(node_h, 340))
    elif kind == "orbit":
        side = min(cell_w, node_h)
        node_w = node_h = side
    elif kind == "container":
        node_w = int(min(cell_w, max(230, node_h * 1.3)))
        node_h = int(min(node_h, max(400, cell_w * 1.62)))
    elif kind == "concept_node":
        # Thẻ khái niệm là nhãn, không phải sân khấu: cap 110px cao.
        node_h = int(min(node_h, 110))
        node_w = int(min(cell_w, 660))
    elif kind == "arrow_flow":
        # Mũi tên chỉ hướng: cap 110px cao / 560px rộng, không chiếm khung.
        node_h = int(min(node_h, 110))
        node_w = int(min(cell_w, 560))
    elif kind in ("number_line", "timeline_steps"):
        node_h = int(min(node_h, max(170, cell_w * 0.52)))
    elif kind == "wave":
        node_h = int(min(node_h, max(200, cell_w * 0.62)))
    nx0 = cx0 + (cell_w - node_w) // 2
    slack = cell_h - label_reserve - node_h
    if kind in ("arrow_flow", "concept_node") and slack > 48:
        # Node bị cap trong ô cao (đứng một mình/chung hàng cao): căn giữa
        # khối node+nhãn thay vì dính đáy, tránh khoảng trống lệch hẳn.
        ny0 = cy0 + slack // 2
    else:
        # Đáy node sát dải nhãn dưới ô: nhãn luôn ngay dưới node.
        ny0 = cy0 + max(0, slack)
    return (nx0, ny0, nx0 + node_w, ny0 + node_h)


def _grid_coords(
    top: List[Dict[str, Any]], edges: List[Dict[str, Any]]
) -> Dict[str, Tuple[int, int]]:
    """Gán (col,row) cho node cấp cao nhất bằng BFS theo quan hệ.

    Đây là topo đơn giản: node đầu chuỗi đặt trước, node sau đặt theo
    offset của quan hệ; ô đích bị chiếm thì tìm ô trống gần nhất.
    Node rời rạc lấp lưới co giãn theo số node.
    """
    top_ids = {n["id"] for n in top}
    n_top = len(top)
    wide = any(n["kind"] in _WIDE_KINDS for n in top)
    flow_off = (0, 1) if (wide or n_top > 3) else (1, 0)

    def offset(rel: str) -> Optional[Tuple[int, int]]:
        # Offset của node đích (to) so với node nguồn (from).
        if rel in ("contrasts", "beside"):
            return (1, 0)
        if rel == "above":      # from ở trên to
            return (0, 1)
        if rel == "below":      # from ở dưới to
            return (0, -1)
        if rel in ("flows_to", "causes", "connects"):
            return flow_off
        return None  # inside xử lý riêng

    adj: Dict[str, List[Tuple[str, Tuple[int, int]]]] = {n["id"]: [] for n in top}
    for e in edges:
        if e["from"] not in top_ids or e["to"] not in top_ids:
            continue
        off = offset(e["relation"])
        if off is None:
            continue
        adj[e["from"]].append((e["to"], off))
        adj[e["to"]].append((e["from"], (-off[0], -off[1])))

    if not any(adj.values()):
        # Không quan hệ nào: lưới co giãn theo số node (3x3 cho 9, 2x2 cho 4).
        cols = max(1, math.ceil(math.sqrt(n_top)))
        return {n["id"]: (i % cols, i // cols) for i, n in enumerate(top)}
    coords: Dict[str, Tuple[int, int]] = {}
    occupied: Dict[Tuple[int, int], str] = {}

    def claim(nid: str, want: Tuple[int, int]) -> None:
        cell = want
        if cell in occupied and occupied[cell] != nid:
            cell = _nearest_free(want, occupied)
        coords[nid] = cell
        occupied[cell] = nid

    for node in top:
        if node["id"] in coords:
            continue
        if not coords:
            origin = (0, 0)
        else:
            cur_cols = max(c for c, _r in coords.values()) + 1
            cur_rows = max(r for _c, r in coords.values()) + 1
            if cur_cols == 1:
                # Đang xếp dọc: node rời xếp tiếp xuống dưới, giữ bề ngang.
                origin = (0, cur_rows)
            else:
                target_cols = max(cur_cols, min(3, math.ceil(math.sqrt(n_top))))
                origin = next(
                    (c, r) for r in range(cur_rows + 2) for c in range(target_cols)
                    if (c, r) not in occupied
                )
        claim(node["id"], origin)
        queue = [node["id"]]
        while queue:
            cur = queue.pop(0)
            cc, cr = coords[cur]
            for nxt, (dc, dr) in adj[cur]:
                if nxt not in coords:
                    claim(nxt, (cc + dc, cr + dr))
                    queue.append(nxt)
    min_c = min(c for c, _r in coords.values())
    min_r = min(r for _c, r in coords.values())
    return {nid: (c - min_c, r - min_r) for nid, (c, r) in coords.items()}


def _nearest_free(
    want: Tuple[int, int], occupied: Dict[Tuple[int, int], str]
) -> Tuple[int, int]:
    for dist in range(1, 8):
        cands = [
            (want[0] + dc, want[1] + dr)
            for dc in range(-dist, dist + 1)
            for dr in range(-dist, dist + 1)
            if abs(dc) + abs(dr) == dist
        ]
        cands.sort(key=lambda p: (abs(p[1] - want[1]), abs(p[0] - want[0])))
        for cand in cands:
            if cand not in occupied:
                return cand
    return (want[0] + 8, want[1])


def _place_children(
    parent_id: str,
    boxes: Dict[str, Box],
    children: Dict[str, List[str]],
    by_id: Dict[str, Dict[str, Any]],
) -> None:
    kids = children.get(parent_id) or []
    if not kids:
        return
    px0, py0, px1, py1 = boxes[parent_id]
    pw, ph = px1 - px0, py1 - py0
    ix, iy = 16, 14
    inner = (px0 + ix, py0 + iy, px1 - ix, py1 - iy)
    kid_nodes = [by_id[k] for k in kids]
    liquid = next((n for n in kid_nodes if n["kind"] == "liquid"), None)
    thermos = [n for n in kid_nodes if n["kind"] == "thermometer"]
    generic: List[Dict[str, Any]] = []

    for node in kid_nodes:
        kind = node["kind"]
        if kind == "liquid" or kind == "particle_field":
            # Chất lỏng/hạt chiếm lòng cha; mực dâng vẽ theo level*t_norm.
            boxes[node["id"]] = inner
        elif kind == "thermometer":
            idx = thermos.index(node)
            tw = int(max(46, min(76, pw * 0.13)))
            tx1 = px1 - ix - 4 - idx * (tw + 10)
            ty1 = py1 - int(ph * 0.06)
            ty0 = max(py0 + int(ph * 0.08), ty1 - 360)
            boxes[node["id"]] = (tx1 - tw, ty0, tx1, ty1)
        elif kind == "solid_block" and (liquid is not None or by_id[parent_id]["kind"] == "container"):
            # Khối nổi: đường nước trong khối (ratio) khớp mặt nước cuối.
            bw, bh = int(pw * 0.46), int(ph * 0.38)
            cx = px0 + int(pw * (0.42 if thermos else 0.5))
            level = _level_frac(liquid) if liquid is not None else 0.68
            surface_y = inner[3] - int((inner[3] - inner[1]) * level)
            ratio = _frac(_num(_state(node).get("ratio")), 0.65)
            by1 = int(surface_y + bh * ratio)
            by1 = max(py0 + bh + 10, min(by1, py1 - 10))
            boxes[node["id"]] = (cx - bw // 2, by1 - bh, cx + bw // 2, by1)
        else:
            generic.append(node)

    if generic:
        # Node con thường: lưới trong cha; có liquid thì ở vùng trên mặt nước.
        ax0, ay0, ax1, ay1 = inner
        if liquid is not None:
            level = _level_frac(liquid)
            surface_y = inner[3] - int((inner[3] - inner[1]) * level)
            if surface_y - ay0 >= 110:
                ay1 = surface_y - 8
        if thermos:
            ax1 = min(ax1, boxes[thermos[0]["id"]][0] - 12)
        n = len(generic)
        area_w, area_h = max(60, ax1 - ax0), max(60, ay1 - ay0)
        cols = max(1, min(3, round(math.sqrt(n * area_w / area_h))))
        rows = math.ceil(n / cols)
        cell_w, cell_h = area_w // cols, area_h // rows
        for i, node in enumerate(generic):
            c, r = i % cols, i // cols
            cell = (
                ax0 + c * cell_w + 8, ay0 + r * cell_h + 8,
                ax0 + (c + 1) * cell_w - 8, ay0 + (r + 1) * cell_h - 8,
            )
            boxes[node["id"]] = _node_box_in_cell(node, cell)
    for kid in kids:
        _place_children(kid, boxes, children, by_id)


# ---------------------------------------------------------------------------
# Ngữ cảnh vẽ
# ---------------------------------------------------------------------------

class _Ctx:
    __slots__ = (
        "draw", "t", "t_norm", "prog", "fonts", "seed", "clean", "record",
        "accent", "children", "parent", "by_id",
    )

    def __init__(self, draw, t, t_norm, fonts, seed, clean, record, accent,
                 children, parent, by_id=None):
        self.draw = draw
        self.t = float(t)
        self.t_norm = _clamp(t_norm)
        self.prog = _ease_out(self.t_norm)
        self.fonts = fonts
        self.seed = seed
        self.clean = clean
        self.record = record
        self.accent = accent
        self.children = children
        self.parent = parent
        self.by_id = by_id or {}

    def rng(self, node: Dict[str, Any]) -> random.Random:
        return random.Random(_stable_seed(self.seed, node["id"]))

    def font(self, key: str):
        return self.fonts.get(key) or self.fonts.get("bold_xs") or next(iter(self.fonts.values()))

    def text(self, xy, s: str, font_key: str, fill: Color, max_w: int = 0,
             anchor: str = "mm") -> None:
        clean = self.clean(s, "") if self.clean else str(s).strip()
        if not clean:
            return
        fnt = self.font(font_key)
        shown = clean
        if max_w > 20:
            while shown and self.draw.textbbox((0, 0), shown, font=fnt)[2] > max_w:
                shown = shown[:-1].rstrip()
            if shown != clean:
                shown = (shown[:-1].rstrip() + "…") if len(shown) > 1 else shown
        if shown:
            self.draw.text(xy, shown, font=fnt, fill=fill, anchor=anchor)
            if self.record:
                self.record(clean)


def _default_clean(txt: Any, fallback: str = "") -> str:
    s = " ".join(str(txt or "").split()).strip()
    return s or fallback


def _default_draw_label(draw, cx, y, txt, fonts, col, max_w, bounds=None,
                        optional=False):
    """Nhãn pill nội bộ khi renderer chính không truyền callback."""
    clean = _default_clean(txt)
    if not clean:
        return 0
    fnt = fonts.get("bold_xs") or next(iter(fonts.values()))
    words, lines, cur = clean.split(), [], ""
    for word in words:
        cand = f"{cur} {word}".strip()
        if draw.textbbox((0, 0), cand, font=fnt)[2] <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = word
            if len(lines) >= 2:
                break
    if cur and len(lines) < 2:
        lines.append(cur)
    widths = [draw.textbbox((0, 0), ln, font=fnt)[2] for ln in lines]
    tw, lh = max(widths), int(fnt.size * 1.25)
    bh = lh * len(lines) + 14
    x0, x1 = cx - tw // 2 - 12, cx + tw // 2 + 12
    if bounds is not None:
        shift = 0
        if x0 < bounds[0] + 4:
            shift = bounds[0] + 4 - x0
        elif x1 > bounds[2] - 4:
            shift = bounds[2] - 4 - x1
        x0 += shift
        x1 += shift
        cx += shift
        y = max(bounds[1] + 4, min(y, bounds[3] - bh - 4))
    draw.rounded_rectangle([x0, y, x1, y + bh], radius=10,
                           fill=(8, 12, 28), outline=col, width=2)
    for i, ln in enumerate(lines):
        draw.text((cx - widths[i] // 2, y + 7 + i * lh), ln, font=fnt, fill=WHITE)
    return bh, (x0, y, x1, y + bh)


# ---------------------------------------------------------------------------
# Vẽ stage
# ---------------------------------------------------------------------------

def draw_scene_graph(
    draw: ImageDraw.ImageDraw,
    box: Box,
    t: float,
    t_norm: float,
    fonts: Dict[str, Any],
    graph: Any,
    title: str = "",
    draw_label: Optional[Callable] = None,
    clean_text: Optional[Callable] = None,
    record_text: Optional[Callable] = None,
    accent: Color = CYAN,
):
    """Vẽ scene-graph vào ``box``.

    Trả False (chưa vẽ gì) nếu graph rỗng/hỏng để dispatch fallback
    primitive cũ; ngược lại trả list warnings (kind/relation lạ...).
    ``draw_label(draw, cx, y, txt, fonts, col, max_w, bounds, optional)``
    là ``_draw_anchored_label`` của renderer chính (chống chồng nhãn);
    nó có thể trả chiều cao, hoặc (chiều cao, hộp nhãn) để vẽ leader line.
    """
    norm = _normalize_graph(graph)
    if norm is None:
        return False
    nodes, edges, seed, warnings = norm
    clean = clean_text or _default_clean
    label_fn = draw_label or _default_draw_label
    x0, y0, x1, y1 = (int(v) for v in box)
    stage: Box = (x0, y0, x1, y1)

    parent = _parent_map(nodes, edges)
    children: Dict[str, List[str]] = {}
    for child, par in parent.items():
        children.setdefault(par, []).append(child)
    boxes = _layout_normalized(nodes, edges, stage)
    by_id = {n["id"]: n for n in nodes}
    ctx = _Ctx(draw, t, t_norm, fonts, seed, clean, record_text, accent,
               children, parent, by_id)

    _draw_panel(draw, stage)
    _draw_dot_grid(ctx, stage)

    # Tiêu đề quá trình (đã sạch meta ở dispatch; lọc lại cho chắc).
    title_clean = clean(title, "")
    if title_clean:
        _call_label(label_fn, draw, (x0 + x1) // 2, y0 + 14, title_clean,
                    fonts, GOLD, max(120, (x1 - x0) - 64), stage, False)
        if record_text:
            record_text(title_clean)

    # Cạnh trước node (inside/above/below/beside là quan hệ vị trí, không vẽ).
    edge_labels = []
    for e in edges:
        _draw_edge(ctx, e, boxes)
        lab = clean(e.get("label"), "")
        if lab and e["relation"] in ("flows_to", "causes", "connects", "contrasts"):
            a, b = boxes[e["from"]], boxes[e["to"]]
            ca = ((a[0] + a[2]) / 2, (a[1] + a[3]) / 2)
            cb = ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
            p0, p1 = _border_point(a, cb), _border_point(b, ca)
            mx, my = (p0[0] + p1[0]) // 2, (p0[1] + p1[1]) // 2
            max_w = 300
            if e["relation"] == "contrasts":
                # Nhãn đối chiếu chỉ đặt trong khe ngang giữa hai node;
                # khe hẹp hơn pill thì bỏ (optional), không đè lên node.
                if a[2] <= b[0]:
                    gap_x0, gap_x1 = a[2], b[0]
                elif b[2] <= a[0]:
                    gap_x0, gap_x1 = b[2], a[0]
                else:
                    continue
                fnt = fonts.get("bold_xs") or next(iter(fonts.values()))
                text_w = draw.textbbox((0, 0), lab, font=fnt)[2]
                if gap_x1 - gap_x0 < min(300, text_w) + 32:
                    continue
                mx = (gap_x0 + gap_x1) // 2
                overlap_y0, overlap_y1 = max(a[1], b[1]), min(a[3], b[3])
                my = (overlap_y0 + overlap_y1) // 2 if overlap_y1 > overlap_y0 else my
                max_w = gap_x1 - gap_x0 - 32
            elif abs(p1[1] - p0[1]) >= abs(p1[0] - p0[0]):
                # Cạnh dọc: nhãn lệch ngang khỏi mũi tên + nhãn node ở giữa.
                mx = int(min(stage[2] - 170, mx + 250))
            else:
                my = int(max(stage[1] + 96, my - 78))
            edge_labels.append((lab, mx, my, max_w))

    # Node theo thứ tự lớp (cha -> liquid -> vật nổi/nhiệt kế).
    for node in sorted(nodes, key=lambda n: _DRAW_ORDER.get(n["kind"], 5)):
        _draw_node(ctx, node, boxes[node["id"]])
    # Thành kính của container có con vẽ lại trên cùng cho rõ viền bể/cốc.
    for node in nodes:
        if node["kind"] == "container" and children.get(node["id"]):
            _container_glass(ctx, node, boxes[node["id"]])

    # Nhãn node neo dưới/cạnh node + leader line khi nhãn bị dời xa.
    seen_labels = set()
    if title_clean:
        seen_labels.add(title_clean.lower())
    for node in nodes:
        _draw_node_label(ctx, node, boxes, stage, label_fn, seen_labels)

    # Nhãn cạnh là lớp phụ: va chạm nhãn node thì bỏ.
    for lab, mx, my, max_w in edge_labels:
        if lab.lower() in seen_labels:
            continue
        _call_label(label_fn, draw, mx, my - 24, lab, fonts, SLATE,
                    max_w, stage, True)
        if record_text:
            record_text(lab)
    return warnings


def _draw_panel(draw: ImageDraw.ImageDraw, box: Box) -> None:
    """Panel tối bán trong suốt: đọc được cả trên ảnh asset sáng."""
    x0, y0, x1, y1 = box
    img = getattr(draw, "_image", None)
    if img is not None:
        try:
            # Chỉ composite vùng stage (không copy cả frame mỗi lần vẽ).
            region_box = (max(0, x0), max(0, y0),
                          min(img.size[0], x1 + 1), min(img.size[1], y1 + 1))
            rw, rh = region_box[2] - region_box[0], region_box[3] - region_box[1]
            overlay = Image.new("RGBA", (rw, rh), (0, 0, 0, 0))
            od = ImageDraw.Draw(overlay)
            od.rounded_rectangle(
                [x0 - region_box[0], y0 - region_box[1],
                 x1 - region_box[0], y1 - region_box[1]],
                radius=18, fill=PANEL_FILL,
                outline=PANEL_OUTLINE + (255,), width=2)
            base = img.crop(region_box).convert("RGBA")
            base.alpha_composite(overlay)
            img.paste(base.convert(img.mode), region_box[:2])
            return
        except Exception:
            pass
    draw.rounded_rectangle([x0, y0, x1, y1], radius=18,
                           fill=(8, 12, 28), outline=PANEL_OUTLINE, width=2)


def _draw_dot_grid(ctx: _Ctx, box: Box) -> None:
    x0, y0, x1, y1 = box
    step = 56
    for gy in range(y0 + step, y1 - 12, step):
        for gx in range(x0 + step, x1 - 12, step):
            ctx.draw.ellipse([gx - 2, gy - 2, gx + 2, gy + 2], fill=(30, 42, 66))


def _call_label(label_fn, draw, cx, y, txt, fonts, col, max_w, bounds, optional):
    """Gọi callback nhãn; chuẩn hoá kết quả thành (height, label_box|None)."""
    res = label_fn(draw, int(cx), int(y), txt, fonts, col, int(max_w),
                   bounds=bounds, optional=optional)
    if isinstance(res, (tuple, list)):
        height = int(res[0]) if res else 0
        lbox = tuple(int(v) for v in res[1]) if len(res) > 1 and res[1] else None
        return height, lbox
    return int(res or 0), None


def _draw_node_label(ctx: _Ctx, node, boxes, stage, label_fn, seen) -> None:
    if node["kind"] == "concept_node":
        return  # nhãn nằm trong thẻ
    label = ctx.clean(node.get("label"), "")
    if not label or label.lower() in seen:
        return
    if node["kind"] == "thermometer":
        _temp = _num(_state(node).get("temperature"))
        if _temp is not None and _temp > 1.5 and label == f"{_fmt_num(_temp)}°C":
            return  # nhiệt độ đã ghi trên đầu nhiệt kế
    seen.add(label.lower())
    nb = boxes[node["id"]]
    col = _tone_color(node)
    if col == (186, 230, 253):
        col = CYAN
    par_id = ctx.parent.get(node["id"])
    if par_id is None:
        cx, y = (nb[0] + nb[2]) // 2, nb[3] + 10
        max_w = int(min(stage[2] - stage[0] - 48, max(270, (nb[2] - nb[0]) + 90)))
        if node["kind"] == "thermometer":
            y = min(y, stage[3] - 84)  # pill 2 dòng nằm trọn trong stage
            max_w = 240  # pill hẹp, không tràn sang node bên cạnh
    else:
        pb = boxes[par_id]
        pw = pb[2] - pb[0]
        kind = node["kind"]
        if kind == "liquid":
            # Neo ngay dưới mặt thoáng phía trái, tránh khối nổi ở giữa.
            _surf = nb[3] - int((nb[3] - nb[1]) * _level_frac(node) * ctx.prog)
            cx = pb[0] + int(pw * 0.22)
            y = int(max(pb[1] + 12, min(_surf + 18, pb[3] - 66)))
            max_w = int(max(200, pw * 0.44))
        elif kind == "solid_block":
            cx, y = (nb[0] + nb[2]) // 2, nb[1] - 66
            max_w = int(max(230, (nb[2] - nb[0]) + 90))
        elif kind == "thermometer":
            # Kẹp nhãn trong hộp cha/stage: chừa đủ 2 dòng pill ở đáy.
            cx = (nb[0] + nb[2]) // 2
            y = max(stage[1] + 8, min(nb[3] + 6, pb[3] - 80, stage[3] - 84))
            max_w = 230
        elif kind == "particle_field":
            cx, y = (pb[0] + pb[2]) // 2, pb[3] - 66
            max_w = int(max(240, pw * 0.6))
        else:
            cx, y = (nb[0] + nb[2]) // 2, nb[3] + 8
            if y + 52 > pb[3]:
                y = nb[1] - 60
            max_w = int(max(220, (nb[2] - nb[0]) + 70))
    height, lbox = _call_label(label_fn, ctx.draw, cx, y, label, ctx.fonts,
                               col, max_w, stage, False)
    if ctx.record and height:
        ctx.record(label)
    if not height:
        return
    # Leader line khi nhãn bị chống-chồng dời xa khỏi node.
    if lbox is None:
        lbox = (cx - 40, y, cx + 40, y + height)
    gap_x = max(nb[0] - lbox[2], lbox[0] - nb[2], 0)
    gap_y = max(nb[1] - lbox[3], lbox[1] - nb[3], 0)
    if gap_x + gap_y <= 30:
        return
    from_pt = (
        max(nb[0], min((lbox[0] + lbox[2]) // 2, nb[2])),
        max(nb[1], min((lbox[1] + lbox[3]) // 2, nb[3])),
    )
    to_pt = (
        max(lbox[0], min(from_pt[0], lbox[2])),
        max(lbox[1], min(from_pt[1], lbox[3])),
    )
    ctx.draw.line([from_pt, to_pt], fill=col, width=3)
    ctx.draw.ellipse([from_pt[0] - 5, from_pt[1] - 5,
                      from_pt[0] + 5, from_pt[1] + 5], fill=col)


# ---------------------------------------------------------------------------
# Cạnh
# ---------------------------------------------------------------------------

def _border_point(box: Box, toward: Tuple[float, float]) -> Tuple[int, int]:
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    dx, dy = toward[0] - cx, toward[1] - cy
    if dx == 0 and dy == 0:
        return int(cx), int(cy)
    scale = min(
        (box[2] - box[0]) / 2 / abs(dx) if dx else 1e9,
        (box[3] - box[1]) / 2 / abs(dy) if dy else 1e9,
    )
    return int(cx + dx * scale), int(cy + dy * scale)


def _arrow_head(draw, tip, angle, size, col) -> None:
    for da in (2.65, -2.65):
        px = tip[0] + size * math.cos(angle + da)
        py = tip[1] + size * math.sin(angle + da)
        draw.line([tip, (int(px), int(py))], fill=col, width=5)


def _draw_edge(ctx: _Ctx, edge, boxes) -> None:
    rel = edge["relation"]
    if rel in ("inside", "above", "below", "beside"):
        return  # quan hệ vị trí: layout đã nói thay đường nối
    a, b = boxes[edge["from"]], boxes[edge["to"]]
    ca = ((a[0] + a[2]) / 2, (a[1] + a[3]) / 2)
    cb = ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
    p0, p1 = _border_point(a, cb), _border_point(b, ca)
    draw = ctx.draw
    if rel == "contrasts":
        # Mũi tên hai đầu, đứt nét vàng: đối chiếu, không phải dòng chảy.
        steps = 14
        for i in range(steps):
            if i % 2:
                continue
            s0, s1 = i / steps, (i + 1) / steps
            draw.line([
                (int(_lerp(p0[0], p1[0], s0)), int(_lerp(p0[1], p1[1], s0))),
                (int(_lerp(p0[0], p1[0], s1)), int(_lerp(p0[1], p1[1], s1))),
            ], fill=GOLD, width=5)
        ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
        _arrow_head(draw, p1, ang, 24, GOLD)
        _arrow_head(draw, p0, ang + math.pi, 24, GOLD)
        mx, my = (p0[0] + p1[0]) // 2, (p0[1] + p1[1]) // 2
        draw.ellipse([mx - 21, my - 21, mx + 21, my + 21],
                     fill=(8, 12, 28), outline=GOLD, width=3)
        ctx.text((mx, my), "≠", "bold_sm", GOLD)
        return
    if rel == "connects":
        draw.line([p0, p1], fill=(100, 140, 180), width=4)
        for p in (p0, p1):
            draw.ellipse([p[0] - 7, p[1] - 7, p[0] + 7, p[1] + 7], fill=CYAN)
        return
    # flows_to / causes: mũi tên + hạt chảy theo t.
    col = CYAN if rel == "flows_to" else GOLD
    draw.line([p0, p1], fill=_shade(col, 0.55), width=6)
    ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
    _arrow_head(draw, p1, ang, 26, col)
    for i in range(4):
        u = (ctx.t * 0.45 + i / 4) % 1.0
        px, py = int(_lerp(p0[0], p1[0], u)), int(_lerp(p0[1], p1[1], u))
        r = 6 + int(3 * math.sin(ctx.t * 4 + i * 1.7))
        draw.ellipse([px - r, py - r, px + r, py + r], fill=col)


# ---------------------------------------------------------------------------
# Node theo kind
# ---------------------------------------------------------------------------

def _draw_node(ctx: _Ctx, node, box: Box) -> None:
    fn = _NODE_DRAWERS.get(node["kind"], _draw_concept_node)
    fn(ctx, node, box)


def _inner(box: Box, pad: int) -> Box:
    return (box[0] + pad, box[1] + pad, box[2] - pad, box[3] - pad)


def _container_glass(ctx: _Ctx, node, box: Box) -> None:
    """Thành cốc/bể kính: thân hơi thu đáy, miệng, vệt sáng."""
    x0, y0, x1, y1 = box
    w = x1 - x0
    inset = int(w * 0.07)
    col = _tone_color(node)
    outline = _lerp_rgb(WHITE, col, 0.35)
    ctx.draw.polygon(
        [(x0 + 6, y0 + 10), (x1 - 6, y0 + 10),
         (x1 - inset, y1 - 8), (x0 + inset, y1 - 8)],
        outline=outline, width=5,
    )
    ctx.draw.line([(x0, y0 + 10), (x1, y0 + 10)], fill=outline, width=6)
    ctx.draw.line([(x0 + inset + 16, y0 + 34), (x0 + inset + 26, y1 - 40)],
                  fill=(190, 220, 245), width=4)
    ctx.draw.line([(x0 + inset - 10, y1 + 2), (x1 - inset + 10, y1 + 2)],
                  fill=SLATE, width=5)


def _draw_container(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    has_liquid_kid = any(
        ctx.by_id.get(k, {}).get("kind") == "liquid"
        for k in ctx.children.get(node["id"], [])
    )
    if not has_liquid_kid:
        # Cốc/bể tự chứa chất lỏng: mực + màu theo tone/nhiệt độ.
        level = _level_frac(node, 0.68)
        temp = _explicit_temp_frac(node)
        temp = 0.45 if temp is None else temp
        tone = str(_state(node).get("tone") or "").lower()
        if tone == "hot" or temp >= 0.65:
            top_c, bot_c = (251, 146, 60), (194, 65, 12)
        elif tone == "cold" or temp <= 0.3:
            top_c, bot_c = (56, 130, 246), (12, 50, 120)
        else:
            top_c, bot_c = (45, 160, 220), (14, 80, 150)
        fill = level * (0.35 + 0.65 * ctx.prog)
        surface = int(y1 - 12 - (y1 - y0 - 30) * fill)
        inset = int((x1 - x0) * 0.07)
        for i in range(18):
            yy0 = surface + int((y1 - 10 - surface) * i / 18)
            yy1 = surface + int((y1 - 10 - surface) * (i + 1) / 18) + 1
            # Thành kính thu đáy: dải nước thu dần theo chiều sâu.
            band_inset = int(_lerp(8, inset + 4, (yy0 - y0) / max(1, y1 - y0)))
            ctx.draw.rectangle(
                [x0 + band_inset, yy0, x1 - band_inset, yy1],
                fill=_lerp_rgb(top_c, bot_c, i / 17),
            )
        _wave_surface(ctx, x0 + inset + 6, x1 - inset - 6, surface,
                      _lerp_rgb(top_c, WHITE, 0.55), amp=4)
        _bubbles(ctx, node, (x0 + inset + 14, surface + 16, x1 - inset - 14, y1 - 18),
                 speed=0.10 + 0.35 * temp, col=_lerp_rgb(top_c, WHITE, 0.6))
        if tone == "hot" or temp >= 0.65:
            _steam(ctx, node, box)
        if tone == "cold" or temp <= 0.3:
            _frost(ctx, node, box, surface)
    _container_glass(ctx, node, box)


def _wave_surface(ctx: _Ctx, x0: int, x1: int, y: int, col: Color,
                  amp: float = 4.0, width: int = 5) -> None:
    pts = [
        (x, y + int(amp * math.sin((x - x0) / 44.0 + ctx.t * 2.4)))
        for x in range(x0, max(x0 + 1, x1), 12)
    ]
    if len(pts) > 1:
        ctx.draw.line(pts, fill=col, width=width)


def _bubbles(ctx: _Ctx, node, box: Box, speed: float, col: Color,
             count: int = 14) -> None:
    x0, y0, x1, y1 = box
    if x1 - x0 < 30 or y1 - y0 < 30:
        return
    rng = ctx.rng(node)
    for i in range(count):
        fx, phase, r = rng.random(), rng.random(), 3 + rng.random() * 6
        u = (phase + ctx.t * speed * (0.7 + fx * 0.6)) % 1.0
        px = int(x0 + fx * (x1 - x0) + 5 * math.sin(ctx.t * 2 + i * 2.1))
        py = int(y1 - u * (y1 - y0))
        ctx.draw.ellipse([px - r, py - r, px + r, py + r], outline=col, width=2)


def _steam(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, _y1 = box
    rng = ctx.rng(node)
    for i in range(4):
        fx = 0.22 + 0.56 * rng.random()
        pts = []
        for k in range(9):
            u = k / 8
            pts.append((
                int(x0 + (x1 - x0) * fx + 14 * math.sin(u * 5 + ctx.t * 2.2 + i * 1.9)),
                int(y0 + 6 - u * 48 - 8 * ((ctx.t * 0.5 + i * 0.25) % 1.0)),
            ))
        ctx.draw.line(pts, fill=(226, 232, 240), width=4)


def _frost(ctx: _Ctx, node, box: Box, surface: int) -> None:
    x0, _y0, x1, _y1 = box
    rng = ctx.rng(node)
    for _i in range(7):
        px = int(x0 + 30 + rng.random() * max(20, x1 - x0 - 60))
        py = surface + int(rng.random() * 26) - 6
        for ang in (0, math.pi / 3, 2 * math.pi / 3):
            dx, dy = int(13 * math.cos(ang)), int(13 * math.sin(ang))
            ctx.draw.line([(px - dx, py - dy), (px + dx, py + dy)],
                          fill=(224, 242, 254), width=3)


def _draw_liquid(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    inside = node["id"] in ctx.parent
    tone = str(_state(node).get("tone") or "").lower()
    temp = _explicit_temp_frac(node)
    temp = 0.45 if temp is None else temp
    if tone == "hot" or temp >= 0.7:
        top_c, bot_c = (251, 146, 60), (180, 60, 10)
    elif tone == "positive":
        top_c, bot_c = (52, 211, 153), (6, 95, 70)
    elif tone == "negative":
        top_c, bot_c = (248, 113, 113), (140, 30, 40)
    else:
        top_c, bot_c = (45, 150, 235), (10, 55, 130)
    level = _level_frac(node, 0.72)
    # Mực dâng theo level * t_norm (ease-out cho mượt cuối).
    fill = level * ctx.prog
    surface = int(y1 - (y1 - y0) * fill)
    if not inside:
        ctx.draw.rounded_rectangle([x0, y0, x1, y1], radius=16,
                                   outline=(120, 160, 200), width=4)
    if fill > 0.01:
        bands = 20
        for i in range(bands):
            yy0 = surface + int((y1 - surface) * i / bands)
            yy1 = surface + int((y1 - surface) * (i + 1) / bands) + 1
            band_inset = 3
            if inside:
                band_inset = int(_lerp(3, (x1 - x0) * 0.045,
                                       (yy0 - y0) / max(1, y1 - y0)))
            ctx.draw.rectangle([x0 + band_inset, yy0, x1 - band_inset, yy1],
                               fill=_lerp_rgb(top_c, bot_c, i / (bands - 1)))
        _wave_surface(ctx, x0 + 6, x1 - 6, surface,
                      _lerp_rgb(top_c, WHITE, 0.6), amp=5)
        _bubbles(ctx, node, (x0 + 16, surface + 18, x1 - 16, y1 - 14),
                 speed=0.08 + 0.3 * temp, col=_lerp_rgb(top_c, WHITE, 0.65))


def _draw_solid_block(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    bob = int(3 * math.sin(ctx.t * 1.8))
    y0, y1 = y0 + bob, y1 + bob
    ratio = _frac(_num(_state(node).get("ratio")), 0.65)
    tone = str(_state(node).get("tone") or "").lower()
    above = (224, 242, 254) if tone != "hot" else (254, 215, 170)
    below = (96, 165, 250) if tone != "hot" else (234, 120, 50)
    water_y = int(y1 - (y1 - y0) * ratio)
    ctx.draw.rounded_rectangle([x0, y0, x1, y1], radius=16,
                               fill=below, outline=WHITE, width=4)
    if water_y > y0 + 4:
        ctx.draw.rounded_rectangle([x0, y0, x1, water_y + 8], radius=16,
                                   fill=above, outline=WHITE, width=4)
        ctx.draw.rectangle([x0 + 4, water_y - 2, x1 - 4, water_y + 8], fill=above)
    # Gạch chéo phần chìm + vết nứt phần nổi + đường mặt nước đứt nét.
    for i in range(4):
        hx = x0 + 20 + i * max(18, (x1 - x0 - 40) // 4)
        ctx.draw.line([(hx, water_y + 12), (hx + 24, y1 - 14)],
                      fill=_lerp_rgb(below, WHITE, 0.55), width=3)
    cx = (x0 + x1) // 2
    ctx.draw.line([(x0 + 24, y0 + 16), (cx - 26, water_y - 12)],
                  fill=(125, 211, 252), width=4)
    ctx.draw.line([(cx + 16, y0 + 12), (x1 - 30, y0 + 24)],
                  fill=WHITE, width=4)
    for x in range(x0 + 8, x1 - 8, 26):
        ctx.draw.line([(x, water_y), (min(x + 15, x1 - 8), water_y)],
                      fill=GOLD, width=5)
    if ratio > 0.02:
        ctx.text((x1 - 8, (water_y + y1) // 2), f"{_fmt_num(ratio * 100)}%",
                 "mono_xs", WHITE, anchor="rm")


def _draw_particle_field(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    if node["id"] not in ctx.parent:
        ctx.draw.rounded_rectangle([x0, y0, x1, y1], radius=16,
                                   fill=(10, 22, 44), outline=SLATE_DARK, width=2)
    col = _tone_color(node)
    ratio = _frac(_num(_state(node).get("ratio")), 0.6)
    count = int(16 + 44 * ratio)
    temp = _explicit_temp_frac(node)
    speed = 0.5 + 1.6 * (0.45 if temp is None else temp)
    rng = ctx.rng(node)
    palette = [col, _lerp_rgb(col, WHITE, 0.45), _shade(col, 0.75)]
    for i in range(count):
        fx, fy, phase = rng.random(), rng.random(), rng.random() * math.tau
        drift = ((fx + ctx.t * 0.012 * speed * (0.5 + fy)) % 1.0)
        px = int(x0 + 18 + drift * max(20, x1 - x0 - 36)
                 + 9 * math.sin(ctx.t * speed + phase))
        py = int(y0 + 18 + fy * max(20, y1 - y0 - 36)
                 + 9 * math.cos(ctx.t * speed * 0.9 + phase * 1.3))
        r = 4 + (i % 4) * 2
        px = max(x0 + r + 4, min(px, x1 - r - 4))
        py = max(y0 + r + 4, min(py, y1 - r - 4))
        ctx.draw.ellipse([px - r, py - r, px + r, py + r],
                         fill=palette[i % len(palette)])


def _draw_node_link(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    ctx.draw.rounded_rectangle([x0, y0, x1, y1], radius=16,
                               fill=(12, 20, 42), outline=SLATE_DARK, width=2)
    # ratio = mật độ liên kết: thấp thưa/mở, cao đặc/cụm giữa.
    ratio = _frac(_num(_state(node).get("ratio")), 0.5)
    col = _tone_color(node)
    rng = ctx.rng(node)
    n = 9
    pts = []
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for i in range(n):
        gx, gy = 0.16 + 0.68 * (i % 3) / 2, 0.18 + 0.64 * (i // 3) / 2
        jx, jy = (rng.random() - 0.5) * 0.12, (rng.random() - 0.5) * 0.12
        fx = _lerp(gx + jx, 0.5 + (gx - 0.5) * 0.55, ratio)
        fy = _lerp(gy + jy, 0.5 + (gy - 0.5) * 0.55, ratio)
        px = int(x0 + fx * (x1 - x0) + 4 * math.sin(ctx.t * 1.6 + i * 1.9))
        py = int(y0 + fy * (y1 - y0) + 4 * math.cos(ctx.t * 1.4 + i * 2.3))
        pts.append((px, py))
    pairs = [(i, j) for i in range(n) for j in range(i + 1, n)]
    pairs.sort(key=lambda p: (pts[p[0]][0] - pts[p[1]][0]) ** 2
               + (pts[p[0]][1] - pts[p[1]][1]) ** 2)
    link_count = int(4 + ratio * (len(pairs) - 8))
    for k, (i, j) in enumerate(pairs[:link_count]):
        ctx.draw.line([pts[i], pts[j]],
                      fill=_lerp_rgb(SLATE_DARK, col, 0.65), width=3)
    # Xung sáng chạy dọc một liên kết.
    if pairs:
        i, j = pairs[int(ctx.t * 0.8) % max(1, link_count)]
        u = (ctx.t * 0.8) % 1.0
        px, py = int(_lerp(pts[i][0], pts[j][0], u)), int(_lerp(pts[i][1], pts[j][1], u))
        ctx.draw.ellipse([px - 7, py - 7, px + 7, py + 7], fill=GOLD)
    for i, (px, py) in enumerate(pts):
        r = 15 if i == 4 else 11
        ctx.draw.ellipse([px - r, py - r, px + r, py + r],
                         fill=_lerp_rgb(col, WHITE, 0.25), outline=WHITE, width=3)
        ctx.draw.ellipse([px - 4, py - 4, px + 4, py + 4], fill=(8, 12, 28))


def _draw_layer_stack(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    values = node.get("values") or []
    count = max(3, min(7, len(values) if values else 5))
    palette = [CYAN, GREEN, VIOLET, GOLD, PINK, (45, 212, 191), (147, 197, 253)]
    tone = str(_state(node).get("tone") or "").lower()
    if tone in TONE_COLORS:
        base = TONE_COLORS[tone]
        palette = [_lerp_rgb(base, WHITE, 0.45 - 0.11 * i) for i in range(count)]
    gap = 10
    layer_h = (y1 - y0 - gap * (count - 1)) // count
    for i in range(count):
        # Lớp chồng dần từ đáy lên theo t_norm (stagger).
        local = _clamp(ctx.t_norm * (count + 1) - (count - 1 - i))
        if local <= 0:
            continue
        ly1 = y1 - i * (layer_h + gap)
        ly0 = ly1 - layer_h
        slide = int((1 - _ease_out(local)) * 46)
        inset = int((x1 - x0) * 0.035 * (count - 1 - i))
        col = palette[i % len(palette)]
        ctx.draw.rounded_rectangle(
            [x0 + inset + slide, ly0, x1 - inset + slide, ly1],
            radius=12, fill=_shade(col, 0.42), outline=col, width=3,
        )
        ctx.draw.line([(x0 + inset + slide + 16, ly0 + 12),
                       (x1 - inset + slide - 16, ly0 + 12)],
                      fill=_lerp_rgb(col, WHITE, 0.5), width=4)
        if i < len(values):
            ctx.text(((x0 + x1) // 2 + slide, (ly0 + ly1) // 2),
                     _fmt_num(values[i]), "mono_sm", WHITE)


def _draw_bar_compare(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    values = list(node.get("values") or [])
    if not values:
        st = _state(node)
        v = _num(st.get("value"))
        if v is None:
            v = _frac(_num(st.get("ratio")), 0.6)
        values = [v, 1.0]
    values = values[:4]
    vmax = max(max(values), 1e-9)
    tone = str(_state(node).get("tone") or "").lower()
    palette = [CYAN, GOLD, GREEN, VIOLET]
    if tone in TONE_COLORS:
        palette = [TONE_COLORS[tone], GOLD, GREEN, VIOLET]
    # Cả nhóm cùng số thập phân (0,917 / 1,000), chừa chỗ theo nhãn dài nhất.
    decimals = _group_decimals(values)
    labels = [_fmt_num(v, decimals) for v in values]
    fnt = ctx.font("mono_sm")
    label_w = max(ctx.draw.textbbox((0, 0), s, font=fnt)[2] for s in labels)
    axis_x = x0 + 14
    track_x1 = max(axis_x + 60, x1 - label_w - 28)
    n = len(values)
    slot_h = (y1 - y0) // n
    bar_h = int(min(64, slot_h * 0.52))
    for i, v in enumerate(values):
        cy = y0 + slot_h * i + slot_h // 2
        col = RED if v < 0 else palette[i % len(palette)]
        frac = abs(v) / vmax * ctx.prog
        ctx.draw.rounded_rectangle([axis_x, cy - bar_h // 2, track_x1, cy + bar_h // 2],
                                   radius=10, fill=(22, 32, 56))
        bw = int((track_x1 - axis_x) * frac)
        if bw > 8:
            ctx.draw.rounded_rectangle([axis_x, cy - bar_h // 2, axis_x + bw, cy + bar_h // 2],
                                       radius=10, fill=_shade(col, 0.8), outline=col, width=2)
            ctx.draw.line([(axis_x + 10, cy - bar_h // 2 + 9),
                           (axis_x + bw - 10, cy - bar_h // 2 + 9)],
                          fill=_lerp_rgb(col, WHITE, 0.55), width=4)
        ctx.text((track_x1 + 14, cy), labels[i], "mono_sm", col, anchor="lm")
    ctx.draw.line([(axis_x, y0 + 6), (axis_x, y1 - 6)], fill=SLATE, width=4)


def _draw_number_line(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    values = list(node.get("values") or [])
    st = _state(node)
    cur = _num(st.get("value"))
    if not values:
        values = [cur] if cur is not None else [3.0]
    lo = min(min(values), 0.0)
    hi = max(max(values), 1.0)
    pad_v = (hi - lo) * 0.18 + 0.5
    lo, hi = lo - pad_v, hi + pad_v
    axis_y = y0 + int((y1 - y0) * 0.58)
    ax0, ax1 = x0 + 34, x1 - 34

    def vx(v: float) -> int:
        return int(ax0 + (v - lo) / (hi - lo) * (ax1 - ax0))

    ctx.draw.line([(ax0, axis_y), (ax1, axis_y)], fill=WHITE, width=5)
    _arrow_head(ctx.draw, (ax1, axis_y), 0, 22, WHITE)
    _arrow_head(ctx.draw, (ax0, axis_y), math.pi, 22, WHITE)
    tick_step = 1.0
    max_ticks = max(4, min(12, (x1 - x0) // 68))
    while (hi - lo) / tick_step > max_ticks:
        tick_step *= 2
    v = math.ceil(lo / tick_step) * tick_step
    while v <= hi:
        px = vx(v)
        ctx.draw.line([(px, axis_y - 12), (px, axis_y + 12)], fill=SLATE, width=3)
        ctx.text((px, axis_y + 34), _fmt_num(v), "mono_xs", (203, 213, 225))
        v += tick_step
    # Điểm nhảy giữa các giá trị theo t_norm (cung hop).
    col = _tone_color(node)
    shown = cur if cur is not None else values[-1]
    if len(values) >= 2:
        seg = min(len(values) - 2, int(ctx.t_norm * (len(values) - 1)))
        local = _clamp(ctx.t_norm * (len(values) - 1) - seg)
        from_v, to_v = values[seg], values[seg + 1]
        shown = to_v if local > 0.5 else from_v
        hop = math.sin(local * math.pi) * (y1 - y0) * 0.30
        px = int(_lerp(vx(from_v), vx(to_v), _ease_inout(local)))
        py = int(axis_y - 26 - hop)
        for vv in values:
            ctx.draw.ellipse([vx(vv) - 8, axis_y - 8, vx(vv) + 8, axis_y + 8],
                             fill=SLATE)
        ctx.draw.arc([min(vx(from_v), vx(to_v)), axis_y - int((y1 - y0) * 0.62),
                      max(vx(from_v), vx(to_v)), axis_y + 10],
                     start=180, end=360, fill=_shade(col, 0.7), width=3)
    else:
        px, py = vx(values[0]), axis_y - 26 - int(8 * abs(math.sin(ctx.t * 2.4)))
    ctx.draw.ellipse([px - 17, py - 17, px + 17, py + 17],
                     fill=col, outline=WHITE, width=3)
    ctx.text((px, py - 40), _fmt_num(shown), "bold_sm", col)


def _draw_grid_cells(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    values = list(node.get("values") or [])
    cols = 6 if (x1 - x0) >= 520 else (4 if (x1 - x0) >= 330 else 3)
    rows = max(3, min(6, math.ceil(len(values) / cols) if values else 4))
    gap = 8
    cell_w = (x1 - x0 - gap * (cols - 1)) // cols
    cell_h = (y1 - y0 - gap * (rows - 1)) // rows
    total = cols * rows
    lit = int(round(ctx.prog * total))
    col = _tone_color(node)
    rng = ctx.rng(node)
    special = {rng.randrange(total) for _ in range(max(2, total // 8))}
    for i in range(total):
        c, r = i % cols, i // cols
        cx0 = x0 + c * (cell_w + gap)
        cy0 = y0 + r * (cell_h + gap)
        cell = [cx0, cy0, cx0 + cell_w, cy0 + cell_h]
        if i < lit:
            fill = _shade(GOLD, 0.55) if i in special else _shade(col, 0.5)
            outline = GOLD if i == lit - 1 else col
            width = 4 if i == lit - 1 else 2
        else:
            fill, outline, width = (16, 26, 48), SLATE_DARK, 2
        ctx.draw.rounded_rectangle(cell, radius=9, fill=fill,
                                   outline=outline, width=width)
        if i < len(values) and cell_w >= 34 and cell_h >= 34:
            ctx.text(((cx0 + cx0 + cell_w) // 2, (cy0 + cy0 + cell_h) // 2),
                     _fmt_num(values[i]), "mono_xs",
                     WHITE if i < lit else SLATE, max_w=cell_w - 8)


def _draw_arrow_flow(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    col = _tone_color(node)
    cy = (y0 + y1) // 2
    shaft_h = int(min(42, (y1 - y0) * 0.38))
    head_h = int(min(y1 - y0 - 8, 104))
    head_w = int(min(118, (x1 - x0) * 0.28))
    grow = 0.25 + 0.75 * ctx.prog
    tip_x = int(x0 + (x1 - x0) * grow)
    head_x0 = max(x0 + 30, tip_x - head_w)
    ctx.draw.polygon(
        [(x0, cy - shaft_h // 2), (head_x0, cy - shaft_h // 2),
         (head_x0, cy - head_h // 2), (tip_x, cy), (head_x0, cy + head_h // 2),
         (head_x0, cy + shaft_h // 2), (x0, cy + shaft_h // 2)],
        fill=_shade(col, 0.45), outline=col, width=4,
    )
    # Chevron nhỏ chạy trong thân mũi tên.
    chev = int(min(15, shaft_h // 3))
    for i in range(4):
        u = (ctx.t * 0.55 + i / 4) % 1.0
        px = int(x0 + 24 + u * max(30, tip_x - x0 - 70))
        ctx.draw.line([(px - 10, cy - chev), (px + 6, cy),
                       (px - 10, cy + chev)],
                      fill=_lerp_rgb(col, WHITE, 0.6), width=5)


def _draw_thermometer(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    cx = (x0 + x1) // 2
    tube_w = int(max(22, min(34, (x1 - x0) * 0.38)))
    bulb_r = int(min(max(24, min(38, (x1 - x0) * 0.42)), (x1 - x0) // 2 - 2))
    bulb_cy = y1 - bulb_r - 4
    tube_top = y0 + 32  # chừa chỗ nhãn nhiệt độ trong hộp node
    frac = _temp_frac(node)
    shown = frac * (0.25 + 0.75 * ctx.prog)
    if frac >= 0.62:
        col = (248, 90, 60)
    elif frac <= 0.32:
        col = CYAN
    else:
        col = GOLD
    tone = str(_state(node).get("tone") or "").lower()
    if tone in TONE_COLORS:
        col = TONE_COLORS[tone]
    # Ống + vạch chia.
    ctx.draw.rounded_rectangle([cx - tube_w // 2, tube_top, cx + tube_w // 2, bulb_cy],
                               radius=tube_w // 2, fill=(14, 24, 46),
                               outline=WHITE, width=4)
    for i in range(6):
        ty = int(_lerp(bulb_cy - 14, tube_top + 16, i / 5))
        ctx.draw.line([(cx + tube_w // 2 + 5, ty),
                       (min(x1 - 2, cx + tube_w // 2 + 16), ty)],
                      fill=SLATE, width=3)
    col_top = int(_lerp(bulb_cy - 8, tube_top + 14, shown))
    ctx.draw.rounded_rectangle(
        [cx - tube_w // 4, col_top, cx + tube_w // 4, bulb_cy],
        radius=tube_w // 4, fill=col,
    )
    ctx.draw.ellipse([cx - bulb_r, bulb_cy - bulb_r, cx + bulb_r, bulb_cy + bulb_r],
                     fill=_shade(col, 0.85), outline=WHITE, width=4)
    ctx.draw.ellipse([cx - bulb_r // 3, bulb_cy - bulb_r // 3,
                      cx + bulb_r // 3, bulb_cy + bulb_r // 3],
                     fill=_lerp_rgb(col, WHITE, 0.45))
    temp = _num(_state(node).get("temperature"))
    if temp is not None and temp > 1.5:
        ctx.text((cx, tube_top - 2), f"{_fmt_num(temp)}°C", "bold_xs", col,
                 anchor="mb")
    elif temp is not None:
        ctx.text((cx, tube_top - 2), f"{_fmt_num(temp * 100)}%", "bold_xs", col,
                 anchor="mb")


def _draw_balance(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    cx = (x0 + x1) // 2
    pivot_y = y0 + int((y1 - y0) * 0.30)
    base_y = y1 - 14
    value = _num(_state(node).get("value"))
    if value is None:
        value = _frac(_num(_state(node).get("ratio")), 0.5) * 2 - 1
    # value>0: phía phải nặng hơn (hạ xuống); sway nhẹ theo t.
    tilt = _clamp(value, -1, 1) * 0.26 * ctx.prog + 0.02 * math.sin(ctx.t * 1.7)
    arm = int((x1 - x0) * 0.33)
    ends = []
    for side in (-1, 1):
        ex = int(cx + side * arm * math.cos(tilt))
        ey = int(pivot_y + side * arm * math.sin(tilt))
        ends.append((ex, ey))
    col = _tone_color(node)
    ctx.draw.line([ends[0], ends[1]], fill=col, width=8)
    ctx.draw.polygon([(cx, pivot_y), (cx - 44, base_y), (cx + 44, base_y)],
                     fill=(24, 36, 62), outline=SLATE, width=3)
    ctx.draw.line([(cx - 90, base_y), (cx + 90, base_y)], fill=SLATE, width=6)
    ctx.draw.ellipse([cx - 14, pivot_y - 14, cx + 14, pivot_y + 14],
                     fill=GOLD, outline=WHITE, width=3)
    pan_cols = [CYAN, GOLD]
    for i, (ex, ey) in enumerate(ends):
        pan_y = ey + int((y1 - y0) * 0.34)
        pan_w = int((x1 - x0) * 0.14)
        for sx in (-pan_w, pan_w):
            ctx.draw.line([(ex, ey), (ex + sx, pan_y)], fill=SLATE, width=3)
        ctx.draw.arc([ex - pan_w - 8, pan_y - 34, ex + pan_w + 8, pan_y + 40],
                     start=15, end=165, fill=pan_cols[i], width=6)
        ctx.draw.line([(ex - pan_w - 8, pan_y), (ex + pan_w + 8, pan_y)],
                       fill=pan_cols[i], width=5)
        # Quả cân: phía nặng nhiều/lớn hơn.
        heavy = (value > 0) == (i == 1)
        weights = 3 if heavy and abs(value) > 0.15 else 2
        for k in range(weights):
            wx = ex + (k - (weights - 1) / 2) * 44
            ctx.draw.rounded_rectangle([wx - 19, pan_y - 44, wx + 19, pan_y - 6],
                                       radius=8, fill=_shade(pan_cols[i], 0.7),
                                       outline=WHITE, width=2)


def _draw_wave(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    ctx.draw.rounded_rectangle([x0, y0, x1, y1], radius=16,
                               fill=(9, 20, 42), outline=SLATE_DARK, width=2)
    col = _tone_color(node)
    cy = (y0 + y1) // 2
    amp = (y1 - y0) * 0.30
    ctx.draw.line([(x0 + 18, cy), (x1 - 18, cy)], fill=SLATE_DARK, width=3)
    for layer, (scale, phase_off, width) in enumerate(
            [(1.0, 0.0, 6), (0.62, 1.4, 4), (0.36, 2.8, 3)]):
        pts = []
        for x in range(x0 + 20, x1 - 18, 10):
            u = (x - x0) / max(1, x1 - x0)
            envelope = math.sin(u * math.pi) ** 0.5
            y = cy + amp * scale * envelope * math.sin(
                u * math.tau * 2.2 - ctx.t * 3.2 + phase_off)
            pts.append((x, int(y)))
        ctx.draw.line(pts, fill=_lerp_rgb(col, WHITE, 0.18 * layer)
                      if layer == 0 else _shade(col, 0.62 - 0.14 * layer),
                      width=width)
    # Hạt môi trường dao động tại chỗ khi sóng lan qua.
    rng = ctx.rng(node)
    for i in range(16):
        fx = 0.06 + 0.88 * rng.random()
        px = int(x0 + fx * (x1 - x0))
        py = int(cy + amp * 0.85 * math.sin(
            fx * math.tau * 2.2 - ctx.t * 3.2) + (rng.random() - 0.5) * 30)
        ctx.draw.ellipse([px - 6, py - 6, px + 6, py + 6], fill=GOLD)


def _draw_orbit(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    col = _tone_color(node)
    rng = ctx.rng(node)
    for _i in range(26):
        px = int(x0 + rng.random() * (x1 - x0))
        py = int(y0 + rng.random() * (y1 - y0))
        ctx.draw.ellipse([px - 2, py - 2, px + 2, py + 2], fill=(120, 140, 175))
    rx = (x1 - x0) * 0.42
    ry = (y1 - y0) * 0.34
    for scale, width in ((1.0, 3), (0.66, 3)):
        ctx.draw.ellipse([cx - rx * scale, cy - ry * scale,
                          cx + rx * scale, cy + ry * scale],
                         outline=_lerp_rgb(SLATE_DARK, col, 0.7), width=width)
    # Vệ tinh quay + vệt đuôi.
    for orbit_i, (scale, speed, sat_col, r) in enumerate(
            [(1.0, 0.9, GOLD, 17), (0.66, -1.35, CYAN, 12)]):
        ang = ctx.t * speed + orbit_i * 2.2
        for k in range(7):
            ta = ang - math.copysign(1, speed) * k * 0.14
            px = int(cx + rx * scale * math.cos(ta))
            py = int(cy + ry * scale * math.sin(ta))
            tr = max(2, r - k * 2)
            ctx.draw.ellipse([px - tr, py - tr, px + tr, py + tr],
                             fill=_shade(sat_col, 0.75 - k * 0.09))
        px = int(cx + rx * scale * math.cos(ang))
        py = int(cy + ry * scale * math.sin(ang))
        ctx.draw.ellipse([px - r, py - r, px + r, py + r],
                         fill=sat_col, outline=WHITE, width=3)
    core_r = int(min(x1 - x0, y1 - y0) * 0.15)
    ctx.draw.ellipse([cx - core_r, cy - core_r, cx + core_r, cy + core_r],
                     fill=_shade(col, 0.75), outline=WHITE, width=4)
    ctx.draw.ellipse([cx - core_r // 2, cy - core_r // 2,
                      cx + core_r // 2, cy + core_r // 2],
                     fill=_lerp_rgb(col, WHITE, 0.5))


def _draw_timeline_steps(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    values = list(node.get("values") or [])
    count = max(3, min(6, len(values) if values else 4))
    col = _tone_color(node)
    cy = y0 + int((y1 - y0) * 0.46)
    ax0, ax1 = x0 + 44, x1 - 44
    ctx.draw.line([(ax0, cy), (ax1, cy)], fill=SLATE_DARK, width=7)
    progress_x = int(_lerp(ax0, ax1, ctx.prog))
    ctx.draw.line([(ax0, cy), (progress_x, cy)], fill=col, width=7)
    active = min(count - 1, int(ctx.t_norm * count))
    spacing = (ax1 - ax0) / max(1, count - 1)
    for i in range(count):
        px = int(_lerp(ax0, ax1, i / (count - 1)))
        on = i <= active
        r = int(min(30 if i == active else 23, max(15, spacing * 0.42)))
        ctx.draw.ellipse([px - r, cy - r, px + r, cy + r],
                         fill=_shade(col, 0.8) if on else (20, 30, 52),
                         outline=GOLD if i == active else (col if on else SLATE),
                         width=4)
        ctx.text((px, cy), str(i + 1), "bold_sm", WHITE if on else SLATE)
        if i < len(values) and spacing >= 54:
            ctx.text((px, cy + r + 28), _fmt_num(values[i]), "mono_xs",
                     col if on else SLATE)


def _draw_tree_nodes(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    col = _tone_color(node)
    depth = 3
    total = 2 ** depth - 1
    lit = max(1, int(round(ctx.prog * total)))
    pts: List[Tuple[int, int]] = []
    for level in range(depth):
        count = 2 ** level
        py = int(y0 + (y1 - y0) * (0.15 + 0.62 * level / (depth - 1)))
        for i in range(count):
            px = int(x0 + (x1 - x0) * (i + 0.5) / count)
            pts.append((px, py))
    for i in range(total):
        for child in (2 * i + 1, 2 * i + 2):
            if child < total:
                on = child < lit
                ctx.draw.line([pts[i], pts[child]],
                              fill=col if on else SLATE_DARK, width=4 if on else 3)
    for i, (px, py) in enumerate(pts):
        on = i < lit
        r = 24 if i == 0 else 19
        ctx.draw.ellipse([px - r, py - r, px + r, py + r],
                         fill=_shade(GOLD if i == 0 else col, 0.85) if on
                         else (20, 30, 52),
                         outline=WHITE if on else SLATE, width=3)
        ctx.text((px, py), str(i + 1), "mono_xs", WHITE if on else SLATE)


def _draw_concept_node(ctx: _Ctx, node, box: Box) -> None:
    x0, y0, x1, y1 = box
    col = _tone_color(node)
    primary = str(node.get("role") or "").lower() in ("primary", "main", "hero")
    ctx.draw.rounded_rectangle([x0, y0, x1, y1], radius=20,
                               fill=(14, 26, 52), outline=col,
                               width=5 if primary else 3)
    ctx.draw.line([(x0 + 22, y0 + 16), (x1 - 22, y0 + 16)],
                   fill=_lerp_rgb(col, WHITE, 0.4), width=4)
    label = ctx.clean(node.get("label"), "")
    if label:
        # Thẻ khái niệm (cap 110px): chữ trong thẻ, 3 dòng thì co font.
        max_w = (x1 - x0) - 44

        def wrap(font_key: str) -> List[str]:
            fnt = ctx.font(font_key)
            out, cur = [], ""
            for word in label.split():
                cand = f"{cur} {word}".strip()
                if ctx.draw.textbbox((0, 0), cand, font=fnt)[2] <= max_w or not cur:
                    cur = cand
                else:
                    out.append(cur)
                    cur = word
            if cur:
                out.append(cur)
            return out

        font_key = "bold_sm"
        lines = wrap(font_key)
        if len(lines) > 2 or len(lines) * int(ctx.font(font_key).size * 1.3) > (y1 - y0) - 30:
            font_key = "bold_xs"
            lines = wrap(font_key)
        lines = lines[:3]
        lh = int(ctx.font(font_key).size * 1.3)
        start_y = (y0 + y1) // 2 - lh * (len(lines) - 1) // 2 + 6
        for i, ln in enumerate(lines):
            ctx.text(((x0 + x1) // 2, start_y + i * lh), ln, font_key, WHITE,
                     max_w=max_w)
    else:
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        for r in (34, 22, 10):
            ctx.draw.ellipse([cx - r, cy - r, cx + r, cy + r],
                             outline=col, width=4)


_NODE_DRAWERS: Dict[str, Callable] = {
    "container": _draw_container,
    "liquid": _draw_liquid,
    "solid_block": _draw_solid_block,
    "particle_field": _draw_particle_field,
    "node_link": _draw_node_link,
    "layer_stack": _draw_layer_stack,
    "bar_compare": _draw_bar_compare,
    "number_line": _draw_number_line,
    "grid_cells": _draw_grid_cells,
    "arrow_flow": _draw_arrow_flow,
    "thermometer": _draw_thermometer,
    "balance": _draw_balance,
    "wave": _draw_wave,
    "orbit": _draw_orbit,
    "timeline_steps": _draw_timeline_steps,
    "tree_nodes": _draw_tree_nodes,
    "concept_node": _draw_concept_node,
}
