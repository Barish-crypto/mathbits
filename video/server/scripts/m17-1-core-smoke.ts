import fs from "node:fs";
import { getPromptIntelligenceCore } from "../src/prompts/promptIntelligenceCore.js";

const src = fs.readFileSync(new URL("../src/workflows/freeLivePipeline.ts", import.meta.url), "utf8");
if (!src.includes("getPromptIntelligenceCore")) throw new Error("freeLivePipeline missing Core invoke");
if (!src.includes("promptCraftHint")) throw new Error("VS hook missing");

const pack = await getPromptIntelligenceCore().resolveForPipeline({
  topic: "m17.1 smoke",
  language: "vi",
  forceMock: true,
  skipCache: true,
});

console.log(
  JSON.stringify(
    {
      sourceUsed: pack.provenance.sourceUsed,
      mcpMock: pack.provenance.mcpMock,
      spendCents: pack.provenance.spendCents,
      hintKeys: Object.keys(pack.hints).filter((k) => (pack.hints as Record<string, unknown>)[k]),
      freeLiveWired: true,
      vsHookWired: true,
    },
    null,
    2
  )
);
