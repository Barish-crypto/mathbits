/**
 * numbersIn — implementation DUY NHẤT trích số cho M8.11 (DesignPlan,
 * QAReport, generalResearch). Trước đây ba bản lệch nhau: QA xoá dấu
 * ngăn (2.45 -> "245"), research chỉ lấy một dấu thập phân và khử trùng,
 * DesignPlan chuẩn hoá vi+en. Cùng một claim bị so khớp khác nhau tuỳ
 * tầng là nguồn bug DESIGN_PLAN_BLOCKED/QA repair sai số.
 *
 * Chuẩn hoá về "1234.5": "2,45" = "2.45"; "1.000.000"/"1,000,000" là
 * phân nghìn; "1.000,5"/"1,000.5" thập phân ở dấu cuối. Nhóm 3 chữ số
 * lặp lại sau dấu ngăn là phân nghìn, còn lại là thập phân.
 * Chỉ số hoá học (H2O, CO2) là công thức, không phải claim số lượng.
 */
function normalizeNumberToken(raw: string): string {
  const hasDot = raw.includes(".");
  const hasComma = raw.includes(",");
  if (hasDot && hasComma) {
    const decimalSep = raw.lastIndexOf(".") > raw.lastIndexOf(",") ? "." : ",";
    const thousandsSep = decimalSep === "." ? "," : ".";
    return raw.split(thousandsSep).join("").replace(decimalSep, ".");
  }
  const sep = hasDot ? "." : hasComma ? "," : null;
  if (!sep) return raw;
  const parts = raw.split(sep);
  const isThousands =
    parts.length > 1 && parts.slice(1).every((p) => p.length === 3);
  return isThousands ? parts.join("") : `${parts[0]}.${parts.slice(1).join("")}`;
}

/** Mọi số trong text, chuẩn hoá, giữ thứ tự và số lần xuất hiện. */
export function numbersIn(text: string): string[] {
  const withoutFormulas = text.replace(
    /\b(?:[A-Z][a-z]?\d*){2,}\b/g,
    (token) => (/\d/.test(token) ? " " : token)
  );
  const found = withoutFormulas.match(/\d+(?:[.,]\d+)*/g) ?? [];
  return found.map(normalizeNumberToken);
}
