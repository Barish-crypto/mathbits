# MILESTONE 15.2 — Prompt Intelligence & prompts.chat MCP

**Updated:** 2026-12-06 ~10:20 Asia/Saigon (UTC+7)  
**Branch:** `cursor/m15-2-prompt-intelligence-mcp-5095` — **local only, not pushed**  
**Cost:** `$0` · `COST_MODE=free_only` · `spentCents=0` · no publish / no deploy

## Verdict

**M15.2 COMPLETE locally.** Live prompts.chat MCP connected (HTTP JSON-RPC, protocol `2025-11-25`, server `prompts-chat@1.1.0`, **17 tools**). Prompt Intelligence discovers → ranks → sanitizes → wires craft hints into Scriptwriter/Storyboard. Dashboard `/prompts` + APIs + 3 workflows verified. API key stored **only** in gitignored `server/data/.prompts_chat_mcp_key` — fingerprint **`pchat_f0fe…d4`** (full key never logged/committed).

## Security

| Control | Status |
|---------|--------|
| Key file gitignored | ✅ `.prompts_chat_mcp_key` |
| MO-DASHBOARD.bat hydrate | ✅ loads file → `PROMPTS_API_KEY` without echoing value |
| Fingerprint-only logs | ✅ `pchat_f0fe…d4` |
| Redaction helpers | ✅ `redactSecrets` / `redactMeta` |
| External prompt sanitize | ✅ strips ignore-instructions / jailbreak markers |
| MCP tool allowlist | ✅ search/get/save + skills/bots/teams read paths |
| Encrypted provider keys | unchanged (OAuth AES-GCM path preserved) |

## MCP survey (live)

| Field | Value |
|-------|-------|
| Endpoint | `https://prompts.chat/api/mcp` |
| Transport | **http-jsonrpc-stateless** (POST, plain JSON; no SSE session) |
| Protocol | `2025-11-25` |
| Server | `prompts-chat` `1.1.0` |
| Auth | `PROMPTS_API_KEY` header (also Bearer / x-api-key) |
| Tools | 17 — `search_prompts`, `get_prompt`, `save_prompt`, skills/bots/teams… |
| Live | ✅ `liveOk=true` |
| Key | present · fingerprint `pchat_f0fe…d4` · source env/file |

Artifact: `server/outputs/free/m15-2-mcp-survey.json`

## Delivered

| Area | Status | Notes |
|------|--------|-------|
| MCP connector | ✅ | `server/src/prompts/promptsChatMcp.ts` |
| Key hydration | ✅ | `promptsKey.ts` + MO-DASHBOARD.bat |
| Prompt Intelligence | ✅ | discover/rank/sanitize/hints |
| Local library | ✅ | seed + cache/curate |
| Security | ✅ | redaction + sanitize + allowlist |
| Agent wiring | ✅ | Scriptwriter + Storyboard (`AGENT_PROMPT_INTEL=auto\|live\|off`) |
| API | ✅ | `/api/prompts/status\|search\|library\|plan` |
| Dashboard `/prompts` | ✅ | status, search, 3 workflows |
| 3 workflows | ✅ | discoverAndRank · enrichAgents · curateLibrary |
| Tests | ✅ | **239/239** · tsc 0 |
| Preserve M13–M15.1 | ✅ | no wipe · no push · no publish |

## Workflows (live, $0)

Topic: `short form video script hook`

| Workflow | OK | Notes |
|----------|----|-------|
| discoverAndRank | ✅ | mcpConnected · 2 hits (local short-form seeds ranked high) |
| enrichAgents | ✅ | script/visual/hook sanitized hints |
| curateLibrary | ✅ | local id `curated-local-script-vn-1` · library=9 |

Artifact: `server/outputs/free/m15-2-prompt-workflows.json`

## Architecture (new)

```
server/src/prompts/
  types.ts · promptsKey.ts · promptSecurity.ts · promptsChatMcp.ts
  localLibrary.ts · promptIntelligence.ts · workflows.ts · prompts.test.ts
server/scripts/m15-2-prompt-workflows.ts
dashboard/src/app/prompts/page.tsx
dashboard/src/app/api/prompts/{status,search,library,plan}/route.ts
```

## Rules followed

- $0 / free_only · MCP public free tier  
- Never print/commit full `pchat_` key — fingerprint only  
- No push · no publish · no deploy  
- M13 Visual / M14 Audio / M15 Content / M15.1 Quality preserved  

## Reproduce

```bash
cd server
# key already in gitignored server/data/.prompts_chat_mcp_key
npx tsx --test src/**/*.test.ts
npx tsc --noEmit -p tsconfig.json
npx tsx scripts/m15-2-prompt-workflows.ts --live
```

## Residual

- prompts.chat corpus skews coding/skills; short-form video hits often lean on local seeds — ranking still merges MCP + local.  
- Agent hot path defaults `AGENT_PROMPT_INTEL=auto` (mock+local, no network). Set `live` for production MCP enrichment.  
- `save_prompt` remote curate opt-in via `saveRemote: true` (private by default); live run used local-only curate.
