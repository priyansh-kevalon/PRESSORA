import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import authRoutes from "../src/routes/authRoutes.js";
import articleRoutes from "../src/routes/articleRoutes.js";
import audienceRoutes from "../src/routes/audienceRoutes.js";
import notFound from "../src/middlewares/notFound.js";
import errorHandler from "../src/middlewares/errorHandler.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import AudienceAccount from "../src/models/AudienceAccount.js";
import Organization, { ORGANIZATION_STATUSES } from "../src/models/Organization.js";
import User from "../src/models/User.js";
import Newspaper, { NEWSPAPER_STATUSES } from "../src/models/Newspaper.js";

const createTestApp = () => {
  const app = express();
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use("/api/auth", authRoutes);
  app.use("/api/articles", articleRoutes);
  app.use("/api/audience", audienceRoutes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
};

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_audience_workspace_test";

const createClient = (baseUrl) => {
  const cookies = new Map();
  const request = async (method, path, body = null, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (cookies.size) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
        .join("; ");
    }
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf) headers["X-CSRF-Token"] = csrf;
    }
    if (body !== null) headers["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === null ? undefined : JSON.stringify(body),
    });
    for (const raw of response.headers.getSetCookie?.() || []) {
      const [pair] = raw.split(";");
      const index = pair.indexOf("=");
      if (index < 0) continue;
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      if (value) cookies.set(name, decodeURIComponent(value));
      else cookies.delete(name);
    }
    return { status: response.status, body: await response.json() };
  };
  return { request, cookies };
};

let server;
let baseUrl;

const clearCollections = async () => {
  await Promise.all([
    AudienceAccount.deleteMany({}),
    Article.deleteMany({}),
    Newspaper.deleteMany({}),
    Organization.deleteMany({}),
    User.deleteMany({}),
  ]);
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearCollections();
  const app = createTestApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await clearCollections();
  await mongoose.disconnect();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("audience accounts are separate from newsroom sessions and only browse published active-org stories", async () => {
  const staffClient = createClient(baseUrl);
  const audienceClient = createClient(baseUrl);
  const audienceLoginClient = createClient(baseUrl);
  const password = "Audience!Reader2026";
  await staffClient.request("GET", "/api/auth/csrf-token");
  const staffRegistration = await staffClient.request("POST", "/api/auth/register", {
    fullName: "Newsroom Admin",
    email: "audience-staff@pressora.test",
    password,
    confirmPassword: password,
    acceptTerms: true,
  });
  assert.equal(staffRegistration.status, 201, JSON.stringify(staffRegistration.body));
  const staff = await User.findOne({ email: "audience-staff@pressora.test" });
  const activeOrganization = await Organization.create({
    name: "Audience Active Organization",
    slug: "audience-active-org",
    owner: staff._id,
    status: ORGANIZATION_STATUSES.ACTIVE,
  });
  const suspendedOrganization = await Organization.create({
    name: "Audience Suspended Organization",
    slug: "audience-suspended-org",
    owner: staff._id,
    status: ORGANIZATION_STATUSES.SUSPENDED,
  });
  const publication = await Newspaper.create({
    organization: activeOrganization._id,
    name: "Audience Paper",
    slug: "audience-paper",
    language: "English",
    createdBy: staff._id,
    distribution: { state: "Ontario", district: "Ottawa" },
  });
  const inactivePublication = await Newspaper.create({
    organization: activeOrganization._id,
    name: "Inactive Audience Paper",
    slug: "inactive-audience-paper",
    language: "English",
    createdBy: staff._id,
    status: NEWSPAPER_STATUSES.INACTIVE,
  });
  const published = await Article.create({
    organization: activeOrganization._id,
    author: staff._id,
    newspaper: publication._id,
    title: "Public published story",
    section: "Local",
    language: "English",
    languageCode: "en",
    summary: "A public summary.",
    content: "Published public story body.",
    status: ARTICLE_STATUSES.PUBLISHED,
    publishedAt: new Date(),
  });
  await Article.create({
    organization: activeOrganization._id,
    author: staff._id,
    title: "Private draft story",
    content: "This draft must never be shown publicly.",
    status: ARTICLE_STATUSES.DRAFT,
  });
  await Article.create({
    organization: activeOrganization._id,
    author: staff._id,
    newspaper: inactivePublication._id,
    title: "Public story from inactive publication",
    section: "Local",
    language: "English",
    status: ARTICLE_STATUSES.PUBLISHED,
    publishedAt: new Date(),
  });
  await Article.create({
    organization: suspendedOrganization._id,
    author: staff._id,
    title: "Public suspended organization story",
    content: "This story belongs to a suspended organization.",
    status: ARTICLE_STATUSES.PUBLISHED,
    publishedAt: new Date(),
  });

  const csrf = await audienceClient.request("GET", "/api/auth/csrf-token");
  assert.equal(csrf.status, 200);
  const registration = await audienceClient.request("POST", "/api/audience/register", {
    fullName: "Audience Reader",
    email: "reader@pressora.test",
    password,
    confirmPassword: password,
    accountType: "Reader",
  });
  assert.equal(registration.status, 201, JSON.stringify(registration.body));
  assert.ok(audienceClient.cookies.has("pressora_audience_token"));
  assert.equal(audienceClient.cookies.has("pressora_token"), false);
  assert.equal((await audienceClient.request("GET", "/api/auth/me")).status, 401);

  await audienceLoginClient.request("GET", "/api/auth/csrf-token");
  const audienceLogin = await audienceLoginClient.request("POST", "/api/audience/login", {
    email: "reader@pressora.test",
    password,
    accountType: "Reader",
  });
  assert.equal(audienceLogin.status, 200, JSON.stringify(audienceLogin.body));
  assert.ok(audienceLoginClient.cookies.has("pressora_audience_token"));
  assert.equal((await audienceLoginClient.request("GET", "/api/audience/me")).status, 200);
  assert.equal((await audienceLoginClient.request("GET", "/api/auth/me")).status, 401);
  const wrongAudienceType = await audienceLoginClient.request("POST", "/api/audience/login", {
    email: "reader@pressora.test",
    password,
    accountType: "Participant",
  });
  assert.equal(wrongAudienceType.status, 401);

  const list = await audienceClient.request(
    "GET",
    "/api/audience/articles?search=public&region=Ontario&category=Local&language=English"
  );
  assert.equal(list.status, 200, JSON.stringify(list.body));
  assert.deepEqual(list.body.data.articles.map((article) => article.id), [String(published._id)]);
  assert.equal(list.body.data.articles[0].content, "Published public story body.");
  assert.equal(list.body.data.articles[0].organization.name, activeOrganization.name);
  assert.equal(list.body.data.articles[0].author, undefined);
  const searchOnly = await audienceClient.request(
    "GET",
    "/api/audience/articles?search=public"
  );
  assert.equal(searchOnly.status, 200, JSON.stringify(searchOnly.body));
  assert.deepEqual(searchOnly.body.data.articles.map((article) => article.id), [
    String(published._id),
  ]);

  const bookmark = await audienceClient.request("PUT", `/api/audience/bookmarks/${published._id}`);
  assert.equal(bookmark.status, 200, JSON.stringify(bookmark.body));
  const draftBookmark = await audienceClient.request(
    "PUT",
    `/api/audience/bookmarks/${(await Article.findOne({ title: "Private draft story" }))._id}`
  );
  assert.equal(draftBookmark.status, 404);
  const history = await audienceClient.request("POST", `/api/audience/history/${published._id}`);
  assert.equal(history.status, 200, JSON.stringify(history.body));
  const bookmarks = await audienceClient.request("GET", "/api/audience/bookmarks");
  assert.deepEqual(bookmarks.body.data.articles.map((article) => article.id), [String(published._id)]);
  const readingHistory = await audienceClient.request("GET", "/api/audience/history");
  assert.deepEqual(
    readingHistory.body.data.history.map((entry) => entry.article.id),
    [String(published._id)]
  );
  const profile = await audienceClient.request("PATCH", "/api/audience/profile", {
    preferences: { language: "English", region: "Ontario", categories: ["Local"] },
  });
  assert.equal(profile.status, 200, JSON.stringify(profile.body));
  assert.deepEqual(profile.body.data.account.preferences.categories, ["Local"]);

  const staffStillAuthenticated = await staffClient.request("GET", "/api/auth/me");
  assert.equal(staffStillAuthenticated.status, 200, JSON.stringify(staffStillAuthenticated.body));
  const newsroomPublishDenied = await audienceClient.request(
    "POST",
    `/api/articles/${published._id}/publish`,
    { expectedVersion: 0 },
    { headers: { "X-Organization-Id": String(activeOrganization._id) } }
  );
  assert.equal(newsroomPublishDenied.status, 401);
  assert.equal((await audienceLoginClient.request("POST", "/api/audience/logout")).status, 200);
  assert.equal((await audienceLoginClient.request("GET", "/api/audience/me")).status, 401);

  const participantClient = createClient(baseUrl);
  const participantLoginClient = createClient(baseUrl);
  await participantClient.request("GET", "/api/auth/csrf-token");
  const participantRegistration = await participantClient.request("POST", "/api/audience/register", {
    fullName: "Audience Participant",
    email: "participant@pressora.test",
    password,
    confirmPassword: password,
    accountType: "Participant",
  });
  assert.equal(participantRegistration.status, 201, JSON.stringify(participantRegistration.body));
  assert.equal(participantRegistration.body.data.account.accountType, "Participant");
  assert.ok(participantClient.cookies.has("pressora_audience_token"));
  assert.equal((await participantClient.request("GET", "/api/audience/me")).status, 200);
  assert.equal((await participantClient.request("GET", "/api/auth/me")).status, 401);

  const duplicateEmailReg = await participantClient.request("POST", "/api/audience/register", {
    fullName: "Duplicate Email",
    email: "participant@pressora.test",
    password,
    confirmPassword: password,
    accountType: "Reader",
  });
  assert.equal(duplicateEmailReg.status, 409);

  await participantLoginClient.request("GET", "/api/auth/csrf-token");
  const wrongParticipantType = await participantLoginClient.request("POST", "/api/audience/login", {
    email: "participant@pressora.test",
    password,
    accountType: "Reader",
  });
  assert.equal(wrongParticipantType.status, 401);

  const participantLogin = await participantLoginClient.request("POST", "/api/audience/login", {
    email: "participant@pressora.test",
    password,
    accountType: "Participant",
  });
  assert.equal(participantLogin.status, 200, JSON.stringify(participantLogin.body));
  assert.equal(participantLogin.body.data.account.accountType, "Participant");
  assert.equal((await participantLoginClient.request("GET", "/api/audience/me")).status, 200);
  assert.equal((await participantLoginClient.request("POST", "/api/audience/logout")).status, 200);
  assert.equal((await participantLoginClient.request("GET", "/api/audience/me")).status, 401);
});
