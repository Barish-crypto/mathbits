# AI Knowledge Universe — Known Limitations

Updated: 2026-12-14 Asia/Saigon (UTC+7)

## Autonomous Universal Education Creator (M8.11, lát cắt 1–6)

- **Đường thật:** M8.11 là orchestrator duy nhất: TopicBrief (cổng bằng chứng) → DesignPlan (format A/B/C, storyboard) → M8.10 compose nhận storyboard directive (scene count/timing/representation lái scene thật qua adapter M8.7: gộp/tách scene nguồn, giữ model binding thật) → M8.9 render → QAReport 100 điểm + repair tối đa 3 vòng giữ best-so-far → MP4 + cover/caption/provenance. Publishable cần ≥85 và đủ bằng chứng bắt buộc; thiếu evidence trần điểm 84.
- **Chủ đề general:** ngoài curated/executable đi general research có nguồn thật (OpenAlex/Crossref, `RESEARCH_LIVE=0` tắt) → `sourced_research`/`explainer_only` Format C. Đủ chuẩn cần ≥2 claim dùng được từ ≥2 nguồn độc lập và confidence ≥0,5; yếu/mâu thuẫn/không nguồn thì refuse, không hạ chuẩn gate. Claim sourced tiếng Anh được bản địa hóa sang tiếng Việt bằng free LLM + validator số liệu/thuật ngữ khóa; không có LLM hoặc bản dịch bị loại thì giữ nguyên văn và QA/provenance đánh dấu `unlocalized`.
- **Giới hạn compose còn lại:** adapter gộp/tách scene template của M8.7 chứ không sinh visual mới theo từng scene plan; representation lái `visualizationType`/experienceType và chữ trên hình, nhưng hình mô phỏng vẫn do engine/model nguồn quyết định. Scene plan nhiều hơn compose sẽ dùng lại model binding của scene nguồn.
- **Golden topics:** harness contract 18 chủ đề đa domain + bẫy (`server/src/m811/goldenTopics.ts`, fixture không mạng/render) chạy trong test/CI. Nó đo cổng hiểu đúng/thiết kế/QA, không thay nghiệm thu MP4 thật.
- **Chưa xác nhận:** job end-to-end thật trên Windows (render + QA + repair trên máy người dùng), full test suite trong CI, và chỉ số TikTok thật cho vòng lặp format. OCR/vision/loudness phụ thuộc công cụ/provider trên máy; thiếu thì layer UNAVAILABLE trung thực, không giả PASS.

## Product focus (post M30.4.5 refocus)

- Primary product is **Algorithm Reels → TikTok** (Create / Jobs / Render / Publish).
- Knowledge learning pages (Teacher, Graph, Explore, Research) remain in the repo but are **not** in primary nav.
- Algorithm topic chips are content-title helpers for video scripts — not a tutoring product.

## M30.4.5 Website Experience

- Primary Discover nav only lists real backends; Simulations / Learning Paths / Experiments / My Learning hubs are **not** shipped as empty pages.
- Light theme CSS variables exist; UI toggle not shipped.
- Ops/Intelligence pages largely retain older gray styling (functional, not fully restyled).
- Graph Explorer remains list/detail (no force-directed canvas).
- Home First Load JS ~90.7 kB (build report); Lighthouse score not claimed without a measured run.
- Search history is local browser storage only.

## M30.4 AI Teacher

- Deterministic offline path is primary; FreeLLM enrichment is optional (`TEACHER_LIVE`) and never treated as scientific evidence.
- Topic depth is strongest on seeded bundles (Gradient Descent, Bubble Sort, Evolution, Newtonian intro); other topics get generic scaffolding + explicit uncertainty.
- Misconception detection is pattern/evidence based — not a clinical or psychometric diagnosis.
- Single correct answers are **capped**; mastery requires repeated demonstrated evidence.
- Lesson time estimates are approximate; no fake progress meters in UI.
- Streaming token UI is not implemented (turn-based APIs only).
- Spaced-review strategy is registered; no productized calendar/daemon yet.
- Experimental/sim teaching depends on M30.1 KO sims when present — Teacher does not invent lab results.

## M30.3 Knowledge Graph

- Seed subgraph is **educational** (Gradient Descent cluster); not a complete science graph.
- Seed edges are STRONGLY_SUPPORTED / PARTIALLY_SUPPORTED / UNVERIFIED — **not VERIFIED**.
- Explorer is list/detail based; no force-directed canvas library in M30.3.
- `workspaceId` exists but fine-grained per-edge ACL is not fully productized.
- Research→edge attachment is heuristic and never auto-escalates verification.

## M30.2 Research Intelligence

- **Not a full-text library.** OpenAlex/Crossref return metadata and abstracts when available; PDFs are not ingested.
- **Claim extraction is rule-based**, not an LLM claim miner — may miss nuanced claims or split awkwardly.
- **Live adapters need network**; default UI prefers local corpus. Set live mode only when intended (`preferLocalOnly: false`, `RESEARCH_LIVE` not `0`).
- **Semantic Scholar / PubMed / DOAJ** adapters are not implemented.
- **Contested nutrition stub** in local corpus is for contradiction tests only — not medical advice.
- **Cached research jobs are not permanently current** (`data/research/`).

## M30.1 Knowledge Architecture

- **Not a complete knowledge universe.** Taxonomy lists 12 domains; Computer Science → Sorting seeds **Merge Sort**, Bubble Sort, and Binary Search as executable engines — other domains remain contracts/scaffolding.
- **Scientific / multi-domain viz (M4.2):** `server/src/domains/` has deterministic producers (quadratic, projectile, DNA, H₂O, circular orbit, neural forward). Inventory status **C** (partial) — not a full multi-physics kernel; engineering/geography/economics remain UNSUPPORTED. **IMPLEMENTED concepts wire into Create** via `attachDomainVisuals` (music_only · ~20–25s); algorithm topics still use `algorithm_viz`. `SimulationSpec.scientificallyValidated` for M30.1 KO seeds stays conservative.
- **M4.2 independent media audit (2026-12-09, read-only):** prior A/B/C finals (voice-era) showed audio~26s < video 45s and ~227–252 kbps. Lab script since updated to **music_only + apad** and domain clip `-b:v 2.5M` — re-verify by operator local run. Package: `server/outputs/m42/independent-audit/`. Human VO quality **not** auto-verified.
- **M30.5** (Knowledge Universe execution engines wave) is **not started**.
- **No knowledge-graph database.** Relations are fields on knowledge objects.
- **M30.1 teacher helpers** remain offline-first KO templates; **M30.4** adds the full orchestrator/session product on top (still not a fine-tuned tutor model).
- **Research provenance for seeds is textbook metadata**, not live PDF/page ingestion. AI text is never stored as `isAiGenerated: false` evidence.
- **MCP is optional.** Basic explain+simulate works with `mcpMock` / local engines. `code_execution` via MCP is forbidden.
- **Video path not auto-wired to simulation steps.** `videoCompat` documents the shared-state rule; free-produce still uses spoken scripts + cinematic direction.
- **Empty target nav pages** (Learning Paths, Experiments, Research Library, …) were intentionally **not** created.

## External integrations (credentials)

- **Social publishing**: OAuth adapters + HTTP authorize/connect/callback + encrypted DB token persistence. Live publish still requires approved apps + real tokens. Without credentials, APIs return `activationRequired` (no fake success). Explicit `PUBLISH_PROVIDER=mock` only for local simulation.
- **AI providers**: LLM gateway fail-closed without keys; process-local `LLM_RATE_LIMIT_PER_MIN` (default 30) refuses further live calls. Missing keys throw unless `*_PROVIDER=mock`.
- **Storage**: Local `./outputs` in mock/local mode. Real S3/R2 uses **AWS SigV4** presigned PUT — **not live-verified** without credentials. Optional `STORAGE_LOCAL_FALLBACK=true` after real failure only.
- **YouTube upload**: Resumable session init exists; completing binary upload needs local video bytes — not claimed as published without that step.

## Platform

- **Windows**: Supported; use absolute `DATABASE_PATH`. FFmpeg via winget user-scope is auto-discovered.
- **Docker**: Optional Hybrid companion only — Native `MO-DASHBOARD.bat` stays first-class (do not force Native→Docker). Hardened multi-stage `server/Dockerfile` (`npm ci` fail-closed, `tsc` → `CMD node dist/index.js`, apt ffmpeg, `/data|/outputs|/uploads`) + root/`server` `.dockerignore` + compose `/health` healthcheck + `COST_MODE=free_only` default. Volumes: `server/data|outputs|uploads`. FE not containerized (Hybrid: Native Next → Docker BE). **GPU/NVENC / in-container `nvidia-smi`: unproven** — no nvidia device block; CPU `libx264` only. **Compose runtime validated only after `scripts/docker-smoke.ps1` (or checklist in `scripts/docker-smoke.md`) has been run on the host** — static file hardening alone is not a smoke pass. See `docs/HYBRID_RUNTIME.md`. SQLite: `scripts/backup-sqlite.ps1` / `scripts/restore-sqlite.ps1` (restore always writes `.bak` before replace).
- **AuthN**: `AUTH_REQUIRED` defaults **true**. HS256 JWT via `JWT_SECRET` (not shared-secret stub). Dashboard must set `BACKEND_API_TOKEN`. Set `AUTH_REQUIRED=false` only for open local debugging. Server binds `127.0.0.1` by default; demo mint (`POST /api/auth/token`) is loopback-only and auto-disables when `HOST` is non-loopback unless `DEMO_AUTH_ENABLED=true` is set explicitly.
- **AuthZ**: Multi-tenant scoping by JWT `sub` on jobs / render / qa / publishing / stats / social accounts / analytics snapshots. Cross-tenant → **404**. Role `admin` bypasses tenant filter; demo mint cannot issue admin unless `DEMO_AUTH_ALLOW_ADMIN=true`. Open mode (`AUTH_REQUIRED=false`) remains global for local debug.
- **Secrets**: Startup `auditSecrets()` warns on placeholder JWT/ENCRYPTION, `DEMO_AUTH_ENABLED`, `DEMO_AUTH_ALLOW_ADMIN`, explicit `CORS_ORIGIN=*`. Providers API redacts ciphertext. Prefer 64-hex `ENCRYPTION_KEY`. Never commit `.env`. `MO-DASHBOARD.bat` contains no literal secrets: on first run it generates fresh random `JWT_SECRET`/`ENCRYPTION_KEY` into gitignored `server/data/.secrets.local.bat` and re-mints the dashboard token each launch. The secret values previously committed in the launcher are retired/compromised (still present in Git history until a history purge) and must never be reused; because `ENCRYPTION_KEY` changed, OAuth tokens encrypted with the old key can no longer be decrypted — reconnect TikTok/platform accounts once.
- **CORS / headers**: Default origin `http://127.0.0.1:3002` when unset (MO-DASHBOARD FE); security headers always on. Wildcard only if explicitly set.
- **Rate limit**: In-memory / single-process (`RATE_LIMIT_ENABLED=true` default).

## Frontend

- **Dashboard**: Next.js 14 with 8+ pages; API routes proxy to backend `:3000` with Bearer when configured. Rendering page supports **Retry** for failed/cancelled jobs.
- **Legacy client**: Vite app removed in `47414cb`. `video/client` is an empty directory with no tracked files. The UI is the Next.js dashboard (`dashboard/`; see `SYSTEM_ARCHITECTURE.md`).
- Home dashboard stats are **live** from `GET /api/stats` (tenant-scoped when AuthN on).

## Pipeline completeness

- `executePipeline` runs the **9-agent free-produce spine** through analytics. Social publish is via `/api/publish` + `publishing/` (not a pipeline agent).
- Free Create path uses `executePipeline({ freeOnlyLive: true })` — creative agents call FreeLLM when available (template fallback). Default audio is `music_only` (visualize + animation + music; no voice).
- **Epic BGM chain:** local `server/data/music/` (Pixabay epic beds first) → Epidemic Sound MCP → FFmpeg lavfi. Pixabay has no music API — tracks are manual CDN downloads with `pixabay/ATTRIBUTION.json`. Set `EPIDEMIC_MUSIC_FIRST=1` to try Epidemic before local. HQ Epidemic `DownloadRecording` needs a subscription; LQ preview may mark `commercialUse=false`.
- **Music↔motion sync** aligns RMS energy peaks to shot accents (`musicMotionSync.ts`). Not a full DJ beat-grid / onset ML model — long held algorithm frames can still feel off-beat.
- **Algorithm boards** mark real state deltas with on-board **DOI** rings/labels (value change or new highlight) — not invented indexes.
- **Free image soft caps:** see `docs/FREE_IMAGE_SOFT_CAPS.md` (FreeLLM image soft daily default 10; Pollinations preferred near exhaustion; 402 → 120s cooldown; ffmpeg bright stills, never black).
- Daily scheduler pauses on quota/429/402/exhausted; resume via `POST /api/scheduler/daily/resume`. Background loop only when `DAILY_AUTO_PRODUCE=1`.

## Cinematic direction (M30.1)

- **No vision model.** Asset relevance is lexical: Pixabay tags / Pexels alt text against a hand-built concept lexicon (~140 concepts). Homonyms and loose tags still slip through (e.g. "wasted money" → waste bins). QA cannot see image meaning; `cinematic_qa.json` lists what it could not evaluate.
- **Motion is 2D on stills.** Stock and AI stills get a sub-pixel perspective camera (`2d_transform`) or a two-layer card (`2_5d_parallax`). Only procedural plates (M19 software raster: simple geometry, not topic-specific) are `true_3d`. Crops on stills are capped at 1.5× so tight shot types depend on the asset, not on zoom.
- **Framing is centre/thirds based**, not saliency-aware: a landscape photo cropped to 9:16 can lose its subject.
- **Colour consistency across mixed stock is weak** (benchmark 0.48 vs 0.63 for 3 legacy stills); the shared grade plus a per-still gamma pull toward mid-grey (gamma 0.75–1.35, half the gap) reduces but does not remove drift. White-background product shots stay bright because gamma keeps whites white.
- **Voice overshoot is tempo-fitted, capped at 1.12×.** A voice more than ~12% past the render cap (request + 0.8s) still loses its tail.
- **Caption chunking is lexical.** Cues are ≤2 lines of 26 chars, but a cue can still break inside a phrase ("trước khi vào, bật ẩn | video…").
- **Re-producing a topic is redirected.** `free-produce` swaps a topic that is too close to a prior production for a fresh brand topic, so before/after comparisons need a reworded topic.
- **Pexels key absent on this host**; stock is Pixabay only. Pollinations AI fallback hits 402/503 quota; then shots fall back to partially relevant stock (score ≥ 0.15) or a procedural plate.
- **Script quality is upstream.** When FreeLLM is unavailable the template script can be awkward; the director segments and illustrates whatever script it receives.
- **Render cost:** ~22–24s per 15s reel on the Xeon host (clips ~15s, assembly ~2.5s, finish ~4.5s) vs ~13.5s legacy; plus ~5–10s stock retrieval. NVENC is used for intermediates after a runtime probe; the final encode follows `RENDER_VIDEO_ENCODER`.
- **Legacy replay outside the backend** (drawtext without fonts) yields 11.4s from a 15.8s plan with both the committed and the current `ffmpegRenderer.ts`; pre-existing, not a regression.

## Testing / performance

- Automated suite under `server/src`: **98** `*.test.ts` files, `npm test` reports **803** tests, all passing (2026-12-07). Coverage includes AuthZ / IDOR / demo-mint guard / FE smoke / provider NaN guards / secrets audit. Count drifts as later waves land; re-count with `rg -c '^\s*it\('` before release notes.
- Light local load scripts may exist under nightly notes — “100 videos/day” remains an architectural target.
- Live FreeLLMAPI / S3 / social OAuth calls are **not** exercised without secrets.
- 15s acceptance (2026-12-07) ran while FreeLLM was on cooldown (scripts from `content_intelligence`), all on the brand auto-picked topic; none of those scripts promised a numbered list, so live `list_coverage_gap` enforcement is covered by unit tests only.

## Remaining production blockers

1. Real credentials for LLM / image / voice / video / S3 / social apps
2. Distributed rate limit / HA (Postgres/Redis) not enabled
3. YouTube binary resumable upload completion
4. Live FreeLLM / S3 / social verification still outstanding on this machine
