import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { buildSafeSvgDataUrl } from "./svgSafeDataUrl";

const here = path.dirname(fileURLToPath(import.meta.url));

describe("svgSafeDataUrl — M8.3 XSS defense-in-depth", () => {
  it("strips script, foreignObject, inline event handlers, and javascript: URIs", () => {
    const hostile =
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><foreignObject><body>bad</body></foreignObject><a href="javascript:alert(3)"><rect width="10" height="10" onclick="evil()"/></a></svg>';
    const url = buildSafeSvgDataUrl(hostile);
    assert.ok(url && url.startsWith("data:image/svg+xml;charset=utf-8,"));
    const decoded = decodeURIComponent(url.slice("data:image/svg+xml;charset=utf-8,".length));
    assert.doesNotMatch(decoded, /<script/i);
    assert.doesNotMatch(decoded, /<foreignObject/i);
    assert.doesNotMatch(decoded, /\bonload\s*=/i);
    assert.doesNotMatch(decoded, /\bonclick\s*=/i);
    assert.doesNotMatch(decoded, /javascript:/i);
    assert.match(decoded, /<rect width="10" height="10"/);
  });

  it("returns null for non-SVG input", () => {
    assert.equal(buildSafeSvgDataUrl(""), null);
    assert.equal(buildSafeSvgDataUrl("<div>not svg</div>"), null);
  });

  it("M83UniversalExperienceStudio does not use dangerouslySetInnerHTML", () => {
    const src = fs.readFileSync(
      path.join(here, "../components/M83UniversalExperienceStudio.tsx"),
      "utf8"
    );
    assert.doesNotMatch(src, /dangerouslySetInnerHTML/);
    assert.match(src, /buildSafeSvgDataUrl/);
  });

  it("next.config.mjs disables Image Optimization API and SVG optimizer surface", () => {
    const cfg = fs.readFileSync(path.join(here, "../../next.config.mjs"), "utf8");
    assert.match(cfg, /unoptimized:\s*true/);
    assert.match(cfg, /dangerouslyAllowSVG:\s*false/);
    assert.match(cfg, /poweredByHeader:\s*false/);
  });
});
