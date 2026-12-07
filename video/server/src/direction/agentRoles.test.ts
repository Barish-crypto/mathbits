import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AGENT_CATALOG, listAgentClassNames } from "../agents/agentRegistry.js";
import { CINEMATIC_RESPONSIBILITIES, agentLogEntriesFor } from "./agentRoles.js";
import { directSequence } from "./director.js";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const seq = directSequence({
  topic: "cafe mang đi rẻ",
  language: "vi",
  durationSec: 15.2,
  spokenText:
    "Nghe xàm nha — nhưng cafe mang đi rẻ đang phá ngày bạn theo cách này. Cafe mang đi mỗi ngày trông rẻ, nhưng cộng cả tháng thường đắt hơn gói tự pha có chủ đích. Save lại trước khi gọi ly cafe tiếp theo.",
});

describe("CINEMATIC_RESPONSIBILITIES", () => {
  it("covers all 12 logical roles", () => {
    assert.equal(new Set(CINEMATIC_RESPONSIBILITIES.map((r) => r.role)).size, 12);
  });

  it("maps every role onto an existing registry agent with its real stage", () => {
    for (const r of CINEMATIC_RESPONSIBILITIES) {
      const entry = AGENT_CATALOG.find((a) => a.className === r.agent);
      assert.ok(entry, `${r.agent} is not in the registry`);
      assert.equal(entry!.stage, r.registryStage, r.role);
    }
  });

  it("uses the requested owners", () => {
    const owner = (role: string) => CINEMATIC_RESPONSIBILITIES.find((r) => r.role === role)!.agent;
    assert.equal(owner("creative_director"), "ManagerAgent");
    assert.equal(owner("script_narrative"), "ScriptwriterAgent");
    assert.equal(owner("storyboard"), "StoryboardAgent");
    assert.equal(owner("shot_planning"), "StoryboardAgent");
    assert.equal(owner("visual_asset"), "VisualGeneratorAgent");
    assert.equal(owner("continuity"), "CharacterDesignerAgent");
    assert.equal(owner("virtual_production"), "VideoGeneratorAgent");
    assert.equal(owner("camera"), "VideoGeneratorAgent");
    assert.equal(owner("rendering"), "VideoGeneratorAgent");
    assert.equal(owner("audio_editing"), "VoiceEditorAgent");
    assert.equal(owner("cinematic_qa"), "QAInspectorAgent");
  });

  it("only names direction modules that exist", () => {
    for (const r of CINEMATIC_RESPONSIBILITIES) {
      for (const m of r.modules) assert.ok(fs.existsSync(path.join(SRC, m)), `${m} missing`);
    }
  });
});

describe("agentLogEntriesFor", () => {
  const names = new Set(listAgentClassNames());

  for (const phase of ["plan", "assets", "render", "qa"] as const) {
    it(`${phase}: logAgent-shaped entries naming only registry agents`, () => {
      const entries = agentLogEntriesFor(seq, phase);
      assert.ok(entries.length >= 1);
      assert.equal(new Set(entries.map((e) => e.agent)).size, entries.length, "one entry per agent");
      for (const e of entries) {
        assert.ok(names.has(e.agent), e.agent);
        assert.equal(e.stage, `cinematic_${phase}`);
        assert.equal(e.status, "ran");
        assert.ok(e.reason && e.reason.length > 0);
        assert.ok(Array.isArray(e.providerHints) && e.providerHints.length > 0);
      }
    });
  }

  it("plan phase credits the director, script, storyboard, camera and editing owners", () => {
    const agents = agentLogEntriesFor(seq, "plan").map((e) => e.agent).sort();
    assert.deepEqual(agents, ["ManagerAgent", "ScriptwriterAgent", "StoryboardAgent", "VideoGeneratorAgent", "VoiceEditorAgent"].sort());
    const storyboard = agentLogEntriesFor(seq, "plan").find((e) => e.agent === "StoryboardAgent")!;
    assert.match(storyboard.reason!, new RegExp(`${seq.shots.length} shots`));
  });

  it("qa phase is QAInspectorAgent only", () => {
    assert.deepEqual(agentLogEntriesFor(seq, "qa").map((e) => e.agent), ["QAInspectorAgent"]);
  });
});
