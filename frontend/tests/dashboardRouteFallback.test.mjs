import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let viteServer;
let MemoryRouter;
let DashboardNotFoundPage;

test.before(async () => {
  viteServer = await createViteServer({
    root: frontendRoot,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    resolve: {
      alias: {
        "react-router-dom": path.join(
          frontendRoot,
          "node_modules/react-router-dom/dist/index.mjs"
        ),
        "react-router": path.join(
          frontendRoot,
          "node_modules/react-router/dist/development/index.mjs"
        ),
      },
    },
    ssr: { noExternal: ["react-router-dom", "react-router"] },
  });

  const rr = await viteServer.ssrLoadModule("react-router-dom");
  MemoryRouter = rr.MemoryRouter;
  DashboardNotFoundPage = (
    await viteServer.ssrLoadModule("/src/pages/DashboardNotFoundPage.jsx")
  ).default;
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

test("dashboard router includes a protected dashboard catch-all route", () => {
  const routerSource = fs.readFileSync(
    path.join(frontendRoot, "src/routes/AppRouter.jsx"),
    "utf8"
  );

  assert.match(routerSource, /DashboardNotFoundPage/);
  assert.match(routerSource, /<Route path="\*" element=\{<DashboardNotFoundPage \/>} \/>/);
  assert.match(routerSource, /path="\/dashboard"\s+element=\{<DashboardRouteGate \/>}/);
  assert.match(routerSource, /const DashboardRouteGate =[\s\S]*?<ProtectedRoute>[\s\S]*?<DashboardLayout \/>/);
});

test("dashboard not-found page renders recovery actions", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ["/dashboard/unknown"] },
      React.createElement(DashboardNotFoundPage)
    )
  );

  assert.match(html, /Page not found/);
  assert.match(html, /Go to Dashboard/);
  assert.match(html, /\/dashboard/);
});
