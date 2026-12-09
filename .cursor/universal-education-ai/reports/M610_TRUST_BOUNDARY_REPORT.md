# M6.10 — Trust Boundary Report (Phase A)

| Boundary ID | Boundary Crossing | Untrusted Side | Trusted Side | Enforced Controls |
|---|---|---|---|---|
| **TB-01** | Browser → Dashboard (`:3002`) | User input (topics, queries, headers, URLs) | Next.js App Router & API Proxies | Input encoding (`encodeURIComponent`), strict React escaping, same-origin proxy |
| **TB-02** | HTTP Client → Backend API (`:3000`) | Arbitrary HTTP requests, headers, JSON bodies | Node HTTP server (`index.ts`) + `m69/router.ts` | CORS, security headers, 2 MB body cap, rate limit, HS256 JWT + mandatory `exp` + revocation, strict JSON Content-Type, header CR/LF sanitization |
| **TB-03** | Authenticated User A ↔ User B | User A's JWT (`role: owner` or `viewer`) | User B's Jobs, Workflows, Artifacts, Logs, Traces, Events | Explicit owner check (`owner_id === user.id \|\| role === "admin"`), 403 `PERMISSION_DENIED` |
| **TB-04** | API Layer → Filesystem (`outputs/`) | Artifact IDs, Job IDs, filenames | Local CAS & `outputs/` tree | `isValidSafeId()`, lexical containment, `fs.realpathSync()` symlink guard, streamed `fs.createReadStream` |
| **TB-05** | Production Engine → Subprocesses | Topics, text cues, render parameters | Local OS (`ffmpeg`, `ffprobe`) | Argument arrays (`execFile`/`spawn`, ZERO `shell: true`), binary allowlist, sanitized child env (no secrets), timeouts |
| **TB-06** | External Research / Model Output → Pipeline | Web/text snippets, citations, LLM responses | Scientific QC, Workflow, System Policy | Untrusted-text prompt-injection neutralization, SSRF/DOI citation check, deterministic gate blocking privileged directives |
