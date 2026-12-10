import fs from "node:fs";
import path from "node:path";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  meta?: Record<string, unknown>;
}

const SENSITIVE_KEY_RE =
  /^(?:authorization|cookie|set-cookie|password|passwd|secret|jwt_?secret|api_?key|access_?token|refresh_?token|bearer|private_?key|client_?secret|encryption_?key|token)$/i;

const SECRET_VALUE_RE =
  /\b(?:Bearer\s+[A-Za-z0-9._-]{16,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g;

function sanitizeValue(val: unknown, seen: WeakSet<object>, depth: number): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === "string") {
    return val.replace(SECRET_VALUE_RE, "[REDACTED]");
  }
  if (typeof val === "number" || typeof val === "boolean") return val;
  if (typeof val === "bigint") return val.toString();
  if (val instanceof Error) {
    return {
      name: val.name,
      message: val.message.replace(SECRET_VALUE_RE, "[REDACTED]"),
    };
  }
  if (typeof val !== "object") return String(val);
  if (seen.has(val)) return "[Circular]";
  if (depth >= 6) return "[MaxDepth]";
  seen.add(val);

  if (Array.isArray(val)) {
    return val.map((item) => sanitizeValue(item, seen, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = sanitizeValue(v, seen, depth + 1);
    }
  }
  return out;
}

/** Redact secrets/tokens and guard circular references before logging. */
export function redactLogMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  return sanitizeValue(meta, new WeakSet<object>(), 0) as Record<string, unknown>;
}

export class Logger {
  private static instance: Logger;
  private level: LogLevel = "info";
  private handlers: ((entry: LogEntry) => void)[] = [];
  private fileReady = false;

  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
      Logger.instance.maybeAttachFileHandler();
    }
    return Logger.instance;
  }

  /** Optional file logging when LOG_FILE is set. */
  private maybeAttachFileHandler(): void {
    if (this.fileReady) return;
    const logFile = process.env.LOG_FILE?.trim();
    if (!logFile) return;
    try {
      const dir = path.dirname(logFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      this.addHandler((entry) => {
        fs.appendFileSync(logFile, `${JSON.stringify(entry)}\n`, "utf8");
      });
      this.fileReady = true;
    } catch {
      // ignore file logging failures
    }
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  addHandler(handler: (entry: LogEntry) => void): void {
    this.handlers.push(handler);
  }

  private log(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    const levels: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };
    if (levels[level] < levels[this.level]) return;

    const safeMessage = message.replace(SECRET_VALUE_RE, "[REDACTED]");
    const safeMeta = redactLogMeta(meta);

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message: safeMessage,
      meta: safeMeta,
    };

    this.handlers.forEach((h) => h(entry));

    const prefix = `[${entry.timestamp}] [${level.toUpperCase()}]`;
    const metaStr = safeMeta ? ` ${JSON.stringify(safeMeta)}` : "";
    switch (level) {
      case "debug":
        console.debug(`${prefix} ${safeMessage}${metaStr}`);
        break;
      case "info":
        console.info(`${prefix} ${safeMessage}${metaStr}`);
        break;
      case "warn":
        console.warn(`${prefix} ${safeMessage}${metaStr}`);
        break;
      case "error":
        console.error(`${prefix} ${safeMessage}${metaStr}`);
        break;
    }
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.log("debug", message, meta);
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.log("info", message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.log("warn", message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.log("error", message, meta);
  }
}

export const logger = Logger.getInstance();
