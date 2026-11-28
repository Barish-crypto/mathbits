"""Bộ lọc hướng BTCUSDT bằng phương trình bậc n trên nến H1.

P(x) = a_n x^n + ... + a_1 x + a_0
x = 0 ở nến cũ nhất, x = m-1 ở nến vừa đóng.
Hệ số là nghiệm bình phương tối thiểu. Bậc tối đa là 2.
"""

from __future__ import annotations

import sys

WINDOW = 7
MAX_DEGREE = 2
MIN_SLOPE_PCT = 0.0015
MAX_RMSE_PCT = 0.002
MAX_FIT_GAP_PCT = 0.0025


def solve_linear(matrix: list[list[float]], vector: list[float]) -> list[float]:
    """Giải hệ vuông bằng khử Gauss, chọn phần tử trụ theo trị tuyệt đối."""
    width = len(vector)
    if len(matrix) != width or any(len(row) != width for row in matrix):
        raise ValueError("Ma trận hệ số không vuông")
    board = [row[:] + [vector[index]] for index, row in enumerate(matrix)]
    for col in range(width):
        pivot = max(range(col, width), key=lambda row: abs(board[row][col]))
        if abs(board[pivot][col]) < 1e-12:
            raise ValueError("Hệ phương trình bậc n suy biến")
        board[col], board[pivot] = board[pivot], board[col]
        scale = board[col][col]
        for col_index in range(col, width + 1):
            board[col][col_index] /= scale
        for row in range(width):
            if row == col:
                continue
            factor = board[row][col]
            for col_index in range(col, width + 1):
                board[row][col_index] -= factor * board[col][col_index]
    return [board[row][width] for row in range(width)]


def fit_polynomial(closes: list[float], degree: int) -> list[float]:
    """Trả hệ số [a0, a1, ..., an] của P(x) trên x = 0..len(closes)-1."""
    if degree < 1:
        raise ValueError("Bậc n phải từ 1 trở lên")
    if len(closes) < degree + 1:
        raise ValueError("Số nến phải lớn hơn bậc n")
    point_count = len(closes)
    moment_count = 2 * degree + 1
    power_sums = []
    for power in range(moment_count):
        power_sums.append(sum(index**power for index in range(point_count)))
    targets = []
    for power in range(degree + 1):
        targets.append(
            sum(price * (index**power) for index, price in enumerate(closes))
        )
    matrix = [
        [power_sums[row + col] for col in range(degree + 1)]
        for row in range(degree + 1)
    ]
    return solve_linear(matrix, targets)


def polynomial_value(coeffs: list[float], x: float) -> float:
    total = 0.0
    power = 1.0
    for coeff in coeffs:
        total += coeff * power
        power *= x
    return total


def derivative_at(coeffs: list[float], x: float) -> float:
    total = 0.0
    power = 1.0
    for power_index in range(1, len(coeffs)):
        total += power_index * coeffs[power_index] * power
        power *= x
    return total


def rmse_pct(closes: list[float], coeffs: list[float]) -> float:
    if not closes or closes[-1] == 0:
        raise ValueError("Giá đóng cuối phải khác 0")
    squared = 0.0
    for index, price in enumerate(closes):
        gap = price - polynomial_value(coeffs, index)
        squared += gap * gap
    return (squared / len(closes)) ** 0.5 / abs(closes[-1])


def assess_bias(closes: list[float]) -> dict:
    """Chọn bậc n rồi trả hướng long, short hoặc dung_ngoai.

    Cửa sổ là 7 nến H1 đóng cửa, nến cuối là nến vừa đóng.
    Thử n = 2. RMSE trên 0,20% giá cuối thì hạ n = 1.
    """
    if len(closes) != WINDOW:
        raise ValueError(f"Cần đúng {WINDOW} giá đóng H1")
    if any(price <= 0 for price in closes):
        raise ValueError("Giá đóng H1 phải dương")

    degree = MAX_DEGREE
    coeffs = fit_polynomial(closes, degree)
    error_pct = rmse_pct(closes, coeffs)
    if error_pct > MAX_RMSE_PCT:
        degree = 1
        coeffs = fit_polynomial(closes, degree)
        error_pct = rmse_pct(closes, coeffs)

    last_x = WINDOW - 1
    level = polynomial_value(coeffs, last_x)
    slope = derivative_at(coeffs, last_x)
    fit_gap_pct = abs(closes[-1] - level) / closes[-1]
    slope_pct = slope / level if level > 0 else 0.0

    if level <= 0 or fit_gap_pct > MAX_FIT_GAP_PCT or abs(slope_pct) < MIN_SLOPE_PCT:
        bias = "dung_ngoai"
    elif slope_pct > 0:
        bias = "long"
    else:
        bias = "short"

    return {
        "bias": bias,
        "degree": degree,
        "coeffs": coeffs,
        "slope_pct": slope_pct,
        "rmse_pct": error_pct,
        "fit_gap_pct": fit_gap_pct,
    }


def format_assessment(result: dict) -> str:
    return (
        f"huong={result['bias']} bac={result['degree']} "
        f"do_doc_pct={result['slope_pct'] * 100:.3f} "
        f"rmse_pct={result['rmse_pct'] * 100:.3f}"
    )


def main(argv: list[str]) -> int:
    if len(argv) != WINDOW:
        print(
            f"Dùng: python polynomial_bias.py <{WINDOW} giá đóng H1, cũ đến mới>",
            file=sys.stderr,
        )
        return 2
    try:
        closes = [float(item) for item in argv]
        print(format_assessment(assess_bias(closes)))
    except ValueError as error:
        print(str(error), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
