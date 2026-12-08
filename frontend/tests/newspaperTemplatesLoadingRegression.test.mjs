import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(frontendRoot, "src/pages/NewspaperTemplatesPage.jsx"), "utf8");

test("NewspaperTemplatesPage uses activeOrganization.id (not _id) for template loading gate", () => {
  assert.match(source, /const\s+activeOrganizationId\s*=\s*activeOrganization\?\.id\s*\|\|\s*""/);
  assert.match(source, /if\s*\(!activeOrganizationId\)\s*\{/);
  assert.doesNotMatch(source, /activeOrganization\?\._id/);
});

test("NewspaperTemplatesPage clears loading when organization context is unresolved or missing", () => {
  assert.match(source, /if\s*\(isOrgLoading\)\s*\{[\s\S]*setLoading\(true\);[\s\S]*return;/);
  assert.match(source, /if\s*\(!activeOrganizationId\)\s*\{[\s\S]*setTemplates\(\[\]\);[\s\S]*setEditions\(\[\]\);[\s\S]*setLoading\(false\);[\s\S]*return;/);
});

test("NewspaperTemplatesPage shows explicit no-active-organization state (not stuck loading)", () => {
  assert.match(source, /No active organization selected/);
  assert.match(source, /Select an organization to load newspaper templates/);
  assert.match(source, /const noActiveOrganization = !isOrgLoading && !activeOrganizationId;/);
});

test("NewspaperTemplatesPage keeps API/error handling and retry path", () => {
  assert.match(source, /fetchNewspaperTemplates\(/);
  assert.match(source, /Failed to load newspaper templates\./);
  assert.match(source, /onClick=\{\(\) => loadData\(\)\}[\s\S]*Retry/);
  assert.match(source, /finally\s*\{[\s\S]*setLoading\(false\);[\s\S]*\}/);
});

test("NewspaperTemplatesPage still renders loaded templates empty-state fallback", () => {
  assert.match(source, /No templates matched/);
  assert.match(source, /templates\.map\(\(tpl\) =>/);
});
