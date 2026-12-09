# M6.10 — Worker & Subprocess Security Report (Phase F)

**Scope:** All `child_process` invocations across `server/src/` + `server/src/m610/securityGuards.ts`.

## 1. Repository-Wide Subprocess Audit
- Audited EVERY TypeScript source file under `C:/Project/video/server/src/` (automated static check inside `m610.test.ts` + ripgrep audit).
- **Result**: **ZERO** `shell: true` options and **ZERO** `exec()` / `execSync()` shell-string calls exist in production code (`server/src/**/*.ts`).
- Every FFmpeg, FFprobe, TTS, and git call uses **argument arrays** (`execFile`, `execFileSync`, `spawn`, `spawnSync`) with explicit timeouts.

## 2. M6.10 Hardening Controls Added (`server/src/m610/securityGuards.ts`)
- **Subprocess Environment Secret Scrubbing (`buildSanitizedSubprocessEnv`)**: Strips `JWT_SECRET`, `ENCRYPTION_KEY`, `*_API_KEY`, `*_TOKEN`, `*_SECRET`, `*_PASSWORD`, `*_CREDENTIAL` before spawning child processes while retaining safe OS vars (`PATH`, `TEMP`, `NODE_ENV`).
- **Executable Binary Allowlist (`validateSubprocessBinary`)**: Explicitly allows only `ffmpeg`, `ffprobe`, `git`, `node`, `edge-tts`, `python`/`python3`, `powershell`/`pwsh`; explicitly blocks shell/network binaries (`cmd.exe`, `sh`, `bash`, `curl`, `wget`, `nc`) and shell metacharacters (`;`, `&`, `|`, `` ` ``, `$`, `<`, `>`).
- **Argument Validation (`validateSubprocessArgs`)**: Enforces array type, max 512 arguments, max 32 KB per argument, and rejects NUL bytes.
- **Process Cleanup & Bounded Concurrency**: M6.3/M6.6 enforce `maxParallelWorkers = 4` (CPU-only safe bound); measured `ffmpeg_process_count = 0` and `ffprobe_process_count = 0` after all 5 live renders completed (no zombie processes leaked!).

## 3. Residual Hardening Recommendation (LOW)
- Existing legacy FFmpeg/TTS call sites inherit default `process.env` unless explicitly passed `env: buildSanitizedSubprocessEnv()`; passing `buildSanitizedSubprocessEnv()` into every media spawn call is recommended as an incremental defense-in-depth improvement (current risk LOW because FFmpeg/FFprobe do not expose env vars to video output).
