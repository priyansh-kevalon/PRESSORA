import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

test("NewspaperPageDesignerPage article element renders headline, summary and story content with overflow handling", () => {
  const source = fs.readFileSync(path.join(frontendRoot, "src/pages/NewspaperPageDesignerPage.jsx"), "utf8");
  assert.match(source, /summary:\s*a\.summary\s*\|\|\s*""/);
  assert.match(source, /content:\s*a\.content\s*\|\|\s*""/);
  assert.match(source, /art\?\.summary/);
  assert.match(source, /articleStory/);
  assert.match(source, /No summary or story content available/);
  assert.match(source, /overflow-hidden/);
  assert.match(source, /whitespace-pre-wrap/);
});
