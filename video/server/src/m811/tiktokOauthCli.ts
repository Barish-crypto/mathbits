/**
 * One-shot TikTok OAuth → save server/data/.tiktok_tokens.json
 *
 * Usage (from video/server):
 *   npx tsx src/m811/tiktokOauthCli.ts
 *
 * redirect_uri MUST match Login Kit → Redirect URI on TikTok Sandbox exactly.
 * - localhost/127.0.0.1 → CLI listens and catches callback
 * - https public URL (e.g. GitHub Pages) → after Authorize, paste the full
 *   browser URL (still has ?code=… even on 404) into this terminal
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { TikTokOAuthAdapter } from "../publishing/oauth/tiktok.js";
import {
  resolveTikTokTokenStorePath,
  saveTikTokTokens,
} from "./tiktokAutoPublisher.js";

function loadTikTokEnv(): void {
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "server", ".env"),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env"),
  ];
  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const key = m[1]!;
      if (!key.startsWith("TIKTOK_") && key !== "OAUTH_REDIRECT_URI" && key !== "M811_TIKTOK_AUTO_PUBLISH") {
        continue;
      }
      if (process.env[key] === undefined) {
        process.env[key] = m[2]!.replace(/^["']|["']$/g, "").trim();
      }
    }
    break;
  }
}

function resolveRedirectUri(): string {
  return (
    (process.env.TIKTOK_REDIRECT_URI || "").trim() ||
    (process.env.OAUTH_REDIRECT_URI || "").trim() ||
    "http://127.0.0.1:8787/callback"
  );
}

function isLocalRedirect(redirectUri: string): boolean {
  try {
    const u = new URL(redirectUri);
    return u.hostname === "127.0.0.1" || u.hostname === "localhost";
  } catch {
    return false;
  }
}

async function openBrowser(url: string): Promise<void> {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const execFileAsync = promisify(execFile);
  if (process.platform === "win32") {
    await execFileAsync("cmd", ["/c", "start", "", url]);
    return;
  }
  if (process.platform === "darwin") {
    await execFileAsync("open", [url]);
    return;
  }
  await execFileAsync("xdg-open", [url]);
}

function extractCodeFromInput(raw: string, expectedState: string): string {
  const line = raw.trim().replace(/^["']|["']$/g, "");
  if (!line) throw new Error("Empty paste");
  if (line.startsWith("http://") || line.startsWith("https://")) {
    const u = new URL(line);
    const err = u.searchParams.get("error");
    if (err) {
      throw new Error(`OAuth error in URL: ${err} ${u.searchParams.get("error_description") || ""}`.trim());
    }
    const code = u.searchParams.get("code");
    const state = u.searchParams.get("state");
    if (!code) throw new Error("Pasted URL missing ?code= — Authorize again and copy the FULL address bar URL");
    if (state && state !== expectedState) throw new Error("OAuth state mismatch — use the URL from THIS CLI run");
    return code;
  }
  // bare code
  if (/^[A-Za-z0-9._\-/+=]+$/.test(line) && line.length >= 8) return line;
  throw new Error("Paste the full redirect URL (…?code=…&state=…) or the code alone");
}

function pasteDropPath(): string {
  return path.resolve(process.cwd(), "data", ".tiktok_oauth_paste.txt");
}

/** Prefer file drop (works without TTY); also accept stdin paste when available. */
function waitForPastedCode(expectedState: string, timeoutMs: number): Promise<string> {
  const drop = pasteDropPath();
  fs.mkdirSync(path.dirname(drop), { recursive: true });
  try {
    if (fs.existsSync(drop)) fs.unlinkSync(drop);
  } catch {
    /* ignore */
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearInterval(poll);
      try {
        rl?.close();
      } catch {
        /* ignore */
      }
      fn();
    };

    const timer = setTimeout(() => {
      finish(() =>
        reject(
          new Error(
            `Timed out waiting for callback URL (${timeoutMs / 1000}s). Paste full ?code= URL into ${drop}`
          )
        )
      );
    }, timeoutMs);

    const tryRaw = (raw: string, source: string) => {
      try {
        const code = extractCodeFromInput(raw, expectedState);
        console.log(`[tiktok-oauth] code accepted from ${source}`);
        finish(() => resolve(code));
      } catch (e) {
        console.error(`[tiktok-oauth] bad paste (${source}):`, e instanceof Error ? e.message : e);
      }
    };

    const poll = setInterval(() => {
      try {
        if (!fs.existsSync(drop)) return;
        const raw = fs.readFileSync(drop, "utf8").trim();
        if (!raw) return;
        tryRaw(raw, drop);
      } catch {
        /* ignore transient */
      }
    }, 500);

    console.log("");
    console.log("[tiktok-oauth] After Authorize, browser opens Redirect URI (may be 404 — OK).");
    console.log("[tiktok-oauth] Copy the FULL address bar URL (?code=…&state=…) and either:");
    console.log(`  1) Save it as one line into: ${drop}`);
    console.log("  2) Or paste here and press Enter:");

    let rl: readline.Interface | null = null;
    if (process.stdin.isTTY) {
      rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question("> ", (answer) => tryRaw(answer, "stdin"));
    } else {
      console.log("[tiktok-oauth] (no TTY — use the paste file only)");
    }
  });
}

function waitForOAuthCodeLocal(redirectUri: string, expectedState: string, timeoutMs: number): Promise<string> {
  const u = new URL(redirectUri);
  const port = Number(u.port || (u.protocol === "https:" ? 443 : 80));
  const pathname = u.pathname || "/";

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || "/", `${u.protocol}//${u.host}`);
        if (reqUrl.pathname !== pathname) {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Not found");
          return;
        }
        const err = reqUrl.searchParams.get("error");
        const errDesc = reqUrl.searchParams.get("error_description");
        if (err) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(`<h1>TikTok OAuth failed</h1><pre>${err}: ${errDesc || ""}</pre>`);
          server.close();
          reject(new Error(`OAuth error: ${err} ${errDesc || ""}`.trim()));
          return;
        }
        const code = reqUrl.searchParams.get("code");
        const state = reqUrl.searchParams.get("state");
        if (!code) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end("<h1>Missing code</h1>");
          return;
        }
        if (state !== expectedState) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end("<h1>State mismatch</h1>");
          server.close();
          reject(new Error("OAuth state mismatch"));
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(
          "<h1>TikTok connected</h1><p>Tokens saved. You can close this tab and return to MathBits.</p>"
        );
        server.close();
        resolve(code);
      } catch (e) {
        server.close();
        reject(e);
      }
    });

    const timer = setTimeout(() => {
      server.close();
      reject(new Error(`Timed out waiting for TikTok OAuth callback (${timeoutMs / 1000}s)`));
    }, timeoutMs);

    server.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });

    server.listen(port, u.hostname === "localhost" ? "127.0.0.1" : u.hostname, () => {
      console.log(`[tiktok-oauth] listening for callback on ${redirectUri}`);
    });

    server.on("close", () => clearTimeout(timer));
  });
}

async function main(): Promise<void> {
  loadTikTokEnv();
  const adapter = new TikTokOAuthAdapter();
  if (!adapter.isConfigured()) {
    throw new Error("Missing TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET in server/.env");
  }

  const redirectUri = resolveRedirectUri();
  // Portal Sandbox currently registers the GitHub Pages legal URL as Login Kit redirect.
  // Local 8787 only works AFTER that exact URI is also added + Apply changes on Portal.
  if (isLocalRedirect(redirectUri)) {
    console.log(
      "[tiktok-oauth] NOTE: if TikTok shows redirect_uri error, Portal has NOT registered this localhost URI yet."
    );
    console.log(
      "[tiktok-oauth] Fallback: set TIKTOK_REDIRECT_URI to the EXACT Login Kit Redirect URI shown on Portal (often the GitHub Pages URL), re-run, then paste callback URL."
    );
  }
  const state = crypto.randomBytes(16).toString("hex");
  const { url: authUrl, codeVerifier } = adapter.beginAuthorization(state, redirectUri);
  const storePath = resolveTikTokTokenStorePath();
  const local = isLocalRedirect(redirectUri);

  console.log("[tiktok-oauth] redirect_uri =", redirectUri);
  console.log("[tiktok-oauth] token store  =", storePath);
  console.log("[tiktok-oauth] PKCE S256 enabled");
  console.log("[tiktok-oauth] mode =", local ? "local-listener" : "paste-callback-url");
  console.log("[tiktok-oauth] open this URL, login as sandbox target user xnct.official, Authorize:");
  console.log(authUrl);

  try {
    await openBrowser(authUrl);
  } catch {
    console.log("[tiktok-oauth] could not auto-open browser — paste the URL above into Chrome");
  }

  const code = local
    ? await waitForOAuthCodeLocal(redirectUri, state, 5 * 60 * 1000)
    : await waitForPastedCode(state, 10 * 60 * 1000);

  console.log("[tiktok-oauth] code received — exchanging…");
  const tokens = await adapter.exchangeCode(code, redirectUri, { codeVerifier });
  saveTikTokTokens(storePath, {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
  });

  const legacy = path.resolve(path.dirname(storePath), ".tiktok_access_token");
  if (fs.existsSync(legacy)) {
    fs.unlinkSync(legacy);
    console.log("[tiktok-oauth] removed legacy", legacy);
  }

  console.log("[tiktok-oauth] OK — saved access+refresh to", storePath);
  console.log(
    "[tiktok-oauth] expiresAt =",
    tokens.expiresAt ? new Date(tokens.expiresAt).toISOString() : "(unknown)"
  );
}

main().catch((err) => {
  console.error("[tiktok-oauth] FAILED:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
