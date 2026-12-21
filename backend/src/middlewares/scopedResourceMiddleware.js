/**
 * Server-side resource-scope enforcement for assigned organization workspaces.
 * Legacy roles and Admin bypass these helpers, preserving their existing access.
 */
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import Newspaper from "../models/Newspaper.js";
import Edition from "../models/Edition.js";
import NewspaperTemplate from "../models/NewspaperTemplate.js";
import { normalizeScopeKey } from "../config/scopeTypes.js";
import { isScopedPanelRole } from "../services/scopeService.js";
import {
  assertScopedPanelEditionAccess,
  assertScopedPanelNewspaperAccess,
  assertScopedPanelStateKeyAccess,
  getScopedPanelAccessFilter,
} from "../services/scopeService.js";

const roleOf = (req) => req.membership?.role || "";

const scopeArgs = (req) => ({
  organizationId: req.organization._id,
  actorUser: req.user,
  actorRole: roleOf(req),
});

const resolveStateKey = (payload = {}) =>
  normalizeScopeKey(
    payload.distribution?.stateCode ||
      payload.distribution?.state ||
      payload.stateCode ||
      payload.state ||
      ""
  );

/** Attaches the effective scope arrays to req for list filtering. */
export const attachScopedPanelAccess = asyncHandler(async (req, _res, next) => {
  const role = roleOf(req);
  if (!isScopedPanelRole(role)) {
    req.scopedPanelFilter = { bypass: "legacy" };
    return next();
  }

  req.scopedPanelFilter = await getScopedPanelAccessFilter(scopeArgs(req));
  return next();
});

/**
 * Guards newspaper detail/update/delete/category routes by the publication
 * (or state-derived publication) IDs assigned to the actor.
 */
export const requireScopedNewspaperAccess = asyncHandler(async (req, _res, next) => {
  const role = roleOf(req);
  if (!isScopedPanelRole(role)) return next();

  const newspaperId = req.params.newspaperId;
  if (!newspaperId) throw new ApiError(400, "Newspaper ID is required");

  const newspaper = await Newspaper.findOne({
    _id: newspaperId,
    organization: req.organization._id,
  }).lean();
  if (!newspaper) throw new ApiError(404, "Newspaper not found");

  // Designer/Prepress can read assigned publications but cannot mutate them.
  if (role === "Designer" || role === "PrepressOperator") {
    const method = String(req.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
      throw new ApiError(403, "Design/Prepress roles cannot modify publications");
    }
  }

  await assertScopedPanelNewspaperAccess({ ...scopeArgs(req), newspaper });

  // A state-scoped manager may not move a publication outside their state.
  if (req.body && resolveStateKey(req.body)) {
    await assertScopedPanelStateKeyAccess({
      ...scopeArgs(req),
      stateKey: resolveStateKey(req.body),
    });
  }

  return next();
});

/**
 * Guards newspaper creation. StateManager may only create publications inside
 * an assigned state; EditionManager (and other scoped roles) cannot create
 * publications because no publication scope is compatible with their role.
 */
export const requireScopedNewspaperCreateAccess = asyncHandler(async (req, _res, next) => {
  const role = roleOf(req);
  if (!isScopedPanelRole(role)) return next();

  const stateKey = resolveStateKey(req.body);
  if (!stateKey) {
    throw new ApiError(403, "A scoped state is required to create a publication");
  }
  await assertScopedPanelStateKeyAccess({ ...scopeArgs(req), stateKey });
  return next();
});

/**
 * Guards edition create by the target publication. StateManager may create
 * editions only for assigned publications/states; EditionManager is limited to
 * existing assigned editions and therefore cannot create new ones.
 */
export const requireScopedEditionCreateAccess = asyncHandler(async (req, _res, next) => {
  const role = roleOf(req);
  if (!isScopedPanelRole(role)) return next();

  if (role === "Designer" || role === "PrepressOperator" || role === "EditionManager") {
    throw new ApiError(403, "Your scoped role cannot create editions");
  }

  const newspaperId = req.body?.newspaperId;
  if (!newspaperId) throw new ApiError(400, "Newspaper selection is required");

  const newspaper = await Newspaper.findOne({
    _id: newspaperId,
    organization: req.organization._id,
  }).lean();
  if (!newspaper) throw new ApiError(404, "Newspaper not found");

  await assertScopedPanelNewspaperAccess({ ...scopeArgs(req), newspaper });
  return next();
});

/** Guards edition detail/update/delete/duplicate/article/page/export routes. */
export const requireScopedEditionAccess = asyncHandler(async (req, _res, next) => {
  const role = roleOf(req);
  if (!isScopedPanelRole(role)) return next();

  const editionId = req.params.editionId || req.body?.editionId;
  if (!editionId) throw new ApiError(400, "Edition ID is required");

  const edition = await Edition.findOne({
    _id: editionId,
    organization: req.organization._id,
  })
    .populate("newspaper", "_id name")
    .lean();
  if (!edition) throw new ApiError(404, "Edition not found");

  if (
    role === "PrepressOperator" &&
    !["Approved", "Scheduled"].includes(edition.status)
  ) {
    throw new ApiError(403, "Prepress access is limited to approved editions");
  }

  await assertScopedPanelEditionAccess({ ...scopeArgs(req), edition });
  return next();
});

/**
 * Templates have no per-template scope type in the foundation. Scoped roles
 * fail closed: built-in templates remain readable, while custom organization
 * templates are hidden until a template scope resolver exists.
 */
export const requireScopedTemplateAccess = asyncHandler(async (req, _res, next) => {
  const role = roleOf(req);
  if (role === "PrepressOperator") {
    throw new ApiError(403, "Prepress role cannot access newspaper templates");
  }
  if (!isScopedPanelRole(role)) return next();

  const templateId = req.params.templateId;
  if (!templateId) return next();

  const template = await NewspaperTemplate.findOne({
    _id: templateId,
    $or: [
      { organization: req.organization._id },
      { isBuiltIn: true },
    ],
  }).lean();
  if (!template) throw new ApiError(404, "Newspaper template not found.");

  // State/Edition managers remain built-in only (no template scope resolver).
  // Designer/Prepress may read org templates (read-only) within same organization.
  if (!template.isBuiltIn && !["Designer", "PrepressOperator"].includes(role)) {
    throw new ApiError(403, "Scoped roles can only access built-in templates");
  }
  return next();
});

export const denyScopedTemplateMutation = asyncHandler(async (req, _res, next) => {
  if (isScopedPanelRole(roleOf(req))) {
    throw new ApiError(403, "Scoped roles cannot modify organization templates");
  }
  return next();
});

// Prepress is read/validate only for assigned editions/pages.
export const denyScopedEditionMutation = asyncHandler(async (req, _res, next) => {
  const role = roleOf(req);
  if (role === "PrepressOperator") {
    throw new ApiError(403, "Prepress role cannot modify editions or page layouts");
  }
  return next();
});

// Designers can edit page layouts but must not mutate edition metadata/workflow state.
export const denyScopedEditionMetadataMutation = asyncHandler(async (req, _res, next) => {
  const role = roleOf(req);
  if (role === "PrepressOperator") {
    throw new ApiError(403, "Prepress role cannot modify editions or page layouts");
  }
  if (role === "Designer") {
    throw new ApiError(403, "Designer role cannot modify edition metadata or workflow state");
  }
  return next();
});
