import test from "node:test";
import assert from "node:assert/strict";
import {
  inspectMongoUri,
  normalizeDbRequired,
  normalizeNodeEnv,
  resolveMongoUri,
} from "../src/config/env.js";
import { getMongoUriDiagnostics } from "../src/config/db.js";

test("normalizeNodeEnv detects production and trims/case-normalizes", () => {
  assert.equal(normalizeNodeEnv("production"), "production");
  assert.equal(normalizeNodeEnv(" Production "), "production");
  assert.equal(normalizeNodeEnv(undefined), "development");
});

test("normalizeDbRequired treats trimmed true as enabled and requires DB in production", () => {
  assert.equal(normalizeDbRequired(" true ", { isProductionEnv: false }), true);
  assert.equal(normalizeDbRequired("false", { isProductionEnv: false }), false);
  assert.equal(normalizeDbRequired("", { isProductionEnv: false }), false);
  assert.equal(normalizeDbRequired("false", { isProductionEnv: true }), true);
});

test("inspectMongoUri accepts valid mongodb:// URI", () => {
  const info = inspectMongoUri("mongodb://127.0.0.1:27017/pressora");
  assert.equal(info.present, true);
  assert.equal(info.validScheme, true);
  assert.equal(info.startsWithMongo, true);
  assert.equal(info.startsWithMongoSrv, false);
  assert.equal(info.hasLeadingOrTrailingWhitespace, false);
});

test("inspectMongoUri accepts valid mongodb+srv:// URI", () => {
  const info = inspectMongoUri("mongodb+srv://cluster.example.net/pressora");
  assert.equal(info.present, true);
  assert.equal(info.validScheme, true);
  assert.equal(info.startsWithMongo, false);
  assert.equal(info.startsWithMongoSrv, true);
});

test("inspectMongoUri detects leading/trailing whitespace without exposing value", () => {
  const raw = "  mongodb+srv://cluster.example.net/pressora  ";
  const info = inspectMongoUri(raw);
  assert.equal(info.hasLeadingOrTrailingWhitespace, true);
  assert.equal(info.validScheme, true);
  assert.equal(info.trimmed, "mongodb+srv://cluster.example.net/pressora");
});

test("resolveMongoUri trims whitespace and preserves valid value", () => {
  const resolved = resolveMongoUri("  mongodb://127.0.0.1:27017/pressora  ", {
    requireDb: true,
  });
  assert.equal(resolved, "mongodb://127.0.0.1:27017/pressora");
});

test("resolveMongoUri fails clearly for missing URI when DB is required", () => {
  assert.throws(
    () => resolveMongoUri("", { requireDb: true }),
    /MONGODB_URI is required when the database is required/
  );
  assert.throws(
    () => resolveMongoUri(undefined, { requireDb: true }),
    /MONGODB_URI is required when the database is required/
  );
});

test("resolveMongoUri fails clearly for invalid URI scheme when DB is required", () => {
  assert.throws(
    () => resolveMongoUri("postgres://db.example.com/app", { requireDb: true }),
    /must start with mongodb:\/\//
  );
  assert.throws(
    () => resolveMongoUri("mongodb+srv//missing-colon", { requireDb: true }),
    /must start with mongodb:\/\//
  );
});

test("resolveMongoUri preserves local development fallback when database is optional", () => {
  const resolvedMissing = resolveMongoUri("", { requireDb: false });
  const resolvedInvalid = resolveMongoUri("not-a-mongo-uri", { requireDb: false });
  assert.equal(resolvedMissing, "mongodb://127.0.0.1:27017/pressora");
  assert.equal(resolvedInvalid, "mongodb://127.0.0.1:27017/pressora");
});

test("diagnostics never expose URI secrets or credentials", () => {
  const secretUri =
    "  mongodb+srv://userName:SuperSecretPassword@cluster0.example.mongodb.net/pressora?retryWrites=true&w=majority  ";
  const diagnostics = getMongoUriDiagnostics(secretUri);

  assert.deepEqual(Object.keys(diagnostics).sort(), [
    "hasLeadingOrTrailingWhitespace",
    "length",
    "present",
    "startsWithMongo",
    "startsWithMongoSrv",
  ]);
  assert.equal(diagnostics.present, true);
  assert.equal(diagnostics.hasLeadingOrTrailingWhitespace, true);
  assert.equal(diagnostics.startsWithMongo, false);
  assert.equal(diagnostics.startsWithMongoSrv, true);
  assert.equal(typeof diagnostics.length, "number");

  const serialized = JSON.stringify(diagnostics);
  assert.doesNotMatch(serialized, /SuperSecretPassword/);
  assert.doesNotMatch(serialized, /userName/);
  assert.doesNotMatch(serialized, /cluster0\.example\.mongodb\.net/);
  assert.doesNotMatch(serialized, /mongodb\+srv:\/\/userName/);
});
