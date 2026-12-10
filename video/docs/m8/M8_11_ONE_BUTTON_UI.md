# M8.11 — Absolute One-Button Website UI

## Non-Negotiable UI Contract

Both normal user-facing creation entry points — **`/`** (`dashboard/src/app/page.tsx`) and **`/create`** (`dashboard/src/app/create/page.tsx`) — render **only** `M811AutonomousCreator.tsx`, paired with a minimal zero-button `AppNav` bar.

### Verified Live Browser DOM Audit (`http://127.0.0.1:3002/` and `/create`)

| DOM Metric | Measured Value | Requirement |
|---|---:|---|
| `<button>` count | **1** | Exactly 1 |
| `<button>` label | **`CREATE`** | Must be `CREATE` |
| `<input>` count | **0** | Must be 0 |
| `<textarea>` count | **0** | Must be 0 |
| `<select>` count | **0** | Must be 0 |
| `<form>` count | **0** | Must be 0 |
| Competing Start/Generate/Render/Publish/Export buttons | **0** | Must be 0 |

### Permitted Informational-Only Surfaces

1. **Minimal System Status:** `STATUS: IDLE | <stage>`, `Completed`, `Skills Ready: 17/17`, `Local / Free Policy · $0 Paid APIs`.
2. **Real Stage-Based Progress:** Driven strictly by actual persisted backend `M811JobState` transitions (zero fake percentage bars).
3. **Verified Result Preview:** Selected topic & rationale, semantic concepts, M8.8 quality verdict & evidence coverage, executed models & Skills, embedded `<video controls>` player for the validated 9:16 MP4, and read-only SHA-256 artifact links.
4. **Error & Recovery Banner:** Clear stage, code, reason, and recoverability note when a job fails or is blocked.
5. **Informational Creation History:** Read-only table of past autonomous runs (topic, date, status, quality, artifacts, notes/errors).
