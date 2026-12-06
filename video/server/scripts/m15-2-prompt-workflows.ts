/**
 * M15.2 — run 3 Prompt Intelligence workflows (+ optional live MCP survey).
 * Usage:
 *   npx tsx scripts/m15-2-prompt-workflows.ts
 *   npx tsx scripts/m15-2-prompt-workflows.ts --mock
 *   npx tsx scripts/m15-2-prompt-workflows.ts --live
 * Never prints full API key — fingerprint only.
 */
import fs from "node:fs";
import path from "node:path";
import { getPromptsApiKey, promptsKeyStatus, fingerprintPromptsKey } from "../src/prompts/promptsKey.js";
import { getPromptsChatMcp } from "../src/prompts/promptsChatMcp.js";
import { runAllPromptWorkflows } from "../src/prompts/workflows.js";

async function main() {
  const args = new Set(process.argv.slice(2));
  const forceMock = args.has("--mock");
  const forceLive = args.has("--live");
  const mock = forceMock || (!forceLive && (process.env.PROMPTS_MCP_MODE || "").toLowerCase() === "mock");

  // Hydrate key from gitignored file if present
  const key = getPromptsApiKey();
  const ks = promptsKeyStatus();
  console.log("[M15.2] keyPresent=", ks.present, "fingerprint=", ks.fingerprint || "(none)", "source=", ks.source);
  if (key && ks.fingerprint) {
    // sanity: fingerprint helper matches
    console.log("[M15.2] fingerprintCheck=", fingerprintPromptsKey(key) === ks.fingerprint);
  }

  const client = getPromptsChatMcp(mock ? { mock: true } : undefined);
  console.log("[M15.2] surveying MCP mock=", client.isMock());
  const survey = await client.survey();
  const surveyPath = path.resolve(
    process.cwd(),
    "outputs",
    "free",
    "m15-2-mcp-survey.json"
  );
  fs.mkdirSync(path.dirname(surveyPath), { recursive: true });
  fs.writeFileSync(
    surveyPath,
    JSON.stringify(
      {
        ...survey,
        // belt-and-suspenders: never persist raw key
        note: "fingerprint only",
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(
    "[M15.2] survey liveOk=",
    survey.liveOk,
    "tools=",
    survey.toolCount,
    "server=",
    survey.serverName,
    survey.serverVersion,
    "→",
    surveyPath
  );

  const topic =
    process.env.M15_2_TOPIC ||
    "Giải thích WebAssembly cho beginners — short form hook + script";
  const { results, outPath, spendCents } = await runAllPromptWorkflows({
    topic,
    language: "vi",
    mock,
    saveRemote: false,
  });

  console.log("[M15.2] workflows:");
  for (const r of results) {
    console.log(`  - ${r.workflow}: ok=${r.ok} · ${r.summary}${r.error ? ` · err=${r.error}` : ""}`);
  }
  console.log("[M15.2] spendCents=", spendCents, "artifact=", outPath);
  const ok = results.every((r) => r.ok) && survey.liveOk;
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error("[M15.2] failed", e instanceof Error ? e.message : e);
  process.exit(1);
});
