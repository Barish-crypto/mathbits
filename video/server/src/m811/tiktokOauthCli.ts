/**
 * One-shot TikTok OAuth → save server/data/.tiktok_tokens.json
 *
 * Usage (from video/server):
 *   npx tsx src/m811/tiktokOauthCli.ts
 *
 * Opens Login Kit, catches redirect on TIKTOK_REDIRECT_URI / OAUTH_REDIRECT_URI,
 * exchanges code, writes access+refresh tokens, removes legacy .tiktok_access_token.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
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
    // Prefer a dedicated free port so CLI does not collide with the API on :3000
    "http://127.0.0.1:8787/callback"
  );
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

function waitForOAuthCode(redirectUri: string, expectedState: string, timeoutMs: number): Promise<string> {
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
  const state = crypto.randomBytes(16).toString("hex");
  const { url: authUrl, codeVerifier } = adapter.beginAuthorization(state, redirectUri);
  const storePath = resolveTikTokTokenStorePath();

  console.log("[tiktok-oauth] redirect_uri =", redirectUri);
  console.log("[tiktok-oauth] token store  =", storePath);
  console.log("[tiktok-oauth] PKCE S256 enabled");
  console.log("[tiktok-oauth] opening browser — authorize the TikTok app (video.upload + video.publish)");

  const codePromise = waitForOAuthCode(redirectUri, state, 5 * 60 * 1000);
  try {
    await openBrowser(authUrl);
  } catch {
    console.log("[tiktok-oauth] open browser failed — open this URL manually:\n", authUrl);
  }

  const code = await codePromise;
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
