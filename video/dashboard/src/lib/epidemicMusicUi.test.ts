import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { epidemicMusicUiFromProvider } from "./epidemicMusicUi.js";

describe("epidemicMusicUiFromProvider", () => {
  it("marks ready when Epidemic MCP key is configured and enabled", () => {
    const ui = epidemicMusicUiFromProvider({
      configured: true,
      enabled: true,
      allowPreview: true,
      keyFile: "server/data/.epidemic_mcp_api_key",
      docs: "https://www.epidemicsound.com/account/api-keys",
    });
    assert.equal(ui.ready, true);
    assert.equal(ui.statusKey, "epidemicReady");
    assert.equal(ui.allowPreview, true);
    assert.match(ui.keyFile, /\.epidemic_mcp_api_key/);
  });

  it("marks missing when key is absent — never invents ready", () => {
    const ui = epidemicMusicUiFromProvider({ configured: false, enabled: true });
    assert.equal(ui.ready, false);
    assert.equal(ui.statusKey, "epidemicMissing");
  });

  it("marks disabled when EPIDEMIC_MUSIC off even if key exists", () => {
    const ui = epidemicMusicUiFromProvider({ configured: true, enabled: false });
    assert.equal(ui.ready, false);
    assert.equal(ui.disabledByEnv, true);
    assert.equal(ui.statusKey, "epidemicDisabled");
  });
});
