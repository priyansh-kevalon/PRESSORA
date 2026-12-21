import mongoose from "mongoose";
import NewspaperTemplate, { TEMPLATE_CATEGORIES } from "../models/NewspaperTemplate.js";
import NewspaperPage from "../models/NewspaperPage.js";
import { BUILT_IN_NEWSPAPER_TEMPLATES } from "../data/builtInNewspaperTemplates.js";
import ApiError from "../utils/ApiError.js";
import { buildSafeRegexFilter } from "../utils/regexHelper.js";
import {
  signElementsImageUrls,
  stripMediaFileSignature,
} from "../utils/mediaAccessUrl.js";

const formatTemplateWithSignedMedia = (
  templateDoc,
  fallbackOrganizationId = null
) => {
  if (!templateDoc) return null;
  const plain =
    typeof templateDoc.toObject === "function"
      ? templateDoc.toObject()
      : { ...templateDoc };

  if (plain.isBuiltIn) {
    return plain;
  }

  const orgId = plain.organization?._id
    ? plain.organization._id.toString()
    : plain.organization?.toString() ||
      fallbackOrganizationId?.toString() ||
      "";

  if (!orgId || !Array.isArray(plain.elements)) {
    return plain;
  }

  return {
    ...plain,
    elements: signElementsImageUrls(plain.elements, orgId),
  };
};

const VALID_PAGE_SIZES = ["A3", "A4", "LETTER", "CUSTOM"];
const VALID_ORIENTATIONS = ["portrait", "landscape"];
const VALID_ELEMENT_TYPES = ["article", "image", "text", "shape"];
const VALID_IMAGE_FITS = ["cover", "contain", "fill"];
const VALID_CROP_POSITIONS = [
  "center",
  "top",
  "bottom",
  "left",
  "right",
  "top left",
  "top right",
  "bottom left",
  "bottom right",
];

const ensureObjectId = (id, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(id);
};

const clampNumber = (val, min, max, fallback) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(Math.max(num, min), max);
};

export const sanitizeTemplateMargins = (margins = {}) => ({
  top: clampNumber(margins?.top, 0, 100, 15),
  right: clampNumber(margins?.right, 0, 100, 15),
  bottom: clampNumber(margins?.bottom, 0, 100, 15),
  left: clampNumber(margins?.left, 0, 100, 15),
});

export const sanitizeTemplateColumns = (columns = {}) => ({
  count: Math.round(clampNumber(columns?.count, 1, 12, 3)),
  gap: clampNumber(columns?.gap, 0, 50, 6),
});

export const sanitizeTemplateMasthead = (masthead = {}) => ({
  enabled: Boolean(masthead?.enabled),
  title: String(masthead?.title || "").trim().slice(0, 160),
  tagline: String(masthead?.tagline || "").trim().slice(0, 240),
  showDivider: masthead?.showDivider !== undefined ? Boolean(masthead.showDivider) : true,
});

export const sanitizeTemplateHeader = (header = {}) => ({
  enabled: Boolean(header?.enabled),
  title: String(header?.title || "").trim().slice(0, 160),
  subtitle: String(header?.subtitle || "").trim().slice(0, 200),
  showDate: header?.showDate !== undefined ? Boolean(header.showDate) : true,
});

export const sanitizeTemplateFooter = (footer = {}) => ({
  enabled: Boolean(footer?.enabled),
  leftText: String(footer?.leftText || "").trim().slice(0, 160),
  showPageNumber: footer?.showPageNumber !== undefined ? Boolean(footer.showPageNumber) : true,
});

const sanitizeTypography = (typography = {}, defaults = {}) => {
  const fontWeights = ["normal", "medium", "semibold", "bold"];
  const alignments = ["left", "center", "right", "justify"];
  return {
    fontFamily: String(typography?.fontFamily || defaults.fontFamily || "Georgia, serif").trim().slice(0, 100),
    fontSize: clampNumber(typography?.fontSize, 6, 144, defaults.fontSize ?? 14),
    fontWeight: fontWeights.includes(typography?.fontWeight)
      ? typography.fontWeight
      : (defaults.fontWeight || "normal"),
    color: String(typography?.color || defaults.color || "#111827").trim().slice(0, 40),
    alignment: alignments.includes(typography?.alignment)
      ? typography.alignment
      : (defaults.alignment || "left"),
    lineHeight: clampNumber(typography?.lineHeight, 0.8, 4, defaults.lineHeight ?? 1.4),
  };
};

/**
 * Normalizes zone elements and strips any live article ObjectId bindings so templates
 * remain cleanly reusable across any newspaper edition.
 */
export const sanitizeTemplateElements = (elements = []) => {
  if (!Array.isArray(elements)) {
    throw new ApiError(400, "Template elements must be an array.");
  }

  return elements.map((el, index) => {
    if (!el || typeof el !== "object" || !VALID_ELEMENT_TYPES.includes(el.type)) {
      throw new ApiError(400, `Invalid template zone type at index ${index}.`);
    }

    const pos = el.position || {};
    const x = clampNumber(pos.x, 0, 100, 0);
    const y = clampNumber(pos.y, 0, 100, 0);
    const width = clampNumber(pos.width, 1, 100, 30);
    const height = clampNumber(pos.height, 1, 100, 25);

    const safeZone = {
      zoneId: String(el.zoneId || `zone-${index + 1}`).trim().slice(0, 80),
      zoneLabel: String(el.zoneLabel || "").trim().slice(0, 80),
      type: el.type,
      position: { x, y, width, height },
      zIndex: Math.round(clampNumber(el.zIndex, 0, 1000, index + 1)),
      article: null,
      typography: sanitizeTypography(el.typography),
    };

    if (el.type === "image") {
      const fit = VALID_IMAGE_FITS.includes(el.image?.fit) ? el.image.fit : "cover";
      const cropPosition = VALID_CROP_POSITIONS.includes(el.image?.cropPosition)
        ? el.image.cropPosition
        : "center";
      safeZone.image = {
        url: stripMediaFileSignature(String(el.image?.url || "")).slice(0, 1000),
        caption: String(el.image?.caption || "").trim().slice(0, 300),
        altText: String(el.image?.altText || "").trim().slice(0, 200),
        fit,
        cropPosition,
      };
    }

    if (el.type === "text") {
      safeZone.text = {
        content: String(el.text?.content || "").trim().slice(0, 5000),
        typography: sanitizeTypography(el.text?.typography || el.typography),
      };
    }

    if (el.type === "shape") {
      const validShapes = ["rectangle", "line", "circle"];
      safeZone.shape = {
        shapeType: validShapes.includes(el.shape?.shapeType) ? el.shape.shapeType : "rectangle",
        fillColor: String(el.shape?.fillColor || "transparent").trim().slice(0, 40),
        borderColor: String(el.shape?.borderColor || "#cbd5e1").trim().slice(0, 40),
        borderWidth: clampNumber(el.shape?.borderWidth, 0, 20, 1),
      };
    }

    return safeZone;
  });
};

let seedInFlight = null;

export const ensureBuiltInTemplates = async () => {
  const existingCount = await NewspaperTemplate.countDocuments({ isBuiltIn: true });
  if (existingCount >= BUILT_IN_NEWSPAPER_TEMPLATES.length) {
    return;
  }

  if (!seedInFlight) {
    seedInFlight = (async () => {
      try {
        for (const tpl of BUILT_IN_NEWSPAPER_TEMPLATES) {
          await NewspaperTemplate.findOneAndUpdate(
            { isBuiltIn: true, slug: tpl.slug },
            {
              $set: {
                ...tpl,
                organization: null,
                isBuiltIn: true,
                status: "Active",
                elements: sanitizeTemplateElements(tpl.elements || []),
              },
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
          );
        }
      } finally {
        seedInFlight = null;
      }
    })();
  }

  await seedInFlight;
};

const getTemplateUsageMap = async (organizationId) => {
  const rows = await NewspaperPage.aggregate([
    {
      $match: {
        organization: ensureObjectId(organizationId, "organization ID"),
        templateId: { $ne: null },
      },
    },
    {
      $group: {
        _id: "$templateId",
        count: { $sum: 1 },
      },
    },
  ]);

  const usageMap = new Map();
  for (const row of rows) {
    usageMap.set(String(row._id), row.count);
  }
  return usageMap;
};

export const listTemplates = async ({
  organizationId,
  builtInOnly = false,
  search = "",
  category = "All",
  pageSize = "All",
  orientation = "All",
  status = "Active",
  sort = "builtInFirst",
}) => {
  await ensureBuiltInTemplates();
  const orgObjectId = ensureObjectId(organizationId, "organization ID");

  const andClauses = builtInOnly
    ? [{ isBuiltIn: true }]
    : [
        {
          $or: [
            { isBuiltIn: true },
            { organization: orgObjectId },
          ],
        },
      ];

  if (status && status !== "All") {
    andClauses.push({ status });
  }

  if (category && category !== "All") {
    andClauses.push({ category });
  }

  if (pageSize && pageSize !== "All") {
    andClauses.push({ pageSize });
  }

  if (orientation && orientation !== "All") {
    andClauses.push({ orientation });
  }

  const regex = buildSafeRegexFilter(search, 120);
  if (regex) {
    andClauses.push({
      $or: [
        { name: regex },
        { description: regex },
        { category: regex },
      ],
    });
  }

  const filter = { $and: andClauses };
  const templates = await NewspaperTemplate.find(filter).lean();
  const usageMap = await getTemplateUsageMap(orgObjectId);

  const enriched = templates.map((tpl) => ({
    ...tpl,
    usageCount: usageMap.get(String(tpl._id)) || 0,
  }));

  enriched.sort((a, b) => {
    switch (sort) {
      case "nameAsc":
        return String(a.name).localeCompare(String(b.name));
      case "nameDesc":
        return String(b.name).localeCompare(String(a.name));
      case "newest":
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      case "mostUsed":
        return (b.usageCount - a.usageCount) || String(a.name).localeCompare(String(b.name));
      case "customFirst":
        return (Number(a.isBuiltIn) - Number(b.isBuiltIn)) || String(a.name).localeCompare(String(b.name));
      case "builtInFirst":
      default:
        return (Number(b.isBuiltIn) - Number(a.isBuiltIn)) || String(a.name).localeCompare(String(b.name));
    }
  });

  return enriched.map((tpl) =>
    formatTemplateWithSignedMedia(tpl, orgObjectId)
  );
};

export const getTemplateById = async ({ organizationId, templateId }) => {
  await ensureBuiltInTemplates();
  const orgObjectId = ensureObjectId(organizationId, "organization ID");
  const tplObjectId = ensureObjectId(templateId, "template ID");

  const template = await NewspaperTemplate.findById(tplObjectId).lean();
  if (!template) {
    throw new ApiError(404, "Newspaper template not found.");
  }

  if (!template.isBuiltIn && String(template.organization) !== String(orgObjectId)) {
    throw new ApiError(403, "You do not have access to this organization template.");
  }

  const usageCount = await NewspaperPage.countDocuments({
    organization: orgObjectId,
    templateId: tplObjectId,
  });

  return formatTemplateWithSignedMedia(
    {
      ...template,
      usageCount,
    },
    orgObjectId
  );
};

const validateTemplateConfigPayload = (payload = {}, isCreate = false) => {
  const result = {};

  if (isCreate || payload.name !== undefined) {
    const name = String(payload.name || "").trim();
    if (!name) {
      throw new ApiError(400, "Template name is required.");
    }
    if (name.length > 120) {
      throw new ApiError(400, "Template name cannot exceed 120 characters.");
    }
    result.name = name;
  }

  if (payload.description !== undefined || isCreate) {
    result.description = String(payload.description || "").trim().slice(0, 500);
  }

  if (payload.category !== undefined || isCreate) {
    const category = payload.category || "Custom";
    if (!TEMPLATE_CATEGORIES.includes(category)) {
      throw new ApiError(400, "Invalid template category.");
    }
    result.category = category;
  }

  if (payload.pageSize !== undefined || isCreate) {
    const pageSize = payload.pageSize || "A4";
    if (!VALID_PAGE_SIZES.includes(pageSize)) {
      throw new ApiError(400, "Invalid template pageSize. Must be A3, A4, LETTER, or CUSTOM.");
    }
    result.pageSize = pageSize;
  }

  if (payload.orientation !== undefined || isCreate) {
    const orientation = payload.orientation || "portrait";
    if (!VALID_ORIENTATIONS.includes(orientation)) {
      throw new ApiError(400, "Invalid template orientation. Must be portrait or landscape.");
    }
    result.orientation = orientation;
  }

  const effectivePageSize = result.pageSize || payload.pageSize;
  if (effectivePageSize === "CUSTOM" || payload.customDimensions !== undefined) {
    if (payload.customDimensions) {
      result.customDimensions = {
        widthMm: clampNumber(payload.customDimensions.widthMm, 100, 1000, 210),
        heightMm: clampNumber(payload.customDimensions.heightMm, 100, 1500, 297),
      };
    } else if (effectivePageSize === "CUSTOM" && isCreate) {
      result.customDimensions = { widthMm: 240, heightMm: 340 };
    }
  }

  if (payload.margins !== undefined || isCreate) {
    result.margins = sanitizeTemplateMargins(payload.margins);
  }

  if (payload.columns !== undefined || isCreate) {
    result.columns = sanitizeTemplateColumns(payload.columns);
  }

  if (payload.masthead !== undefined || isCreate) {
    result.masthead = sanitizeTemplateMasthead(payload.masthead);
  }

  if (payload.header !== undefined || isCreate) {
    result.header = sanitizeTemplateHeader(payload.header);
  }

  if (payload.footer !== undefined || isCreate) {
    result.footer = sanitizeTemplateFooter(payload.footer);
  }

  if (payload.elements !== undefined || isCreate) {
    result.elements = sanitizeTemplateElements(payload.elements || []);
  }

  if (payload.status !== undefined) {
    if (!["Active", "Archived"].includes(payload.status)) {
      throw new ApiError(400, "Invalid template status.");
    }
    result.status = payload.status;
  }

  return result;
};

export const createTemplate = async ({ organizationId, userId, payload }) => {
  const orgObjectId = ensureObjectId(organizationId, "organization ID");
  const validated = validateTemplateConfigPayload(payload, true);

  const created = await NewspaperTemplate.create({
    ...validated,
    organization: orgObjectId,
    isBuiltIn: false,
    slug: undefined,
    status: validated.status || "Active",
    createdBy: userId || null,
    updatedBy: userId || null,
  });

  return formatTemplateWithSignedMedia(
    {
      ...created.toObject(),
      usageCount: 0,
    },
    orgObjectId
  );
};

export const updateTemplate = async ({ organizationId, userId, templateId, payload }) => {
  const orgObjectId = ensureObjectId(organizationId, "organization ID");
  const tplObjectId = ensureObjectId(templateId, "template ID");

  const existing = await NewspaperTemplate.findById(tplObjectId);
  if (!existing) {
    throw new ApiError(404, "Newspaper template not found.");
  }

  if (existing.isBuiltIn) {
    throw new ApiError(
      403,
      "Built-in templates are read-only. Duplicate this template to customize it."
    );
  }

  if (String(existing.organization) !== String(orgObjectId)) {
    throw new ApiError(403, "You do not have permission to edit this organization template.");
  }

  const updates = validateTemplateConfigPayload(payload, false);
  Object.assign(existing, updates, { updatedBy: userId || existing.updatedBy });
  await existing.save();

  const usageCount = await NewspaperPage.countDocuments({
    organization: orgObjectId,
    templateId: tplObjectId,
  });

  return formatTemplateWithSignedMedia(
    {
      ...existing.toObject(),
      usageCount,
    },
    orgObjectId
  );
};

export const duplicateTemplate = async ({ organizationId, userId, templateId, name }) => {
  await ensureBuiltInTemplates();
  const orgObjectId = ensureObjectId(organizationId, "organization ID");
  const tplObjectId = ensureObjectId(templateId, "template ID");

  const source = await NewspaperTemplate.findById(tplObjectId).lean();
  if (!source) {
    throw new ApiError(404, "Source template not found.");
  }

  if (!source.isBuiltIn && String(source.organization) !== String(orgObjectId)) {
    throw new ApiError(403, "You do not have access to duplicate this template.");
  }

  const nextName = String(name || `${source.name} (Copy)`).trim().slice(0, 120);
  if (!nextName) {
    throw new ApiError(400, "Template name is required.");
  }

  const duplicated = await NewspaperTemplate.create({
    organization: orgObjectId,
    isBuiltIn: false,
    slug: undefined,
    name: nextName,
    description: source.description || "",
    category: source.category || "Custom",
    pageSize: source.pageSize || "A4",
    orientation: source.orientation || "portrait",
    customDimensions: source.customDimensions,
    margins: sanitizeTemplateMargins(source.margins),
    columns: sanitizeTemplateColumns(source.columns),
    masthead: sanitizeTemplateMasthead(source.masthead),
    header: sanitizeTemplateHeader(source.header),
    footer: sanitizeTemplateFooter(source.footer),
    elements: sanitizeTemplateElements(source.elements || []),
    status: "Active",
    createdBy: userId || null,
    updatedBy: userId || null,
  });

  return formatTemplateWithSignedMedia(
    {
      ...duplicated.toObject(),
      usageCount: 0,
    },
    orgObjectId
  );
};

export const deleteTemplate = async ({ organizationId, templateId }) => {
  const orgObjectId = ensureObjectId(organizationId, "organization ID");
  const tplObjectId = ensureObjectId(templateId, "template ID");

  const existing = await NewspaperTemplate.findById(tplObjectId);
  if (!existing) {
    throw new ApiError(404, "Newspaper template not found.");
  }

  if (existing.isBuiltIn) {
    throw new ApiError(403, "Built-in templates cannot be deleted.");
  }

  if (String(existing.organization) !== String(orgObjectId)) {
    throw new ApiError(403, "You do not have permission to delete this template.");
  }

  const inUseCount = await NewspaperPage.countDocuments({
    organization: orgObjectId,
    templateId: tplObjectId,
  });

  if (inUseCount > 0) {
    throw new ApiError(
      409,
      `This template is currently used by ${inUseCount} edition page${inUseCount === 1 ? "" : "s"}. Remove it from those pages or archive it before deleting.`
    );
  }

  await NewspaperTemplate.deleteOne({ _id: tplObjectId, organization: orgObjectId });
  return { deletedTemplateId: String(tplObjectId) };
};
