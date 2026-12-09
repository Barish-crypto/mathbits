/**
 * M6.2 Phase F — Safe Typed Condition Expression Validator & Evaluator.
 *
 * Strictly evaluates structured ConditionExpression ASTs against validated JSON
 * context objects. NEVER executes arbitrary user-supplied JavaScript (`eval`,
 * `new Function`, prototype traversal).
 */
import type { ConditionExpression } from "./types.js";

const VALID_OPS = new Set([
  "EQUALS",
  "NOT_EQUALS",
  "GREATER_THAN",
  "LESS_THAN",
  "IN",
  "EXISTS",
  "AND",
  "OR",
  "NOT",
]);

const FORBIDDEN_PATH_SEGMENTS = new Set(["__proto__", "prototype", "constructor"]);
const SAFE_PATH_REGEX = /^[a-zA-Z0-9_-]+(\.[a-zA-Z0-9_-]+)*$/;

export function validateConditionExpression(expr: unknown, depth = 0): string[] {
  const errors: string[] = [];
  if (depth > 12) {
    errors.push("Condition expression nesting depth exceeds limit (12)");
    return errors;
  }
  if (!expr || typeof expr !== "object" || Array.isArray(expr)) {
    errors.push("Condition expression must be a non-null object");
    return errors;
  }
  const obj = expr as Record<string, unknown>;
  const op = obj.op;
  if (typeof op !== "string" || !VALID_OPS.has(op)) {
    errors.push(`Unsupported condition operator: ${String(op)}`);
    return errors;
  }

  if (op === "AND" || op === "OR") {
    if (!Array.isArray(obj.conditions) || obj.conditions.length === 0) {
      errors.push(`${op} operator requires a non-empty conditions array`);
    } else {
      for (const child of obj.conditions) {
        errors.push(...validateConditionExpression(child, depth + 1));
      }
    }
    return errors;
  }

  if (op === "NOT") {
    if (!obj.condition) {
      errors.push("NOT operator requires a child condition");
    } else {
      errors.push(...validateConditionExpression(obj.condition, depth + 1));
    }
    return errors;
  }

  const p = obj.path;
  if (typeof p !== "string" || !SAFE_PATH_REGEX.test(p)) {
    errors.push(`Invalid condition field path: ${String(p)}`);
    return errors;
  }
  for (const seg of p.split(".")) {
    if (FORBIDDEN_PATH_SEGMENTS.has(seg)) {
      errors.push(`Forbidden prototype path segment in condition: ${seg}`);
    }
  }

  if (op === "GREATER_THAN" || op === "LESS_THAN") {
    if (typeof obj.value !== "number" || !Number.isFinite(obj.value)) {
      errors.push(`${op} requires a finite numeric value`);
    }
  } else if (op === "IN") {
    if (!Array.isArray(obj.values)) {
      errors.push("IN operator requires a values array");
    }
  } else if (op === "EQUALS" || op === "NOT_EQUALS") {
    if (!("value" in obj)) {
      errors.push(`${op} operator requires a value field`);
    }
  }

  return errors;
}

export function resolveSafePath(data: Record<string, unknown>, dotPath: string): { exists: boolean; value: unknown } {
  if (!SAFE_PATH_REGEX.test(dotPath)) {
    return { exists: false, value: undefined };
  }
  const parts = dotPath.split(".");
  let current: unknown = data;
  for (const seg of parts) {
    if (FORBIDDEN_PATH_SEGMENTS.has(seg)) return { exists: false, value: undefined };
    if (current === null || current === undefined || typeof current !== "object") {
      return { exists: false, value: undefined };
    }
    const rec = current as Record<string, unknown>;
    if (!Object.prototype.hasOwnProperty.call(rec, seg)) {
      return { exists: false, value: undefined };
    }
    current = rec[seg];
  }
  return { exists: current !== undefined, value: current };
}

export function evaluateConditionExpression(expr: ConditionExpression, data: Record<string, unknown>): boolean {
  switch (expr.op) {
    case "EXISTS": {
      const res = resolveSafePath(data, expr.path);
      return res.exists && res.value !== null && res.value !== undefined;
    }
    case "EQUALS": {
      const res = resolveSafePath(data, expr.path);
      return res.exists && res.value === expr.value;
    }
    case "NOT_EQUALS": {
      const res = resolveSafePath(data, expr.path);
      return !res.exists || res.value !== expr.value;
    }
    case "GREATER_THAN": {
      const res = resolveSafePath(data, expr.path);
      return res.exists && typeof res.value === "number" && Number.isFinite(res.value) && res.value > expr.value;
    }
    case "LESS_THAN": {
      const res = resolveSafePath(data, expr.path);
      return res.exists && typeof res.value === "number" && Number.isFinite(res.value) && res.value < expr.value;
    }
    case "IN": {
      const res = resolveSafePath(data, expr.path);
      return res.exists && expr.values.includes(res.value);
    }
    case "AND":
      return expr.conditions.every((c) => evaluateConditionExpression(c, data));
    case "OR":
      return expr.conditions.some((c) => evaluateConditionExpression(c, data));
    case "NOT":
      return !evaluateConditionExpression(expr.condition, data);
    default:
      return false;
  }
}
