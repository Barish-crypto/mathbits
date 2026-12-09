# M6.2 API Integration & Security Report (Phase M)

**Source:** `C:/Project/video/server/src/api/routes.ts`  
**Tests:** `src/m62/m62.test.ts` ("Phase M — API Authorization, Validation, Path Safety & Sanitization")

## Endpoints Mounted Under `/api/m6/workflows/*`

| Method & Path | Role & Ownership Enforcement | Purpose |
|---|---|---|
| `GET /api/m6/workflows/templates` | `requireAuth` (any authenticated role) | List all 8 versioned templates + 3 subworkflows |
| `GET /api/m6/workflows/definitions/:id` | `requireAuth`, `isValidSafeId` | Inspect workflow definition + validation summary |
| `POST /api/m6/workflows/validate` | `requireAuth`, non-viewer (`403` for `viewer`) | Validate template or custom workflow DAG |
| `GET /api/m6/workflows/executions` | `requireAuth`, filtered by `authorizeM6JobAccess` | List persisted executions visible to caller |
| `POST /api/m6/workflows/executions` | `requireAuth`, non-viewer (`403` for `viewer`), job ownership verified | Create/reuse M6.1 job & start real workflow execution |
| `GET /api/m6/workflows/executions/:id` | `requireAuth`, `isValidSafeId`, `authorizeM6JobAccess` | Fetch sanitized execution state & checkpoints |
| `GET /api/m6/workflows/executions/:id/history` | `requireAuth`, `isValidSafeId`, `authorizeM6JobAccess` | Fetch append-only workflow event history |
| `GET /api/m6/workflows/executions/:id/nodes/:nodeId` | `requireAuth`, `isValidSafeId`, `authorizeM6JobAccess` | Inspect node attempts, artifacts & outputs |
| `POST /api/m6/workflows/executions/:id/action` | `requireAuth`, non-viewer (`403` for `viewer`), `authorizeM6JobAccess` | `pause` / `resume` / `cancel` / `retry_node` |

## Security Proofs Verified

- Unauthenticated requests rejected with HTTP `401`.
- `viewer` role mutation attempts (`POST /validate`, `POST /executions`, `POST /action`) rejected with HTTP `403`.
- Cross-tenant ownership enforced via M6.1 `authorizeM6JobAccess()` (`403` on foreign job/execution IDs).
- Path traversal IDs (`../etc/passwd`, `bad/id`) rejected with HTTP `400`.
- `sanitizeExecutionForApi()` strips `local_path` / `file_path` / `mp4_path` / `work_dir` fields and redacts tokens/keys before serialization.
