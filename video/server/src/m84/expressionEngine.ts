/**
 * M8.4 — Safe Mathematical Formula & Expression Parser / Evaluator
 *
 * SECURITY GUARANTEE:
 * - ZERO eval()
 * - ZERO new Function()
 * - Strict whitelist recursive-descent lexer + AST parser
 * - Enforced limits on expression length, token count, AST depth, and node evaluations
 * - Explicit rejection of malformed, oversized, or malicious inputs
 */

export const MAX_EXPRESSION_LENGTH = 200;
export const MAX_TOKENS = 120;
export const MAX_AST_DEPTH = 24;

type TokenKind = "number" | "ident" | "op" | "lparen" | "rparen" | "comma" | "eof";

interface Token {
  kind: TokenKind;
  value: string;
  pos: number;
}

type AstNode =
  | { type: "number"; value: number }
  | { type: "var"; name: string }
  | { type: "unary"; op: "+" | "-"; arg: AstNode }
  | { type: "binary"; op: "+" | "-" | "*" | "/" | "^"; left: AstNode; right: AstNode }
  | { type: "call"; fn: string; args: AstNode[] };

const SAFE_FUNCTIONS: Record<string, { arity: number | [number, number]; fn: (...args: number[]) => number }> = {
  sin: { arity: 1, fn: (a) => Math.sin(a) },
  cos: { arity: 1, fn: (a) => Math.cos(a) },
  tan: { arity: 1, fn: (a) => Math.tan(a) },
  asin: { arity: 1, fn: (a) => Math.asin(a) },
  acos: { arity: 1, fn: (a) => Math.acos(a) },
  atan: { arity: 1, fn: (a) => Math.atan(a) },
  sqrt: { arity: 1, fn: (a) => { if (a < 0) throw new Error("Domain error: sqrt of negative number"); return Math.sqrt(a); } },
  abs: { arity: 1, fn: (a) => Math.abs(a) },
  ln: { arity: 1, fn: (a) => { if (a <= 0) throw new Error("Domain error: ln(x) requires x > 0"); return Math.log(a); } },
  log10: { arity: 1, fn: (a) => { if (a <= 0) throw new Error("Domain error: log10(x) requires x > 0"); return Math.log10(a); } },
  exp: { arity: 1, fn: (a) => Math.exp(a) },
  floor: { arity: 1, fn: (a) => Math.floor(a) },
  ceil: { arity: 1, fn: (a) => Math.ceil(a) },
  round: { arity: 1, fn: (a) => Math.round(a) },
  pow: { arity: 2, fn: (a, b) => Math.pow(a, b) },
  min: { arity: [1, 4], fn: (...a) => Math.min(...a) },
  max: { arity: [1, 4], fn: (...a) => Math.max(...a) },
};

const SAFE_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

const FORBIDDEN_PATTERNS = [
  /__proto__/i,
  /prototype/i,
  /constructor/i,
  /\beval\b/i,
  /\bfunction\b/i,
  /\bprocess\b/i,
  /\brequire\b/i,
  /\bimport\b/i,
  /\bwindow\b/i,
  /\bglobal\b/i,
  /[;=`"'\\[\]{}$<>?!&|~%]/,
];

export function tokenizeSafeExpression(raw: string): Token[] {
  const input = String(raw ?? "").trim();
  if (!input) throw new Error("Expression cannot be empty.");
  if (input.length > MAX_EXPRESSION_LENGTH) {
    throw new Error(`Expression exceeds maximum allowed length of ${MAX_EXPRESSION_LENGTH} characters.`);
  }
  for (const pat of FORBIDDEN_PATTERNS) {
    if (pat.test(input)) {
      throw new Error(`Security violation: disallowed token or keyword detected in expression.`);
    }
  }

  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const start = i;
      let dotCount = 0;
      while (i < input.length && /[0-9.]/.test(input[i]!)) {
        if (input[i] === ".") dotCount += 1;
        i += 1;
      }
      if (dotCount > 1) throw new Error(`Malformed number literal at position ${start}.`);
      const text = input.slice(start, i);
      if (text === ".") throw new Error(`Malformed decimal point at position ${start}.`);
      tokens.push({ kind: "number", value: text, pos: start });
    } else if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i]!)) i += 1;
      const ident = input.slice(start, i).toLowerCase();
      tokens.push({ kind: "ident", value: ident, pos: start });
    } else if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      tokens.push({ kind: "op", value: ch, pos: i });
      i += 1;
    } else if (ch === "(") {
      tokens.push({ kind: "lparen", value: ch, pos: i });
      i += 1;
    } else if (ch === ")") {
      tokens.push({ kind: "rparen", value: ch, pos: i });
      i += 1;
    } else if (ch === ",") {
      tokens.push({ kind: "comma", value: ch, pos: i });
      i += 1;
    } else {
      throw new Error(`Unsupported character "${ch}" at position ${i}.`);
    }

    if (tokens.length > MAX_TOKENS) {
      throw new Error(`Expression exceeds maximum token limit (${MAX_TOKENS}).`);
    }
  }

  tokens.push({ kind: "eof", value: "", pos: input.length });
  return tokens;
}

class SafeParser {
  private idx = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.idx]!;
  }
  private consume(): Token {
    return this.tokens[this.idx++]!;
  }

  public parse(): AstNode {
    const node = this.parseAddSub(0);
    if (this.peek().kind !== "eof") {
      throw new Error(`Unexpected token "${this.peek().value}" at position ${this.peek().pos}.`);
    }
    return node;
  }

  private checkDepth(depth: number): void {
    if (depth > MAX_AST_DEPTH) {
      throw new Error(`Expression nesting exceeds safe depth limit (${MAX_AST_DEPTH}).`);
    }
  }

  private parseAddSub(depth: number): AstNode {
    this.checkDepth(depth);
    let left = this.parseMulDiv(depth + 1);
    while (this.peek().kind === "op" && (this.peek().value === "+" || this.peek().value === "-")) {
      const op = this.consume().value as "+" | "-";
      const right = this.parseMulDiv(depth + 1);
      left = { type: "binary", op, left, right };
    }
    return left;
  }

  private parseMulDiv(depth: number): AstNode {
    this.checkDepth(depth);
    let left = this.parsePower(depth + 1);
    while (this.peek().kind === "op" && (this.peek().value === "*" || this.peek().value === "/")) {
      const op = this.consume().value as "*" | "/";
      const right = this.parsePower(depth + 1);
      left = { type: "binary", op, left, right };
    }
    return left;
  }

  private parsePower(depth: number): AstNode {
    this.checkDepth(depth);
    let left = this.parseUnary(depth + 1);
    if (this.peek().kind === "op" && this.peek().value === "^") {
      this.consume();
      const right = this.parsePower(depth + 1); // right-associative
      left = { type: "binary", op: "^", left, right };
    }
    return left;
  }

  private parseUnary(depth: number): AstNode {
    this.checkDepth(depth);
    if (this.peek().kind === "op" && (this.peek().value === "+" || this.peek().value === "-")) {
      const op = this.consume().value as "+" | "-";
      return { type: "unary", op, arg: this.parseUnary(depth + 1) };
    }
    return this.parsePrimary(depth + 1);
  }

  private parsePrimary(depth: number): AstNode {
    this.checkDepth(depth);
    const tok = this.peek();

    if (tok.kind === "number") {
      this.consume();
      return { type: "number", value: Number(tok.value) };
    }

    if (tok.kind === "ident") {
      this.consume();
      if (this.peek().kind === "lparen") {
        if (!SAFE_FUNCTIONS[tok.value]) {
          throw new Error(`Unsupported function "${tok.value}". Allowed: ${Object.keys(SAFE_FUNCTIONS).join(", ")}.`);
        }
        this.consume(); // '('
        const args: AstNode[] = [];
        if (this.peek().kind !== "rparen") {
          args.push(this.parseAddSub(depth + 1));
          while (this.peek().kind === "comma") {
            this.consume();
            args.push(this.parseAddSub(depth + 1));
          }
        }
        if (this.peek().kind !== "rparen") {
          throw new Error(`Missing closing parenthesis for function "${tok.value}".`);
        }
        this.consume();
        const spec = SAFE_FUNCTIONS[tok.value]!;
        if (typeof spec.arity === "number" && args.length !== spec.arity) {
          throw new Error(`Function "${tok.value}" expects ${spec.arity} argument(s), got ${args.length}.`);
        }
        if (Array.isArray(spec.arity) && (args.length < spec.arity[0] || args.length > spec.arity[1])) {
          throw new Error(`Function "${tok.value}" expects ${spec.arity[0]}..${spec.arity[1]} arguments, got ${args.length}.`);
        }
        return { type: "call", fn: tok.value, args };
      }
      return { type: "var", name: tok.value };
    }

    if (tok.kind === "lparen") {
      this.consume();
      const expr = this.parseAddSub(depth + 1);
      if (this.peek().kind !== "rparen") {
        throw new Error(`Missing closing parenthesis at position ${this.peek().pos}.`);
      }
      this.consume();
      return expr;
    }

    throw new Error(`Unexpected token "${tok.value || "EOF"}" at position ${tok.pos}.`);
  }
}

export interface SafeEvalStep {
  step: number;
  operation: string;
  value: number;
}

export interface SafeEvalResult {
  expression: string;
  variables: Record<string, number>;
  value: number;
  steps: SafeEvalStep[];
  tokenCount: number;
  parserType: "recursive_descent_safe_ast";
}

function evalAst(
  node: AstNode,
  vars: Record<string, number>,
  steps: SafeEvalStep[],
  counter: { nodes: number }
): number {
  counter.nodes += 1;
  if (counter.nodes > 150) {
    throw new Error("Expression evaluation exceeded safe node limit.");
  }
  switch (node.type) {
    case "number":
      return node.value;
    case "var": {
      if (node.name in vars) return vars[node.name]!;
      if (node.name in SAFE_CONSTANTS) return SAFE_CONSTANTS[node.name]!;
      throw new Error(`Unknown variable "${node.name}". Provide a numeric value for "${node.name}".`);
    }
    case "unary": {
      const v = evalAst(node.arg, vars, steps, counter);
      const out = node.op === "-" ? -v : v;
      steps.push({ step: steps.length + 1, operation: `${node.op}(${v})`, value: Number(out.toFixed(8)) });
      return out;
    }
    case "binary": {
      const l = evalAst(node.left, vars, steps, counter);
      const r = evalAst(node.right, vars, steps, counter);
      let out: number;
      if (node.op === "+") out = l + r;
      else if (node.op === "-") out = l - r;
      else if (node.op === "*") out = l * r;
      else if (node.op === "/") {
        if (Math.abs(r) < 1e-15) throw new Error("Division by zero detected during evaluation.");
        out = l / r;
      } else {
        out = Math.pow(l, r);
      }
      if (!Number.isFinite(out)) throw new Error(`Non-finite result produced by ${l} ${node.op} ${r}.`);
      steps.push({ step: steps.length + 1, operation: `${Number(l.toFixed(6))} ${node.op} ${Number(r.toFixed(6))}`, value: Number(out.toFixed(8)) });
      return out;
    }
    case "call": {
      const argVals = node.args.map((a) => evalAst(a, vars, steps, counter));
      const out = SAFE_FUNCTIONS[node.fn]!.fn(...argVals);
      if (!Number.isFinite(out)) throw new Error(`Non-finite result from ${node.fn}(${argVals.join(", ")}).`);
      steps.push({
        step: steps.length + 1,
        operation: `${node.fn}(${argVals.map((v) => Number(v.toFixed(6))).join(", ")})`,
        value: Number(out.toFixed(8)),
      });
      return out;
    }
  }
}

export function evaluateSafeExpression(
  expression: string,
  variables: Record<string, number> = {}
): SafeEvalResult {
  const tokens = tokenizeSafeExpression(expression);
  const ast = new SafeParser(tokens).parse();
  const normalizedVars: Record<string, number> = {};
  for (const [k, v] of Object.entries(variables)) {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error(`Variable "${k}" must be finite.`);
    normalizedVars[k.toLowerCase()] = n;
  }
  const steps: SafeEvalStep[] = [];
  const rawVal = evalAst(ast, normalizedVars, steps, { nodes: 0 });
  const value = Number(rawVal.toFixed(8));
  return {
    expression: expression.trim(),
    variables: normalizedVars,
    value,
    steps,
    tokenCount: tokens.length - 1,
    parserType: "recursive_descent_safe_ast",
  };
}

export function sampleSafeExpressionPlot(
  expression: string,
  xMin = -5,
  xMax = 5,
  samples = 41,
  extraVars: Record<string, number> = {}
): Array<{ x: number; y: number }> {
  const tokens = tokenizeSafeExpression(expression);
  const ast = new SafeParser(tokens).parse();
  const count = Math.max(5, Math.min(200, Math.round(samples)));
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    const x = Number((xMin + ((xMax - xMin) * i) / (count - 1)).toFixed(4));
    try {
      const y = evalAst(ast, { ...extraVars, x }, [], { nodes: 0 });
      if (Number.isFinite(y) && Math.abs(y) < 1e6) {
        pts.push({ x, y: Number(y.toFixed(5)) });
      }
    } catch {
      // skip singularities cleanly
    }
  }
  return pts;
}

export function numericalDerivativeSafe(
  expression: string,
  x: number,
  h = 1e-4,
  extraVars: Record<string, number> = {}
): { fAtX: number; derivative: number; tangentFormula: string } {
  const fX = evaluateSafeExpression(expression, { ...extraVars, x }).value;
  const fPlus = evaluateSafeExpression(expression, { ...extraVars, x: x + h }).value;
  const fMinus = evaluateSafeExpression(expression, { ...extraVars, x: x - h }).value;
  const deriv = Number(((fPlus - fMinus) / (2 * h)).toFixed(6));
  const b = Number((fX - deriv * x).toFixed(4));
  return {
    fAtX: fX,
    derivative: deriv,
    tangentFormula: `y = ${deriv}*x ${b >= 0 ? "+" : "-"} ${Math.abs(b)}`,
  };
}

export function numericalIntegralSimpsonSafe(
  expression: string,
  a: number,
  b: number,
  intervals = 40,
  extraVars: Record<string, number> = {}
): { area: number; intervalsUsed: number; samples: Array<{ x: number; y: number }> } {
  const n = Math.max(4, Math.min(200, intervals % 2 === 0 ? intervals : intervals + 1));
  const h = (b - a) / n;
  let sum = 0;
  const samples: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= n; i++) {
    const x = a + i * h;
    const y = evaluateSafeExpression(expression, { ...extraVars, x }).value;
    samples.push({ x: Number(x.toFixed(4)), y: Number(y.toFixed(5)) });
    const coeff = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += coeff * y;
  }
  return { area: Number(((h / 3) * sum).toFixed(6)), intervalsUsed: n, samples };
}
