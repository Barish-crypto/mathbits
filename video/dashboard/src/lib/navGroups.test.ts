import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MORE_MODULES_NAV,
  NAV_GROUPS,
  PRIMARY,
  QUICK_ACCESS_HUB,
  STUDIO_MODULE_NAV,
} from "./navGroups.js";

describe("AppNav IA groups (M8.11 pruned)", () => {
  it("Primary nav only points to / and /create", () => {
    const hrefs = PRIMARY.map((l) => l.href);
    assert.deepEqual(hrefs, ["/", "/create"]);
    assert.equal(PRIMARY.find((l) => l.href === "/create")?.label, "Valid 9:16 CREATE");
    assert.equal(STUDIO_MODULE_NAV.find((l) => l.href === "/create")?.label, "Valid 9:16 CREATE");
  });

  it("no duplicate hrefs inside Primary", () => {
    const hrefs = PRIMARY.map((l) => l.href);
    assert.equal(hrefs.length, new Set(hrefs).size);
  });

  it("NAV_GROUPS exports active M8.11 clusters", () => {
    assert.deepEqual(
      NAV_GROUPS.STUDIO_MODULE_NAV.map((l) => l.href),
      ["/", "/create"]
    );
    assert.deepEqual(MORE_MODULES_NAV, []);
  });

  it("QUICK_ACCESS_HUB only links to active routes without duplicates", () => {
    const hrefs = QUICK_ACCESS_HUB.map((item) => item.href);
    assert.equal(hrefs.length, new Set(hrefs).size);
    assert.deepEqual(hrefs, ["/", "/create"]);
    for (const item of QUICK_ACCESS_HUB) {
      assert.ok(item.label.trim().length > 0, `Missing label for ${item.href}`);
      assert.ok(item.description.trim().length > 0, `Missing description for ${item.href}`);
      assert.match(item.label, /Valid 9:16 CREATE/i, `Create hub label must name Valid 9:16 CREATE (${item.href})`);
      assert.match(
        item.description,
        /Valid 9:16 CREATE/i,
        `Create hub description must name Valid 9:16 CREATE (${item.href})`
      );
    }
  });
});
