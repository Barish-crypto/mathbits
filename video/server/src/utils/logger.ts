import fs from "node:fs";
import path from "node:path";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  meta?: Record<string, unknown>;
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

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      meta,
    };

    this.handlers.forEach((h) => h(entry));

    const prefix = `[${entry.timestamp}] [${level.toUpperCase()}]`;
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : "";
    switch (level) {
      case "debug":
        console.debug(`${prefix} ${message}${metaStr}`);
        break;
      case "info":
        console.info(`${prefix} ${message}${metaStr}`);
        break;
      case "warn":
        console.warn(`${prefix} ${message}${metaStr}`);
        break;
      case "error":
        console.error(`${prefix} ${message}${metaStr}`);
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
