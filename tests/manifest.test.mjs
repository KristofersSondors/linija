import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

test("manifest.json is valid Manifest V3 within Chrome Web Store limits", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name && manifest.name.length <= 75);
  assert.ok(manifest.description && manifest.description.length <= 132, "description must be <= 132 chars for Chrome Web Store");
});

test("all declared icons and scripts exist on disk", () => {
  for (const iconPath of Object.values(manifest.icons || {})) {
    assert.ok(fs.existsSync(path.join(root, iconPath)), `missing icon ${iconPath}`);
  }
  if (manifest.background?.service_worker) {
    assert.ok(fs.existsSync(path.join(root, manifest.background.service_worker)));
  }
});
