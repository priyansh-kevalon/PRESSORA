import ApiError from "../utils/ApiError.js";
import Newspaper, { NEWSPAPER_STATUSES } from "../models/Newspaper.js";
import NewspaperCategory from "../models/NewspaperCategory.js";
import Edition, { EDITION_STATUSES } from "../models/Edition.js";
import Article from "../models/Article.js";
import EditorialActivity from "../models/EditorialActivity.js";
import { runWithOptionalTransaction } from "../utils/transactionHelper.js";
import { normalizeLanguageCode, getLanguageByCode } from "../utils/languageUtils.js";
import { findIndiaState, validateStateDistrict } from "../utils/indiaGeoUtils.js";
import { stripMediaFileSignature } from "../utils/mediaAccessUrl.js";

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const slugifyText = (value = "") =>
  String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const normalizeSupportedLanguages = (langs) => {
  if (!Array.isArray(langs)) return undefined;
  const out = [];
  const seen = new Set();
  for (const item of langs) {
    if (!item) continue;
    const rawCode = typeof item === "string" ? item : item.code || item.name || "";
    const code = normalizeLanguageCode(rawCode);
    const lang = code ? getLanguageByCode(code) : null;
    const name = (lang?.name || (typeof item === "object" ? item.name : "") || "").trim();
    const script = (lang?.script || (typeof item === "object" ? item.script : "") || "").trim();
    const finalCode = (lang?.code || code || "").trim().toLowerCase();
    const key = finalCode || name.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ code: finalCode, name, script });
  }
  return out;
};

const normalizeDistribution = (input, { partial = false } = {}) => {
  if (input === undefined) return undefined;
  const src = input && typeof input === "object" ? input : {};
  const stateRaw = (src.state || "").trim();
  const stateCodeRaw = (src.stateCode || "").trim();
  const districtRaw = (src.district || "").trim();
  const stateObj = (stateRaw || stateCodeRaw)
    ? findIndiaState({ code: stateCodeRaw, name: stateRaw, slug: stateRaw })
    : null;

  if ((stateRaw || stateCodeRaw) && !stateObj) {
    throw new ApiError(400, "Invalid state/UT in distribution.");
  }
  if (districtRaw && !stateObj) {
    throw new ApiError(400, "State is required when district is provided.");
  }
  if (districtRaw && stateObj) {
    const v = validateStateDistrict({ stateCode: stateObj.code, districtName: districtRaw });
    if (!v.valid) {
      throw new ApiError(400, "District does not belong to the selected state/UT.");
    }
  }

  const districtObj = (districtRaw && stateObj)
    ? validateStateDistrict({ stateCode: stateObj.code, districtName: districtRaw }).district
    : null;

  const normalized = {
    country: (src.country || "").trim(),
    state: stateObj?.name || (partial ? undefined : ""),
    stateCode: stateObj?.code || (partial ? undefined : ""),
    district: districtObj?.name || (districtRaw ? districtRaw : (partial ? undefined : "")),
    districtCode:
      (src.districtCode || districtObj?.code || districtObj?.slug || "").trim() ||
      (partial ? undefined : ""),
    city: (src.city || "").trim(),
    coverageType: (src.coverageType || "").trim(),
    areaLabel: (src.areaLabel || "").trim(),
  };

  // For partial updates, drop undefined keys; for full create, keep empty strings.
  if (partial) {
    Object.keys(normalized).forEach((k) => normalized[k] === undefined && delete normalized[k]);
  }
  return normalized;
};

const resolveLanguageFields = ({ language, languageCode }) => {
  const explicitCode = (languageCode || "").trim();
  const normalizedCode = explicitCode
    ? normalizeLanguageCode(explicitCode)
    : normalizeLanguageCode(language || "");
  const lang = normalizedCode ? getLanguageByCode(normalizedCode) : null;
  if (explicitCode && !lang) {
    throw new ApiError(400, "Unsupported language code.");
  }
  return {
    language: (language || lang?.name || "English").trim() || "English",
    languageCode: lang?.code || "",
  };
};

export const ensureNewspaperInOrganization = async (
  newspaperId,
  organizationId
) => {
  const newspaper = await Newspaper.findById(newspaperId).populate(
    "createdBy",
    "fullName email"
  );

  if (!newspaper) {
    throw new ApiError(404, "Newspaper not found.");
  }

  if (newspaper.organization.toString() !== organizationId.toString()) {
    throw new ApiError(
      403,
      "Access denied. This newspaper belongs to a different organization."
    );
  }

  return newspaper;
};

export const listNewspapersInOrganization = async ({
  organizationId,
  scopeNewspaperIds = null,
  search = "",
  status = "",
  language = "",
  languageCode = "",
  state = "",
  district = "",
  sortBy = "createdAt",
  sortOrder = "desc",
  page = 1,
  limit = 10,
}) => {
  const baseMatch = { organization: organizationId };
  if (Array.isArray(scopeNewspaperIds)) {
    // Scoped roles only ever see explicitly assigned publications. An empty
    // list intentionally resolves to no rows (fail closed).
    baseMatch._id = { $in: scopeNewspaperIds };
  }

  const allOrgsNewspapers = await Newspaper.find(baseMatch).select("status language");
  const stats = {
    totalNewspapers: allOrgsNewspapers.length,
    activeNewspapers: allOrgsNewspapers.filter(
      (n) => n.status === NEWSPAPER_STATUSES.ACTIVE
    ).length,
    inactiveNewspapers: allOrgsNewspapers.filter(
      (n) => n.status === NEWSPAPER_STATUSES.INACTIVE
    ).length,
    archivedNewspapers: allOrgsNewspapers.filter(
      (n) => n.status === NEWSPAPER_STATUSES.ARCHIVED
    ).length,
    languages: Array.from(
      new Set(allOrgsNewspapers.map((n) => n.language).filter(Boolean))
    ).sort(),
  };

  const query = { ...baseMatch };
  if (status && Object.values(NEWSPAPER_STATUSES).includes(status)) {
    query.status = status;
  }
  if (language && language.trim()) {
    query.language = new RegExp(`^${escapeRegex(language.trim())}$`, "i");
  }
  if (languageCode && languageCode.trim()) {
    query.languageCode = normalizeLanguageCode(languageCode.trim()) || languageCode.trim().toLowerCase();
  }
  if (state && state.trim()) {
    query["distribution.state"] = new RegExp(`^${escapeRegex(state.trim())}$`, "i");
  }
  if (district && district.trim()) {
    query["distribution.district"] = new RegExp(`^${escapeRegex(district.trim())}$`, "i");
  }
  if (search && search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    query.$or = [
      { name: pattern },
      { slug: pattern },
      { description: pattern },
      { publisherName: pattern },
      { editorName: pattern },
    ];
  }

  const allowedSortFields = new Set([
    "name",
    "language",
    "status",
    "publicationFrequency",
    "createdAt",
    "updatedAt",
  ]);
  const safeSortBy = allowedSortFields.has(sortBy) ? sortBy : "createdAt";
  const dir = sortOrder === "asc" ? 1 : -1;

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 10, 1), 50);
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);

  const total = await Newspaper.countDocuments(query);
  const totalPages = Math.max(Math.ceil(total / safeLimit), 1);
  const currentPage = Math.min(safePage, totalPages);

  const newspapers = await Newspaper.find(query)
    .populate("createdBy", "fullName email")
    .sort({ [safeSortBy]: dir })
    .skip((currentPage - 1) * safeLimit)
    .limit(safeLimit);

  const newspaperIds = newspapers.map((n) => n._id);
  const [editionCounts, categoryCounts] = await Promise.all([
    newspaperIds.length > 0
      ? Edition.aggregate([
          { $match: { newspaper: { $in: newspaperIds } } },
          {
            $group: {
              _id: "$newspaper",
              total: { $sum: 1 },
              published: {
                $sum: {
                  $cond: [{ $eq: ["$status", EDITION_STATUSES.PUBLISHED] }, 1, 0],
                },
              },
            },
          },
        ])
      : [],
    newspaperIds.length > 0
      ? NewspaperCategory.aggregate([
          { $match: { newspaper: { $in: newspaperIds } } },
          { $group: { _id: "$newspaper", total: { $sum: 1 } } },
        ])
      : [],
  ]);

  const editionMap = new Map(
    editionCounts.map((row) => [row._id.toString(), row])
  );
  const categoryMap = new Map(
    categoryCounts.map((row) => [row._id.toString(), row.total])
  );

  return {
    newspapers: newspapers.map((doc) => {
      const safe = doc.toSafeObject();
      const edStats = editionMap.get(safe.id) || { total: 0, published: 0 };
      return {
        ...safe,
        editionCount: edStats.total,
        publishedEditionCount: edStats.published,
        categoryCount: categoryMap.get(safe.id) || 0,
      };
    }),
    stats,
    pagination: {
      total,
      page: currentPage,
      limit: safeLimit,
      totalPages,
    },
  };
};

export const createNewspaperInOrganization = async ({
  organization,
  user,
  payload,
}) => {
  const rawSlug = payload.slug ? slugifyText(payload.slug) : slugifyText(payload.name);
  if (!rawSlug) {
    throw new ApiError(400, "A valid newspaper name or slug is required.");
  }

  const existing = await Newspaper.findOne({
    organization: organization._id,
    slug: rawSlug,
  });

  if (existing) {
    throw new ApiError(
      409,
      `A newspaper with slug "${rawSlug}" already exists in ${organization.name}.`
    );
  }

  const languageFields = resolveLanguageFields({
    language: payload.language,
    languageCode: payload.languageCode,
  });
  const supportedLanguages = normalizeSupportedLanguages(payload.supportedLanguages);
  const distribution = normalizeDistribution(payload.distribution);

  const created = await runWithOptionalTransaction(async (session) => {
    const [newspaper] = await Newspaper.create(
      [
        {
          organization: organization._id,
          name: payload.name.trim(),
          slug: rawSlug,
          description: (payload.description || "").trim(),
          logo: stripMediaFileSignature(payload.logo || ""),
          coverImage: stripMediaFileSignature(payload.coverImage || ""),
          language: languageFields.language,
          languageCode: languageFields.languageCode,
          supportedLanguages: supportedLanguages ?? [],
          distribution: distribution ?? undefined,
          timezone: (payload.timezone || "UTC").trim(),
          publicationFrequency: payload.publicationFrequency || "Daily",
          publicationDays: Array.isArray(payload.publicationDays)
            ? payload.publicationDays
            : undefined,
          publisherName: (payload.publisherName || "").trim(),
          editorName: (payload.editorName || "").trim(),
          contactEmail: (payload.contactEmail || "").trim().toLowerCase(),
          website: (payload.website || "").trim(),
          address: (payload.address || "").trim(),
          primaryColor: payload.primaryColor || "#0B132B",
          secondaryColor: payload.secondaryColor || "#1D4ED8",
          status: payload.status || NEWSPAPER_STATUSES.ACTIVE,
          createdBy: user._id,
        },
      ],
      session ? { session } : {}
    );

    await EditorialActivity.create(
      [
        {
          organization: organization._id,
          actor: user._id,
          action: "newspaper_created",
          summary: `Created newspaper "${newspaper.name}" (${newspaper.language})`,
          metadata: { newspaperId: newspaper._id.toString() },
        },
      ],
      session ? { session } : {}
    );

    return newspaper;
  });

  await created.populate("createdBy", "fullName email");
  return created.toSafeObject();
};

export const getNewspaperDetails = async ({
  organizationId,
  newspaperId,
}) => {
  const newspaper = await ensureNewspaperInOrganization(
    newspaperId,
    organizationId
  );

  const [editionCounts, recentEditions, categories, articles] =
    await Promise.all([
      Edition.aggregate([
        { $match: { newspaper: newspaper._id, organization: organizationId } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Edition.find({ newspaper: newspaper._id, organization: organizationId })
        .populate("createdBy", "fullName")
        .sort({ publicationDate: -1, createdAt: -1 })
        .limit(8),
      NewspaperCategory.find({
        newspaper: newspaper._id,
        organization: organizationId,
      }).sort({ displayOrder: 1, name: 1 }),
      Article.find({
        organization: organizationId,
        newspaper: newspaper._id,
      })
        .populate("author", "fullName email")
        .populate("category", "name slug")
        .sort({ updatedAt: -1 })
        .limit(12),
    ]);

  const countMap = editionCounts.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const totalEditions = Object.values(countMap).reduce((sum, n) => sum + n, 0);

  return {
    newspaper: newspaper.toSafeObject(),
    metrics: {
      totalEditions,
      publishedEditions: countMap[EDITION_STATUSES.PUBLISHED] || 0,
      draftEditions: countMap[EDITION_STATUSES.DRAFT] || 0,
      scheduledEditions: countMap[EDITION_STATUSES.SCHEDULED] || 0,
      totalCategories: categories.length,
      totalArticles: articles.length,
    },
    categories: categories.map((c) => c.toSafeObject()),
    recentEditions: recentEditions.map((ed) => ({
      id: ed._id.toString(),
      name: ed.name,
      editionCode: ed.editionCode,
      publicationDate: ed.publicationDate,
      language: ed.language,
      region: ed.region,
      status: ed.status,
      pageCount: ed.pageCount,
      articleCount: ed.selectedArticles?.length || 0,
      createdBy: ed.createdBy
        ? { id: ed.createdBy._id.toString(), fullName: ed.createdBy.fullName }
        : null,
      createdAt: ed.createdAt,
    })),
    recentArticles: articles.map((a) => ({
      id: a._id.toString(),
      title: a.title,
      section: a.section,
      language: a.language || "English",
      status: a.status,
      category: a.category
        ? { id: a.category._id.toString(), name: a.category.name }
        : null,
      author: a.author
        ? { id: a.author._id.toString(), fullName: a.author.fullName }
        : null,
      updatedAt: a.updatedAt,
    })),
  };
};

export const updateNewspaperInOrganization = async ({
  organizationId,
  newspaperId,
  user,
  updates,
}) => {
  const newspaper = await ensureNewspaperInOrganization(
    newspaperId,
    organizationId
  );

  if (updates.slug !== undefined) {
    const nextSlug = slugifyText(updates.slug);
    if (!nextSlug) {
      throw new ApiError(400, "Invalid newspaper slug.");
    }
    if (nextSlug !== newspaper.slug) {
      const collision = await Newspaper.findOne({
        organization: organizationId,
        slug: nextSlug,
        _id: { $ne: newspaper._id },
      });
      if (collision) {
        throw new ApiError(
          409,
          `Another newspaper already uses the slug "${nextSlug}" in this organization.`
        );
      }
      newspaper.slug = nextSlug;
    }
  }

  const stringFields = [
    "name",
    "description",
    "logo",
    "coverImage",
    "timezone",
    "publisherName",
    "editorName",
    "website",
    "address",
    "primaryColor",
    "secondaryColor",
  ];

  for (const field of stringFields) {
    if (updates[field] !== undefined) {
      const value = updates[field] === null ? "" : String(updates[field]).trim();
      newspaper[field] =
        field === "logo" || field === "coverImage"
          ? stripMediaFileSignature(value)
          : value;
    }
  }

  if (updates.language !== undefined || updates.languageCode !== undefined) {
    const resolved = resolveLanguageFields({
      language: updates.language !== undefined ? updates.language : newspaper.language,
      languageCode: updates.languageCode !== undefined ? updates.languageCode : newspaper.languageCode,
    });
    newspaper.language = resolved.language;
    newspaper.languageCode = resolved.languageCode;
  }

  if (updates.supportedLanguages !== undefined) {
    newspaper.supportedLanguages = normalizeSupportedLanguages(updates.supportedLanguages) || [];
  }

  if (updates.distribution !== undefined) {
    const normalized = normalizeDistribution(updates.distribution, { partial: false });
    newspaper.distribution = {
      ...(newspaper.distribution?.toObject?.() || newspaper.distribution || {}),
      ...(normalized || {}),
    };
  }

  if (updates.contactEmail !== undefined) {
    newspaper.contactEmail = String(updates.contactEmail).trim().toLowerCase();
  }
  if (updates.publicationFrequency !== undefined) {
    newspaper.publicationFrequency = updates.publicationFrequency;
  }
  if (Array.isArray(updates.publicationDays)) {
    newspaper.publicationDays = updates.publicationDays;
  }
  if (updates.status !== undefined) {
    newspaper.status = updates.status;
  }

  await newspaper.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "newspaper_updated",
    summary: `Updated newspaper settings for "${newspaper.name}"`,
    metadata: { newspaperId: newspaper._id.toString() },
  });

  await newspaper.populate("createdBy", "fullName email");
  return newspaper.toSafeObject();
};

export const archiveOrDeleteNewspaper = async ({
  organizationId,
  newspaperId,
  user,
  permanent = false,
}) => {
  const newspaper = await ensureNewspaperInOrganization(
    newspaperId,
    organizationId
  );

  if (permanent) {
    const [linkedEdition, linkedArticle] = await Promise.all([
      Edition.exists({ newspaper: newspaper._id, organization: organizationId }),
      Article.exists({ newspaper: newspaper._id, organization: organizationId }),
    ]);

    if (linkedEdition || linkedArticle) {
      throw new ApiError(
        409,
        "Cannot permanently delete a newspaper that still has linked editions or articles. Archive it instead."
      );
    }

    await runWithOptionalTransaction(async (session) => {
      await NewspaperCategory.deleteMany(
        { newspaper: newspaper._id, organization: organizationId },
        session ? { session } : {}
      );
      await Newspaper.deleteOne(
        { _id: newspaper._id },
        session ? { session } : {}
      );
      await EditorialActivity.create(
        [
          {
            organization: organizationId,
            actor: user._id,
            action: "newspaper_deleted",
            summary: `Permanently deleted newspaper "${newspaper.name}"`,
          },
        ],
        session ? { session } : {}
      );
    });

    return {
      archived: false,
      deleted: true,
      id: newspaper._id.toString(),
    };
  }

  newspaper.status = NEWSPAPER_STATUSES.ARCHIVED;
  await newspaper.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "newspaper_archived",
    summary: `Archived newspaper "${newspaper.name}"`,
    metadata: { newspaperId: newspaper._id.toString() },
  });

  return {
    archived: true,
    deleted: false,
    newspaper: newspaper.toSafeObject(),
  };
};
