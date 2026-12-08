import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const src = fs.readFileSync(path.join(frontendRoot, "src/pages/NewspaperTemplatesPage.jsx"), "utf8");

test("Templates apply-to-edition flow uses edition id (not _id/name) for navigation value", () => {
  assert.match(src, /const editionId = ed\.id \|\| ed\._id;/);
  assert.match(src, /<option key=\{editionId\} value=\{editionId\}>/);
  assert.match(src, /setSelectedEditionId\(\(prev\) => prev \|\| loadedEditions\[0\]\.id \|\| loadedEditions\[0\]\._id\);/);
  assert.doesNotMatch(src, /value=\{ed\._id\}/);
  assert.doesNotMatch(src, /setSelectedEditionId\(\(prev\) => prev \|\| loadedEditions\[0\]\._id\);/);
});

test("Templates apply-to-edition navigation targets page designer with selected edition id and templateId", () => {
  assert.match(src, /navigate\(`\/dashboard\/editions\/\$\{selectedEditionId\}\/pages\?templateId=\$\{applyModalTemplate\._id\}`\);/);
  assert.match(src, /Open Page Designer/);
});
