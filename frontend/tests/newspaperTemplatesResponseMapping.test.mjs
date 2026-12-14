import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

test("newspaperTemplateService extracts unwrapped authApiClient body (not double-nested data.data)", async () => {
  const src = fs.readFileSync(path.join(frontendRoot, "src/services/newspaperTemplateService.js"), "utf8");
  assert.match(src, /return response\.data\?\.templates \|\| \[\];/);
  assert.match(src, /return response\.data\?\.template;/);
  assert.match(src, /return response\.data;/);
  assert.doesNotMatch(src, /response\.data\?\.data\?\.templates/);
  assert.doesNotMatch(src, /response\.data\?\.data\?\.template/);

  const mockDir = fs.mkdtempSync(path.join(os.tmpdir(), "pressora-tpl-svc-"));
  const mockApi = path.join(mockDir, "apiClient.templates.mjs");
  fs.writeFileSync(
    mockApi,
    `export const authApiClient = {
      get: async (url) => {
        if (url === "/templates") return { success:true, statusCode:200, data:{ templates:[{_id:"t1",name:"Classic"}] } };
        if (url === "/templates/t1") return { success:true, statusCode:200, data:{ template:{_id:"t1",name:"Classic"} } };
        throw new Error("unexpected " + url);
      },
      post: async () => ({ success:true, statusCode:201, data:{ template:{_id:"t2",name:"Created"} } }),
      patch: async () => ({ success:true, statusCode:200, data:{ template:{_id:"t1",name:"Updated"} } }),
      delete: async () => ({ success:true, statusCode:200, data:{ deleted:true } }),
    };`
  );

  const server = await createViteServer({
    root: frontendRoot,
    configFile: false,
    cacheDir: path.join(mockDir, "vite-cache"),
    plugins: [reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    resolve: { alias: [{ find: "./apiClient.js", replacement: mockApi }] },
  });

  try {
    const svc = await server.ssrLoadModule("/src/services/newspaperTemplateService.js");
    const list = await svc.fetchNewspaperTemplates({ category: "All" });
    assert.deepEqual(list, [{ _id: "t1", name: "Classic" }]);
    const one = await svc.fetchNewspaperTemplate("t1");
    assert.deepEqual(one, { _id: "t1", name: "Classic" });
    const created = await svc.createNewspaperTemplate({ name: "Created" });
    assert.deepEqual(created, { _id: "t2", name: "Created" });
    const updated = await svc.updateNewspaperTemplate("t1", { name: "Updated" });
    assert.deepEqual(updated, { _id: "t1", name: "Updated" });
    const dup = await svc.duplicateNewspaperTemplate("t1", {});
    assert.deepEqual(dup, { _id: "t2", name: "Created" });
    const del = await svc.deleteNewspaperTemplate("t1");
    assert.deepEqual(del, { deleted: true });
  } finally {
    await server.close();
    fs.rmSync(mockDir, { recursive: true, force: true });
  }
});

test("NewspaperTemplatesPage extracts editions from unwrapped body (response.data.editions)", () => {
  const src = fs.readFileSync(path.join(frontendRoot, "src/pages/NewspaperTemplatesPage.jsx"), "utf8");
  assert.match(src, /editionRes\?\.data\?\.editions \|\| \[\]/);
  assert.doesNotMatch(src, /editionRes\?\.data\?\.data\?\.editions/);
});
