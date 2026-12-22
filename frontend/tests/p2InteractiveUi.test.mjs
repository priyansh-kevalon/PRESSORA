import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React, { act, useEffect, useState } from "react";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

import {
  findAll,
  findFirst,
  MiniEvent,
  setReactInputValue,
  setupMiniDom,
} from "./helpers/miniDom.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let viteServer;
let createRoot;
let MemoryRouter;
let Route;
let Routes;
let useLocation;
let AuthContext;
let OrganizationContext;
let AudienceContext;
let getDashboardPathForRole;
let DashboardTopbar;
let LoginPage;
let DashboardRedirectPage;
let AudienceAuthPage;

test.before(async () => {
  // Initialize DOM globals before loading react-dom/client so React detects canUseDOM and input support
  const bootstrapDom = setupMiniDom();
  ({ createRoot } = await import("react-dom/client"));
  bootstrapDom.cleanup();

  viteServer = await createViteServer({
    root: frontendRoot,
    configFile: false,
    cacheDir: null,
    plugins: [reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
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
  Route = rr.Route;
  Routes = rr.Routes;
  useLocation = rr.useLocation;

  const authHelpers = await viteServer.ssrLoadModule("/src/context/authContextValue.js");
  AuthContext = authHelpers.AuthContext;
  getDashboardPathForRole = authHelpers.getDashboardPathForRole;
  OrganizationContext = (
    await viteServer.ssrLoadModule("/src/context/organizationContextValue.js")
  ).OrganizationContext;
  AudienceContext = (
    await viteServer.ssrLoadModule("/src/context/audienceContextValue.js")
  ).AudienceContext;
  DashboardTopbar = (
    await viteServer.ssrLoadModule("/src/components/dashboard/DashboardTopbar.jsx")
  ).default;
  LoginPage = (
    await viteServer.ssrLoadModule("/src/pages/LoginPage.jsx")
  ).default;
  DashboardRedirectPage = (
    await viteServer.ssrLoadModule("/src/pages/DashboardRedirectPage.jsx")
  ).default;
  AudienceAuthPage = (
    await viteServer.ssrLoadModule("/src/pages/AudienceAuthPage.jsx")
  ).default;
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

const mountWithMiniDom = async (element) => {
  const dom = setupMiniDom();
  const root = createRoot(dom.container);
  await act(async () => {
    root.render(element);
  });
  return {
    ...dom,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      dom.cleanup();
    },
  };
};

const renderTopbarHarness = ({
  activeRole,
  userRole = "Journalist",
  logoutFn = async () => {},
}) => {
  let latestLocation = null;

  const LocationSpy = () => {
    const location = useLocation();
    useEffect(() => {
      latestLocation = {
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
        state: location.state,
      };
    }, [location]);
    return null;
  };

  const element = React.createElement(
    AuthContext.Provider,
    {
      value: {
        user: {
          id: `u-${activeRole.toLowerCase()}`,
          fullName: `QA ${activeRole}`,
          email: `${activeRole.toLowerCase()}@pressora.test`,
          role: userRole,
        },
        isAuthenticated: true,
        loading: false,
        logout: logoutFn,
        getDashboardPathForRole,
      },
    },
    React.createElement(
      OrganizationContext.Provider,
      {
        value: {
          organizations: [{ id: "", name: "QA Org A", slug: "qa-org-a" }],
          activeOrganization: { id: "", name: "QA Org A", slug: "qa-org-a" },
          activeRole,
          loading: false,
          switchOrganization: () => {},
        },
      },
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/dashboard"] },
        React.createElement(LocationSpy),
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: "/dashboard",
            element: React.createElement(DashboardTopbar, {
              onOpenMobileSidebar: () => {},
              onOpenCreateOrg: () => {},
            }),
          }),
          React.createElement(Route, {
            path: "/login",
            element: React.createElement("div", null, "STAFF_LOGIN_PAGE"),
          })
        )
      )
    )
  );

  return { element, getLocation: () => latestLocation };
};

test("DashboardTopbar runtime dropdown enforces Organization Settings visibility across roles and preserves logout & menu interactions", async () => {
  // 1. Reporter: opens dropdown, sees My Profile + Logout, never sees Organization Settings
  let logoutCalls = 0;
  const reporterHarness = renderTopbarHarness({
    activeRole: "Reporter",
    logoutFn: async () => {
      logoutCalls += 1;
    },
  });
  const mountedReporter = await mountWithMiniDom(reporterHarness.element);
  try {
    assert.equal(
      findFirst(mountedReporter.container, (el) => el.localName === "a" && el.getAttribute("href") === "/dashboard/profile"),
      null,
      "Dropdown should be closed initially"
    );

    const profileBtn = findFirst(
      mountedReporter.container,
      (el) => el.localName === "button" && el.getAttribute("aria-label") === "User profile menu"
    );
    assert.ok(profileBtn, "User profile menu trigger must exist");

    await act(async () => {
      profileBtn.click();
    });

    const profileLink = findFirst(
      mountedReporter.container,
      (el) => el.localName === "a" && el.getAttribute("href") === "/dashboard/profile"
    );
    const orgSettingsLink = findFirst(
      mountedReporter.container,
      (el) => el.localName === "a" && el.getAttribute("href") === "/dashboard/settings/organization"
    );
    const logoutBtn = findFirst(
      mountedReporter.container,
      (el) => el.localName === "button" && el.textContent.includes("Logout")
    );

    assert.ok(profileLink, "Reporter must see My Profile in opened dropdown");
    assert.match(profileLink.textContent, /My Profile/);
    assert.equal(orgSettingsLink, null, "Reporter must NOT see Organization Settings");
    assert.ok(logoutBtn, "Reporter must see Logout button");

    // Opening Help menu closes Profile menu mutually
    const helpBtn = findFirst(
      mountedReporter.container,
      (el) => el.localName === "button" && el.getAttribute("aria-label") === "Help and resources"
    );
    assert.ok(helpBtn);
    await act(async () => {
      helpBtn.click();
    });
    assert.equal(
      findFirst(mountedReporter.container, (el) => el.localName === "a" && el.getAttribute("href") === "/dashboard/profile"),
      null,
      "Opening help menu should close profile dropdown"
    );
    assert.ok(
      findFirst(mountedReporter.container, (el) => el.localName === "a" && el.getAttribute("href") === "/features"),
      "Help menu content should be visible"
    );

    // Outside click closes open menu
    await act(async () => {
      mountedReporter.document.body.dispatchEvent(
        new MiniEvent("mousedown", { bubbles: true, cancelable: true })
      );
    });
    assert.equal(
      findFirst(mountedReporter.container, (el) => el.localName === "a" && el.getAttribute("href") === "/features"),
      null,
      "Outside mousedown should close menus"
    );

    // Re-open profile menu and trigger Logout -> clears state & navigates to /login
    await act(async () => {
      profileBtn.click();
    });
    const logoutAfterReopen = findFirst(
      mountedReporter.container,
      (el) => el.localName === "button" && el.textContent.includes("Logout")
    );
    await act(async () => {
      logoutAfterReopen.click();
    });
    assert.equal(logoutCalls, 1);
    assert.deepEqual(reporterHarness.getLocation(), {
      pathname: "/login",
      search: "",
      hash: "",
      state: null,
    });
    assert.match(mountedReporter.container.textContent, /STAFF_LOGIN_PAGE/);
  } finally {
    await mountedReporter.unmount();
  }

  // 2. Editorial roles (Admin, Editor, Journalist, ChiefEditor): all see Organization Settings when opened
  for (const allowedRole of ["Admin", "Editor", "Journalist", "ChiefEditor"]) {
    const harness = renderTopbarHarness({ activeRole: allowedRole, userRole: allowedRole });
    const mounted = await mountWithMiniDom(harness.element);
    try {
      const profileBtn = findFirst(
        mounted.container,
        (el) => el.localName === "button" && el.getAttribute("aria-label") === "User profile menu"
      );
      await act(async () => {
        profileBtn.click();
      });

      const orgSettingsLink = findFirst(
        mounted.container,
        (el) => el.localName === "a" && el.getAttribute("href") === "/dashboard/settings/organization"
      );
      assert.ok(orgSettingsLink, `${allowedRole} must see Organization Settings link`);
      assert.match(orgSettingsLink.textContent, /Organization Settings/);
    } finally {
      await mounted.unmount();
    }
  }
});

const mountLoginFlowApp = async ({
  initialFrom = undefined,
  initiallyAuthenticated = false,
  initialRole = "",
  initialIsOwner = false,
  deferredOrgLoad = false,
  roleAfterLogin = "Journalist",
  isOwnerAfterLogin = false,
}) => {
  let resolveOrgGate;
  let capturedLocation = null;

  const RouteObserver = ({ label }) => {
    const location = useLocation();
    useEffect(() => {
      capturedLocation = {
        label,
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
        state: location.state,
      };
    }, [label, location]);
    return React.createElement("div", { "data-testid": "route-observer" }, `${label}:${location.pathname}`);
  };

  const Controller = () => {
    const [auth, setAuth] = useState({
      isAuthenticated: initiallyAuthenticated,
      loading: false,
      user: initiallyAuthenticated ? { id: "u-init", role: initialRole || "Journalist" } : null,
    });
    const [org, setOrg] = useState({
      activeRole: initialRole,
      activeOrganization: initialRole
        ? { id: "org-1", name: "QA Org", isOwner: initialIsOwner }
        : null,
      loading: false,
    });

    const login = async () => {
      setAuth({
        isAuthenticated: true,
        loading: false,
        user: { id: "u-logged", role: roleAfterLogin },
      });

      if (deferredOrgLoad) {
        setOrg({ activeRole: "", activeOrganization: null, loading: true });
        resolveOrgGate = () => {
          setOrg({
            activeRole: roleAfterLogin,
            activeOrganization: { id: "org-1", name: "QA Org", isOwner: isOwnerAfterLogin },
            loading: false,
          });
        };
      } else {
        setOrg({
          activeRole: roleAfterLogin,
          activeOrganization: { id: "org-1", name: "QA Org", isOwner: isOwnerAfterLogin },
          loading: false,
        });
      }

      return { message: "Signed in successfully." };
    };

    return React.createElement(
      AuthContext.Provider,
      {
        value: {
          ...auth,
          login,
          getDashboardPathForRole,
        },
      },
      React.createElement(
        OrganizationContext.Provider,
        { value: org },
        React.createElement(
          MemoryRouter,
          {
            initialEntries: [
              initialFrom ? { pathname: "/login", state: { from: initialFrom } } : "/login",
            ],
          },
          React.createElement(
            Routes,
            null,
            React.createElement(Route, {
              path: "/login",
              element: React.createElement(LoginPage),
            }),
            React.createElement(Route, {
              path: "/dashboard",
              element: React.createElement(DashboardRedirectPage),
            }),
            React.createElement(Route, {
              path: "/dashboard/*",
              element: React.createElement(RouteObserver, { label: "dashboard" }),
            }),
            React.createElement(Route, {
              path: "/platform/super-admin/*",
              element: React.createElement(RouteObserver, { label: "platform" }),
            }),
            React.createElement(Route, {
              path: "/platform/super-admin",
              element: React.createElement(RouteObserver, { label: "platform" }),
            }),
            React.createElement(Route, {
              path: "*",
              element: React.createElement(RouteObserver, { label: "other" }),
            })
          )
        )
      )
    );
  };

  const mounted = await mountWithMiniDom(React.createElement(Controller));

  const submitCredentials = async (email = "qa@pressora.test", password = "Password123!") => {
    const emailInput = findFirst(mounted.container, (el) => el.id === "login-email");
    const passwordInput = findFirst(mounted.container, (el) => el.id === "login-password");
    const form = findFirst(mounted.container, (el) => el.localName === "form");
    assert.ok(emailInput && passwordInput && form, "LoginForm controls must be mounted");

    await act(async () => {
      setReactInputValue(emailInput, email);
      setReactInputValue(passwordInput, password);
    });
    await act(async () => {
      form.dispatchEvent(new MiniEvent("submit", { bubbles: true, cancelable: true }));
    });
  };

  const finishOrgLoad = async () => {
    assert.ok(resolveOrgGate, "Expected deferred org load callback");
    await act(async () => {
      resolveOrgGate();
    });
  };

  return {
    ...mounted,
    submitCredentials,
    finishOrgLoad,
    getCapturedLocation: () => capturedLocation,
  };
};

test("LoginForm + DashboardRedirectPage wait for OrganizationContext loading and enforce compatible vs fallback deep-link redirects", async () => {
  // 1. ChiefEditor resuming compatible deep link /dashboard/review?tab=pending#queue while org loads asynchronously
  const chiefFlow = await mountLoginFlowApp({
    initialFrom: { pathname: "/dashboard/review", search: "?tab=pending", hash: "#queue" },
    deferredOrgLoad: true,
    roleAfterLogin: "ChiefEditor",
  });
  try {
    await chiefFlow.submitCredentials("chief@pressora.test", "Secret123!");
    // Organization still loading -> DashboardRedirectPage stays in loading state without premature redirect
    assert.match(chiefFlow.container.textContent, /Routing to your newsroom workspace\.\.\./);
    assert.equal(chiefFlow.getCapturedLocation(), null);

    await chiefFlow.finishOrgLoad();
    assert.deepEqual(chiefFlow.getCapturedLocation(), {
      label: "dashboard",
      pathname: "/dashboard/review",
      search: "?tab=pending",
      hash: "#queue",
      state: null,
    });
  } finally {
    await chiefFlow.unmount();
  }

  // 2. Reporter attempting /dashboard/admin is deferred and safely redirected to /dashboard/reporter
  const reporterFlow = await mountLoginFlowApp({
    initialFrom: { pathname: "/dashboard/admin" },
    deferredOrgLoad: true,
    roleAfterLogin: "Reporter",
  });
  try {
    await reporterFlow.submitCredentials("reporter@pressora.test", "Secret123!");
    assert.equal(reporterFlow.getCapturedLocation(), null);
    await reporterFlow.finishOrgLoad();
    assert.equal(reporterFlow.getCapturedLocation().pathname, "/dashboard/reporter");
  } finally {
    await reporterFlow.unmount();
  }
});

test("LoginForm and LoginPage enforce exact /platform/super-admin boundary and reject spoofed or unsafe destinations", async () => {
  // 1. Valid nested /platform/super-admin/organizations?status=active#org-1 preserved via LoginForm
  const validPlatformNested = await mountLoginFlowApp({
    initialFrom: {
      pathname: "/platform/super-admin/organizations",
      search: "?status=active",
      hash: "#org-1",
    },
    roleAfterLogin: "Admin",
  });
  try {
    await validPlatformNested.submitCredentials();
    assert.deepEqual(validPlatformNested.getCapturedLocation(), {
      label: "platform",
      pathname: "/platform/super-admin/organizations",
      search: "?status=active",
      hash: "#org-1",
      state: null,
    });
  } finally {
    await validPlatformNested.unmount();
  }

  // 2. Already-authenticated LoginPage preserves exact /platform/super-admin?tab=overview#top
  const validPlatformExact = await mountLoginFlowApp({
    initialFrom: { pathname: "/platform/super-admin", search: "?tab=overview", hash: "#top" },
    initiallyAuthenticated: true,
    initialRole: "Admin",
  });
  try {
    assert.deepEqual(validPlatformExact.getCapturedLocation(), {
      label: "platform",
      pathname: "/platform/super-admin",
      search: "?tab=overview",
      hash: "#top",
      state: null,
    });
  } finally {
    await validPlatformExact.unmount();
  }

  // 3. /platform/super-admin-fake is NOT treated as platform route -> routes to /dashboard/reporter
  const spoofedPlatformForm = await mountLoginFlowApp({
    initialFrom: { pathname: "/platform/super-admin-fake" },
    roleAfterLogin: "Reporter",
  });
  try {
    await spoofedPlatformForm.submitCredentials();
    assert.equal(spoofedPlatformForm.getCapturedLocation().label, "dashboard");
    assert.equal(spoofedPlatformForm.getCapturedLocation().pathname, "/dashboard/reporter");
  } finally {
    await spoofedPlatformForm.unmount();
  }

  // 4. /platform/super-administrator on authenticated LoginPage -> routes to /dashboard/editor
  const spoofedPlatformAuth = await mountLoginFlowApp({
    initialFrom: { pathname: "/platform/super-administrator" },
    initiallyAuthenticated: true,
    initialRole: "Editor",
  });
  try {
    assert.equal(spoofedPlatformAuth.getCapturedLocation().label, "dashboard");
    assert.equal(spoofedPlatformAuth.getCapturedLocation().pathname, "/dashboard/editor");
  } finally {
    await spoofedPlatformAuth.unmount();
  }

  // 5. Protocol-relative //evil.com is rejected -> falls back to /dashboard/journalist
  const evilRedirect = await mountLoginFlowApp({
    initialFrom: { pathname: "//evil.com" },
    roleAfterLogin: "Journalist",
  });
  try {
    await evilRedirect.submitCredentials();
    assert.equal(evilRedirect.getCapturedLocation().label, "dashboard");
    assert.equal(evilRedirect.getCapturedLocation().pathname, "/dashboard/journalist");
  } finally {
    await evilRedirect.unmount();
  }
});

test("AudienceAuthPage runtime login keeps Reader and Participant isolated and ignores staff/platform state.from", async () => {
  for (const [accountType, expectedPath] of [
    ["Reader", "/dashboard/reader"],
    ["Participant", "/dashboard/participant"],
  ]) {
    let destination = "";
    let submittedAccountType = "";
    const Observer = () => {
      const loc = useLocation();
      destination = `${loc.pathname}${loc.search}${loc.hash}`;
      return React.createElement("div", null, destination);
    };

    const element = React.createElement(
      AudienceContext.Provider,
      {
        value: {
          account: null,
          loading: false,
          login: async (payload) => {
            submittedAccountType = payload?.accountType || "";
            return {
              data: { account: { id: `aud-${accountType}`, accountType } },
            };
          },
          register: async () => ({}),
        },
      },
      React.createElement(
        MemoryRouter,
        {
          initialEntries: [
            {
              pathname: "/reader/login",
              state: { from: { pathname: "/platform/super-admin" } },
            },
          ],
        },
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: "/reader/login",
            element: React.createElement(AudienceAuthPage, { mode: "login" }),
          }),
          React.createElement(Route, {
            path: "/dashboard/*",
            element: React.createElement(Observer),
          }),
          React.createElement(Route, {
            path: "/platform/*",
            element: React.createElement(Observer),
          })
        )
      )
    );

    const mounted = await mountWithMiniDom(element);
    try {
      const form = findFirst(mounted.container, (el) => el.localName === "form");
      const accountSelect = findFirst(
        mounted.container,
        (el) => el.localName === "select" && el.name === "accountType"
      );
      const inputs = findAll(mounted.container, (el) => el.localName === "input");
      const emailInput = inputs.find((el) => el.name === "email");
      const passwordInput = inputs.find((el) => el.name === "password");
      assert.ok(form && accountSelect && emailInput && passwordInput);

      await act(async () => {
        setReactInputValue(accountSelect, accountType);
        setReactInputValue(emailInput, `${accountType.toLowerCase()}@pressora.test`);
        setReactInputValue(passwordInput, "Secret123!");
      });
      await act(async () => {
        form.dispatchEvent(new MiniEvent("submit", { bubbles: true, cancelable: true }));
      });

      assert.equal(submittedAccountType, accountType);
      assert.equal(destination, expectedPath);
    } finally {
      await mounted.unmount();
    }
  }
});
