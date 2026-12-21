import ApiError from "../utils/ApiError.js";
import Edition, { EDITION_STATUSES } from "../models/Edition.js";
import Newspaper, { NEWSPAPER_STATUSES } from "../models/Newspaper.js";
import NewspaperCategory from "../models/NewspaperCategory.js";
import Article, { ARTICLE_STATUSES } from "../models/Article.js";
import EditorialActivity from "../models/EditorialActivity.js";
import { PERMISSIONS, roleHasPermission } from "../config/permissions.js";
import { ensureNewspaperInOrganization } from "./newspaperService.js";
import { runWithOptionalTransaction } from "../utils/transactionHelper.js";
import { normalizeLanguageCode, getLanguageByCode } from "../utils/languageUtils.js";
import { findIndiaState, validateStateDistrict } from "../utils/indiaGeoUtils.js";

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const resolveEditionLanguageFields = ({ language, languageCode, fallbackLanguage }) => {
  const baseLanguage = (language || fallbackLanguage || "English").trim() || "English";
  const explicitCode = (languageCode || "").trim();
  const normalizedCode = explicitCode
    ? normalizeLanguageCode(explicitCode)
    : normalizeLanguageCode(baseLanguage);
  const lang = normalizedCode ? getLanguageByCode(normalizedCode) : null;
  if (explicitCode && !lang) throw new ApiError(400, "Unsupported language code.");
  return {
    language: lang?.name || baseLanguage,
    languageCode: lang?.code || "",
  };
};

const normalizeEditionDistribution = (input, { partial = false } = {}) => {
  if (input === undefined) return undefined;
  const src = input && typeof input === "object" ? input : {};
  const stateRaw = (src.state || "").trim();
  const districtRaw = (src.district || "").trim();
  const stateObj = stateRaw ? findIndiaState({ name: stateRaw, code: stateRaw, slug: stateRaw }) : null;
  if (stateRaw && !stateObj) throw new ApiError(400, "Invalid state/UT in distribution.");
  if (districtRaw && !stateObj) throw new ApiError(400, "State is required when district is provided.");
  if (districtRaw && stateObj) {
    const v = validateStateDistrict({ stateCode: stateObj.code, districtName: districtRaw });
    if (!v.valid) throw new ApiError(400, "District does not belong to the selected state/UT.");
  }
  const districtObj = (districtRaw && stateObj)
    ? validateStateDistrict({ stateCode: stateObj.code, districtName: districtRaw }).district
    : null;
  const out = {
    state: stateObj?.name || (partial ? undefined : ""),
    district: districtObj?.name || (districtRaw ? districtRaw : (partial ? undefined : "")),
    city: (src.city || "").trim(),
    areaLabel: (src.areaLabel || "").trim(),
  };
  if (partial) Object.keys(out).forEach((k) => out[k] === undefined && delete out[k]);
  return out;
};

const ADMIN_WORKFLOW_TARGET_STATUSES = new Set([
  EDITION_STATUSES.APPROVED,
  EDITION_STATUSES.SCHEDULED,
  EDITION_STATUSES.PUBLISHED,
  EDITION_STATUSES.ARCHIVED,
]);

const EDITOR_WORKFLOW_TARGET_STATUSES = new Set([
  EDITION_STATUSES.DRAFT,
  EDITION_STATUSES.IN_PROGRESS,
  EDITION_STATUSES.READY_FOR_REVIEW,
]);

export const EDITION_STATUS_TRANSITIONS = Object.freeze({
  [EDITION_STATUSES.DRAFT]: Object.freeze([
    EDITION_STATUSES.IN_PROGRESS,
    EDITION_STATUSES.READY_FOR_REVIEW,
    EDITION_STATUSES.ARCHIVED,
  ]),
  [EDITION_STATUSES.IN_PROGRESS]: Object.freeze([
    EDITION_STATUSES.READY_FOR_REVIEW,
    EDITION_STATUSES.APPROVED,
    EDITION_STATUSES.ARCHIVED,
  ]),
  [EDITION_STATUSES.READY_FOR_REVIEW]: Object.freeze([
    EDITION_STATUSES.APPROVED,
    EDITION_STATUSES.ARCHIVED,
  ]),
  [EDITION_STATUSES.APPROVED]: Object.freeze([
    EDITION_STATUSES.SCHEDULED,
    EDITION_STATUSES.PUBLISHED,
    EDITION_STATUSES.ARCHIVED,
  ]),
  [EDITION_STATUSES.SCHEDULED]: Object.freeze([
    EDITION_STATUSES.PUBLISHED,
    EDITION_STATUSES.ARCHIVED,
  ]),
  [EDITION_STATUSES.PUBLISHED]: Object.freeze([EDITION_STATUSES.ARCHIVED]),
  [EDITION_STATUSES.ARCHIVED]: Object.freeze([]),
});

const assertValidEditionStatusTransition = (currentStatus, nextStatus) => {
  const allowedTargets = EDITION_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowedTargets.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid edition status transition from "${currentStatus}" to "${nextStatus}".`
    );
  }
};

const formatEditionSummary = (doc) => ({
  id: doc._id.toString(),
  organization: doc.organization?._id
    ? doc.organization._id.toString()
    : doc.organization?.toString(),
  newspaper: doc.newspaper?._id
    ? {
        id: doc.newspaper._id.toString(),
        name: doc.newspaper.name,
        slug: doc.newspaper.slug,
        language: doc.newspaper.language,
        primaryColor: doc.newspaper.primaryColor,
        status: doc.newspaper.status,
      }
    : doc.newspaper?.toString() || null,
  name: doc.name,
  editionCode: doc.editionCode,
  publicationDate: doc.publicationDate,
  language: doc.language,
  languageCode: doc.languageCode || "",
  region: doc.region || "National",
  distribution: {
    state: doc.distribution?.state || "",
    district: doc.distribution?.district || "",
    city: doc.distribution?.city || "",
    areaLabel: doc.distribution?.areaLabel || "",
  },
  timezone: doc.timezone,
  status: doc.status,
  pageCount: doc.pageCount,
  scheduledAt: doc.scheduledAt,
  publishedAt: doc.publishedAt,
  categoryCount: Array.isArray(doc.categories) ? doc.categories.length : 0,
  categories: Array.isArray(doc.categories)
    ? doc.categories.map((cat) =>
        cat?._id
          ? { id: cat._id.toString(), name: cat.name, slug: cat.slug }
          : cat.toString()
      )
    : [],
  articleCount: Array.isArray(doc.selectedArticles)
    ? doc.selectedArticles.length
    : 0,
  createdBy: doc.createdBy?._id
    ? {
        id: doc.createdBy._id.toString(),
        fullName: doc.createdBy.fullName,
        email: doc.createdBy.email,
      }
    : doc.createdBy?.toString() || null,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

export const ensureEditionInOrganization = async (
  editionId,
  organizationId
) => {
  const edition = await Edition.findById(editionId)
    .populate("newspaper", "name slug language primaryColor secondaryColor status organization")
    .populate("categories", "name slug status displayOrder")
    .populate("createdBy", "fullName email")
    .populate({
      path: "selectedArticles.article",
      populate: [
        { path: "author", select: "fullName email" },
        { path: "category", select: "name slug newspaper" },
      ],
    });

  if (!edition) {
    throw new ApiError(404, "Edition not found.");
  }

  if (edition.organization.toString() !== organizationId.toString()) {
    throw new ApiError(
      403,
      "Access denied. This edition belongs to a different organization."
    );
  }

  return edition;
};

const validateCategoriesForNewspaper = async (
  categoryIds = [],
  newspaperId,
  organizationId
) => {
  if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
    return [];
  }

  const uniqueIds = Array.from(new Set(categoryIds.map((id) => String(id))));
  const found = await NewspaperCategory.find({
    _id: { $in: uniqueIds },
    newspaper: newspaperId,
    organization: organizationId,
  });

  if (found.length !== uniqueIds.length) {
    throw new ApiError(
      400,
      "All selected categories must belong to the selected newspaper."
    );
  }

  return found.map((c) => c._id);
};

const validateArticleEligibilityForEdition = async ({
  articleId,
  organizationId,
  newspaperId,
  newspaperCategories,
}) => {
  const article = await Article.findById(articleId).populate(
    "category",
    "name slug newspaper"
  );

  if (!article) {
    throw new ApiError(404, "Article not found.");
  }

  if (article.organization.toString() !== organizationId.toString()) {
    throw new ApiError(
      403,
      "Access denied. Articles from another organization cannot be added to this edition."
    );
  }

  if (article.status !== ARTICLE_STATUSES.APPROVED) {
    throw new ApiError(
      400,
      `Only Approved articles can be added to an edition. Current status is "${article.status}".`
    );
  }

  if (
    article.newspaper &&
    article.newspaper.toString() !== newspaperId.toString()
  ) {
    throw new ApiError(
      400,
      "Article belongs to a different newspaper and cannot be added to this edition."
    );
  }

  if (article.category) {
    if (article.category.newspaper.toString() !== newspaperId.toString()) {
      throw new ApiError(
        400,
        "Article category does not belong to the selected newspaper."
      );
    }
  }
  // Note: when an article has no category assigned, do not block it solely because
  // its section text doesn't match a newspaper category name. Eligibility is enforced
  // by organization + approved status + newspaper scope (and category ownership when set).

  return article;
};

const formatEditionDetails = (edition) => {
  const sortedEntries = [...(edition.selectedArticles || [])].sort(
    (a, b) => a.order - b.order
  );

  return {
    ...formatEditionSummary(edition),
    selectedArticles: sortedEntries
      .filter((entry) => entry.article)
      .map((entry, idx) => ({
        order: idx,
        addedAt: entry.addedAt,
        article: {
          id: entry.article._id.toString(),
          title: entry.article.title,
          section: entry.article.section,
          language: entry.article.language || "English",
          summary: entry.article.summary || "",
          content: entry.article.content || "",
          status: entry.article.status,
          category: entry.article.category
            ? {
                id: entry.article.category._id.toString(),
                name: entry.article.category.name,
                slug: entry.article.category.slug,
              }
            : null,
          author: entry.article.author
            ? {
                id: entry.article.author._id.toString(),
                fullName: entry.article.author.fullName,
                email: entry.article.author.email,
              }
            : null,
          updatedAt: entry.article.updatedAt,
          createdAt: entry.article.createdAt,
        },
      })),
  };
};

export const listEditionsInOrganization = async ({
  organizationId,
  scopeNewspaperIds = null,
  scopeEditionIds = null,
  productionOnly = false,
  newspaperId = "",
  status = "",
  language = "",
  languageCode = "",
  state = "",
  district = "",
  search = "",
  dateFrom = "",
  dateTo = "",
  sortBy = "publicationDate",
  sortOrder = "desc",
  page = 1,
  limit = 10,
}) => {
  const baseMatch = { organization: organizationId };
  if (productionOnly) {
    baseMatch.status = {
      $in: [EDITION_STATUSES.APPROVED, EDITION_STATUSES.SCHEDULED],
    };
  }
  if (Array.isArray(scopeNewspaperIds) || Array.isArray(scopeEditionIds)) {
    // Publication/state assignments include their editions; edition assignments
    // remain limited to the explicit edition IDs. Empty arrays fail closed.
    baseMatch.$or = [
      { newspaper: { $in: scopeNewspaperIds || [] } },
      { _id: { $in: scopeEditionIds || [] } },
    ];
  }

  const allEditions = await Edition.find(baseMatch).select("status language");
  const stats = {
    totalEditions: allEditions.length,
    draftEditions: allEditions.filter((e) => e.status === EDITION_STATUSES.DRAFT)
      .length,
    inProgressEditions: allEditions.filter(
      (e) => e.status === EDITION_STATUSES.IN_PROGRESS
    ).length,
    readyForReviewEditions: allEditions.filter(
      (e) => e.status === EDITION_STATUSES.READY_FOR_REVIEW
    ).length,
    approvedEditions: allEditions.filter(
      (e) => e.status === EDITION_STATUSES.APPROVED
    ).length,
    scheduledEditions: allEditions.filter(
      (e) => e.status === EDITION_STATUSES.SCHEDULED
    ).length,
    publishedEditions: allEditions.filter(
      (e) => e.status === EDITION_STATUSES.PUBLISHED
    ).length,
    archivedEditions: allEditions.filter(
      (e) => e.status === EDITION_STATUSES.ARCHIVED
    ).length,
    languages: Array.from(
      new Set(allEditions.map((e) => e.language).filter(Boolean))
    ).sort(),
  };

  const query = { ...baseMatch };
  if (newspaperId && newspaperId.trim()) {
    query.newspaper = newspaperId.trim();
  }
  if (status && Object.values(EDITION_STATUSES).includes(status)) {
    if (
      productionOnly &&
      ![EDITION_STATUSES.APPROVED, EDITION_STATUSES.SCHEDULED].includes(status)
    ) {
      query._id = { $in: [] };
    } else {
      query.status = status;
    }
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
  if (dateFrom || dateTo) {
    query.publicationDate = {};
    if (dateFrom) query.publicationDate.$gte = new Date(dateFrom);
    if (dateTo) query.publicationDate.$lte = new Date(dateTo);
  }
  if (search && search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    query.$or = [
      { name: pattern },
      { editionCode: pattern },
      { region: pattern },
    ];
  }

  const allowedSorts = new Set([
    "publicationDate",
    "name",
    "editionCode",
    "status",
    "createdAt",
    "updatedAt",
  ]);
  const safeSort = allowedSorts.has(sortBy) ? sortBy : "publicationDate";
  const dir = sortOrder === "asc" ? 1 : -1;

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 10, 1), 50);
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);

  const total = await Edition.countDocuments(query);
  const totalPages = Math.max(Math.ceil(total / safeLimit), 1);
  const currentPage = Math.min(safePage, totalPages);

  const editions = await Edition.find(query)
    .populate("newspaper", "name slug language primaryColor status")
    .populate("categories", "name slug")
    .populate("createdBy", "fullName email")
    .sort({ [safeSort]: dir, createdAt: -1 })
    .skip((currentPage - 1) * safeLimit)
    .limit(safeLimit);

  return {
    editions: editions.map(formatEditionSummary),
    stats,
    pagination: {
      total,
      page: currentPage,
      limit: safeLimit,
      totalPages,
    },
  };
};

export const createEditionInOrganization = async ({
  organization,
  user,
  payload,
}) => {
  const newspaper = await ensureNewspaperInOrganization(
    payload.newspaperId,
    organization._id
  );

  if (newspaper.status === NEWSPAPER_STATUSES.ARCHIVED) {
    throw new ApiError(
      400,
      `Cannot create editions for archived newspaper "${newspaper.name}".`
    );
  }

  const normalizedCode = payload.editionCode.trim().toUpperCase();
  const duplicateCode = await Edition.findOne({
    newspaper: newspaper._id,
    editionCode: normalizedCode,
  });

  if (duplicateCode) {
    throw new ApiError(
      409,
      `Edition code "${normalizedCode}" already exists for ${newspaper.name}.`
    );
  }

  const validCategoryIds = await validateCategoriesForNewspaper(
    payload.categories || [],
    newspaper._id,
    organization._id
  );

  const newspaperCategories = await NewspaperCategory.find({
    newspaper: newspaper._id,
    organization: organization._id,
  });

  const initialArticleIds = Array.isArray(payload.selectedArticleIds)
    ? Array.from(new Set(payload.selectedArticleIds.map((id) => String(id))))
    : [];

  const validatedEntries = [];
  for (let i = 0; i < initialArticleIds.length; i += 1) {
    const art = await validateArticleEligibilityForEdition({
      articleId: initialArticleIds[i],
      organizationId: organization._id,
      newspaperId: newspaper._id,
      newspaperCategories,
    });
    validatedEntries.push({
      article: art._id,
      order: i,
      addedBy: user._id,
      addedAt: new Date(),
    });
  }

  const languageFields = resolveEditionLanguageFields({
    language: payload.language,
    languageCode: payload.languageCode,
    fallbackLanguage: newspaper.language || "English",
  });
  const distribution = normalizeEditionDistribution(payload.distribution);

  const created = await runWithOptionalTransaction(async (session) => {
    const [edition] = await Edition.create(
      [
        {
          organization: organization._id,
          newspaper: newspaper._id,
          name: payload.name.trim(),
          editionCode: normalizedCode,
          publicationDate: new Date(payload.publicationDate),
          language: languageFields.language,
          languageCode: languageFields.languageCode,
          region: (payload.region || "National").trim(),
          distribution: distribution ?? undefined,
          timezone: (payload.timezone || newspaper.timezone || "UTC").trim(),
          categories: validCategoryIds,
          status: EDITION_STATUSES.DRAFT,
          selectedArticles: validatedEntries,
          pageCount: payload.pageCount ?? 8,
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
          action: "edition_created",
          summary: `Created edition "${edition.name}" (${edition.editionCode}) for ${newspaper.name}`,
          metadata: {
            editionId: edition._id.toString(),
            newspaperId: newspaper._id.toString(),
          },
        },
      ],
      session ? { session } : {}
    );

    return edition;
  });

  const hydrated = await ensureEditionInOrganization(
    created._id,
    organization._id
  );
  return formatEditionDetails(hydrated);
};

export const getEditionDetails = async ({ organizationId, editionId }) => {
  const edition = await ensureEditionInOrganization(editionId, organizationId);
  return formatEditionDetails(edition);
};

export const updateEditionInOrganization = async ({
  organizationId,
  editionId,
  membershipRole,
  user,
  updates,
}) => {
  const edition = await ensureEditionInOrganization(editionId, organizationId);
  const newspaperId = edition.newspaper._id;

  if (updates.editionCode !== undefined) {
    const nextCode = updates.editionCode.trim().toUpperCase();
    if (nextCode !== edition.editionCode) {
      const collision = await Edition.findOne({
        newspaper: newspaperId,
        editionCode: nextCode,
        _id: { $ne: edition._id },
      });
      if (collision) {
        throw new ApiError(
          409,
          `Edition code "${nextCode}" already exists for ${edition.newspaper.name}.`
        );
      }
      edition.editionCode = nextCode;
    }
  }

  if (updates.name !== undefined) {
    edition.name = updates.name.trim();
  }
  if (updates.publicationDate !== undefined) {
    edition.publicationDate = new Date(updates.publicationDate);
  }
  if (updates.language !== undefined || updates.languageCode !== undefined) {
    const resolved = resolveEditionLanguageFields({
      language: updates.language !== undefined ? updates.language : edition.language,
      languageCode: updates.languageCode !== undefined ? updates.languageCode : edition.languageCode,
      fallbackLanguage: edition.language,
    });
    edition.language = resolved.language;
    edition.languageCode = resolved.languageCode;
  }
  if (updates.region !== undefined) {
    edition.region = updates.region.trim();
  }
  if (updates.distribution !== undefined) {
    const normalized = normalizeEditionDistribution(updates.distribution, { partial: false });
    edition.distribution = {
      ...(edition.distribution?.toObject?.() || edition.distribution || {}),
      ...(normalized || {}),
    };
    // Keep legacy region in sync when areaLabel/state provided and region not explicitly set
    if (updates.region === undefined) {
      const label = (normalized?.areaLabel || normalized?.district || normalized?.state || "").trim();
      if (label) edition.region = label;
    }
  }
  if (updates.timezone !== undefined) {
    edition.timezone = updates.timezone.trim();
  }
  if (updates.pageCount !== undefined) {
    edition.pageCount = updates.pageCount;
  }
  if (updates.categories !== undefined) {
    edition.categories = await validateCategoriesForNewspaper(
      updates.categories,
      newspaperId,
      organizationId
    );
  }
  if (updates.scheduledAt !== undefined) {
    edition.scheduledAt = updates.scheduledAt ? new Date(updates.scheduledAt) : null;
  }

  if (updates.status !== undefined && updates.status !== edition.status) {
    const nextStatus = updates.status;

    if (ADMIN_WORKFLOW_TARGET_STATUSES.has(nextStatus)) {
      const hasAdminWorkflow =
        nextStatus === EDITION_STATUSES.PUBLISHED
          ? roleHasPermission(membershipRole, PERMISSIONS.EDITIONS_PUBLISH)
          : roleHasPermission(membershipRole, PERMISSIONS.EDITIONS_APPROVE);

      if (!hasAdminWorkflow) {
        throw new ApiError(
          403,
          `Permission denied. Only authorized Admins can move an edition to "${nextStatus}".`
        );
      }
    } else if (EDITOR_WORKFLOW_TARGET_STATUSES.has(nextStatus)) {
      if (!roleHasPermission(membershipRole, PERMISSIONS.EDITIONS_MANAGE)) {
        throw new ApiError(403, "Permission denied to update edition status.");
      }
    }

    assertValidEditionStatusTransition(edition.status, nextStatus);

    if (
      [EDITION_STATUSES.PUBLISHED, EDITION_STATUSES.SCHEDULED].includes(
        nextStatus
      ) &&
      (!edition.selectedArticles || edition.selectedArticles.length === 0)
    ) {
      throw new ApiError(
        400,
        `Cannot mark edition as "${nextStatus}" without at least one selected article.`
      );
    }

    if (nextStatus === EDITION_STATUSES.SCHEDULED && !edition.scheduledAt) {
      edition.scheduledAt = edition.publicationDate;
    }

    if (nextStatus === EDITION_STATUSES.PUBLISHED && !edition.publishedAt) {
      edition.publishedAt = new Date();
    }

    edition.status = nextStatus;
  }

  await edition.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "edition_updated",
    summary: `Updated edition "${edition.name}" (${edition.status})`,
    metadata: {
      editionId: edition._id.toString(),
      newspaperId: newspaperId.toString(),
    },
  });

  const hydrated = await ensureEditionInOrganization(edition._id, organizationId);
  return formatEditionDetails(hydrated);
};

export const duplicateEditionInOrganization = async ({
  organizationId,
  editionId,
  user,
  overrides = {},
}) => {
  const source = await ensureEditionInOrganization(editionId, organizationId);
  const newspaper = await Newspaper.findById(source.newspaper._id);

  if (!newspaper || newspaper.status === NEWSPAPER_STATUSES.ARCHIVED) {
    throw new ApiError(
      400,
      "Cannot duplicate an edition belonging to an archived newspaper."
    );
  }

  let candidateCode = overrides.editionCode
    ? overrides.editionCode.trim().toUpperCase()
    : `${source.editionCode}-COPY`;

  if (!overrides.editionCode) {
    let suffix = 1;
    while (
      await Edition.exists({
        newspaper: source.newspaper._id,
        editionCode: candidateCode,
      })
    ) {
      suffix += 1;
      candidateCode = `${source.editionCode}-COPY${suffix}`;
    }
  } else {
    const exists = await Edition.exists({
      newspaper: source.newspaper._id,
      editionCode: candidateCode,
    });
    if (exists) {
      throw new ApiError(
        409,
        `Edition code "${candidateCode}" already exists for ${newspaper.name}.`
      );
    }
  }

  const eligibleCopiedArticles = (source.selectedArticles || [])
    .filter((entry) => entry.article && entry.article.status === ARTICLE_STATUSES.APPROVED)
    .map((entry, index) => ({
      article: entry.article._id,
      order: index,
      addedBy: user._id,
      addedAt: new Date(),
    }));

  const normalizedSourceCode = normalizeLanguageCode(
    (source.languageCode || "").trim() || (source.language || "").trim()
  );
  const duplicatedLanguageCode =
    normalizedSourceCode || (source.languageCode || "").trim().toLowerCase();

  const sourceDistribution =
    source.distribution?.toObject?.() || source.distribution || {};
  const duplicatedDistribution = {
    state: String(sourceDistribution.state || "").trim(),
    district: String(sourceDistribution.district || "").trim(),
    city: String(sourceDistribution.city || "").trim(),
    areaLabel: String(sourceDistribution.areaLabel || "").trim(),
  };

  const duplicated = await Edition.create({
    organization: organizationId,
    newspaper: source.newspaper._id,
    name: (overrides.name || `${source.name} (Copy)`).trim(),
    editionCode: candidateCode,
    publicationDate: overrides.publicationDate
      ? new Date(overrides.publicationDate)
      : source.publicationDate,
    language: source.language,
    languageCode: duplicatedLanguageCode,
    region: source.region,
    distribution: duplicatedDistribution,
    timezone: source.timezone,
    categories: (source.categories || []).map((c) => c._id || c),
    status: EDITION_STATUSES.DRAFT,
    selectedArticles: eligibleCopiedArticles,
    pageCount: source.pageCount,
    createdBy: user._id,
  });

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "edition_duplicated",
    summary: `Duplicated edition "${source.name}" into "${duplicated.name}" (${duplicated.editionCode})`,
    metadata: {
      editionId: duplicated._id.toString(),
      sourceEditionId: source._id.toString(),
    },
  });

  const hydrated = await ensureEditionInOrganization(
    duplicated._id,
    organizationId
  );
  return formatEditionDetails(hydrated);
};

export const archiveOrDeleteEdition = async ({
  organizationId,
  editionId,
  membershipRole,
  user,
  permanent = false,
}) => {
  const edition = await ensureEditionInOrganization(editionId, organizationId);

  if (permanent) {
    if (!roleHasPermission(membershipRole, PERMISSIONS.EDITIONS_APPROVE)) {
      throw new ApiError(
        403,
        "Only organization Admins can permanently delete editions."
      );
    }
    if (edition.status === EDITION_STATUSES.PUBLISHED) {
      throw new ApiError(
        409,
        "Published editions cannot be permanently deleted. Archive the edition instead."
      );
    }

    await Edition.deleteOne({ _id: edition._id });
    await EditorialActivity.create({
      organization: organizationId,
      actor: user._id,
      action: "edition_deleted",
      summary: `Deleted draft edition "${edition.name}" (${edition.editionCode})`,
    });

    return { archived: false, deleted: true, id: edition._id.toString() };
  }

  if (
    [EDITION_STATUSES.APPROVED, EDITION_STATUSES.PUBLISHED].includes(
      edition.status
    ) &&
    !roleHasPermission(membershipRole, PERMISSIONS.EDITIONS_APPROVE)
  ) {
    throw new ApiError(
      403,
      "Only organization Admins can archive Approved or Published editions."
    );
  }

  assertValidEditionStatusTransition(edition.status, EDITION_STATUSES.ARCHIVED);

  edition.status = EDITION_STATUSES.ARCHIVED;
  await edition.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "edition_archived",
    summary: `Archived edition "${edition.name}" (${edition.editionCode})`,
    metadata: { editionId: edition._id.toString() },
  });

  return {
    archived: true,
    deleted: false,
    edition: formatEditionSummary(edition),
  };
};

export const getEditionArticlesWorkspace = async ({
  organizationId,
  editionId,
  search = "",
  categoryId = "",
  language = "",
  dateFrom = "",
  dateTo = "",
}) => {
  const edition = await ensureEditionInOrganization(editionId, organizationId);
  const newspaperId = edition.newspaper._id;

  const newspaperCategories = await NewspaperCategory.find({
    newspaper: newspaperId,
    organization: organizationId,
  }).sort({ displayOrder: 1, name: 1 });

  const selectedIds = new Set(
    (edition.selectedArticles || [])
      .filter((e) => e.article)
      .map((e) => e.article._id.toString())
  );

  const query = {
    organization: organizationId,
    status: ARTICLE_STATUSES.APPROVED,
    $or: [{ newspaper: newspaperId }, { newspaper: null }],
  };

  if (categoryId && categoryId.trim()) {
    const matchedCat = newspaperCategories.find(
      (c) => c._id.toString() === categoryId.trim()
    );
    if (matchedCat) {
      query.$and = [
        {
          $or: [
            { category: matchedCat._id },
            {
              category: null,
              section: new RegExp(`^${escapeRegex(matchedCat.name)}$`, "i"),
            },
          ],
        },
      ];
    } else {
      query.category = categoryId.trim();
    }
  }
  // When no explicit category filter is selected, include all approved same-org
  // articles scoped to this newspaper (or unassigned newspaper). Do not exclude
  // articles solely because section text doesn't match a configured newspaper category.

  if (language && language.trim()) {
    query.language = new RegExp(`^${escapeRegex(language.trim())}$`, "i");
  }

  if (dateFrom || dateTo) {
    query.updatedAt = {};
    if (dateFrom) query.updatedAt.$gte = new Date(dateFrom);
    if (dateTo) query.updatedAt.$lte = new Date(dateTo);
  }

  if (search && search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    query.$and = [
      ...(query.$and || []),
      { $or: [{ title: pattern }, { section: pattern }, { summary: pattern }] },
    ];
  }

  const eligibleArticles = await Article.find(query)
    .populate("author", "fullName email")
    .populate("category", "name slug")
    .sort({ updatedAt: -1 })
    .limit(100);

  const formattedDetails = formatEditionDetails(edition);

  return {
    edition: formattedDetails,
    selectedArticles: formattedDetails.selectedArticles,
    selectedCount: formattedDetails.selectedArticles.length,
    availableCategories: newspaperCategories.map((c) => c.toSafeObject()),
    eligibleArticles: eligibleArticles.map((art) => ({
      id: art._id.toString(),
      title: art.title,
      section: art.section,
      language: art.language || "English",
      summary: art.summary || "",
      status: art.status,
      isSelected: selectedIds.has(art._id.toString()),
      category: art.category
        ? { id: art.category._id.toString(), name: art.category.name, slug: art.category.slug }
        : null,
      author: art.author
        ? { id: art.author._id.toString(), fullName: art.author.fullName }
        : null,
      updatedAt: art.updatedAt,
      createdAt: art.createdAt,
    })),
  };
};

export const addArticleToEdition = async ({
  organizationId,
  editionId,
  articleId,
  user,
}) => {
  const edition = await ensureEditionInOrganization(editionId, organizationId);

  if (edition.status === EDITION_STATUSES.ARCHIVED) {
    throw new ApiError(400, "Cannot modify articles in an archived edition.");
  }

  const existingIndex = (edition.selectedArticles || []).findIndex(
    (entry) =>
      entry.article && entry.article._id.toString() === String(articleId)
  );

  if (existingIndex !== -1) {
    throw new ApiError(
      409,
      "This article is already selected in the edition."
    );
  }

  const newspaperCategories = await NewspaperCategory.find({
    newspaper: edition.newspaper._id,
    organization: organizationId,
  });

  const article = await validateArticleEligibilityForEdition({
    articleId,
    organizationId,
    newspaperId: edition.newspaper._id,
    newspaperCategories,
  });

  const nextOrder = edition.selectedArticles.length;
  edition.selectedArticles.push({
    article: article._id,
    order: nextOrder,
    addedBy: user._id,
    addedAt: new Date(),
  });

  await edition.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    article: article._id,
    action: "edition_article_added",
    summary: `Added article "${article.title}" to edition "${edition.name}"`,
    metadata: { editionId: edition._id.toString() },
  });

  const hydrated = await ensureEditionInOrganization(edition._id, organizationId);
  return formatEditionDetails(hydrated);
};

export const reorderEditionArticles = async ({
  organizationId,
  editionId,
  orderedArticleIds,
  user,
}) => {
  const edition = await ensureEditionInOrganization(editionId, organizationId);

  if (edition.status === EDITION_STATUSES.ARCHIVED) {
    throw new ApiError(400, "Cannot reorder articles in an archived edition.");
  }

  const currentMap = new Map(
    (edition.selectedArticles || [])
      .filter((entry) => entry.article)
      .map((entry) => [entry.article._id.toString(), entry])
  );

  if (
    orderedArticleIds.length !== currentMap.size ||
    new Set(orderedArticleIds).size !== currentMap.size ||
    orderedArticleIds.some((id) => !currentMap.has(String(id)))
  ) {
    throw new ApiError(
      400,
      "orderedArticleIds must contain the exact set of articles currently assigned to this edition."
    );
  }

  await runWithOptionalTransaction(async (session) => {
    const reordered = orderedArticleIds.map((artId, idx) => {
      const existing = currentMap.get(String(artId));
      return {
        article: existing.article._id,
        order: idx,
        addedBy: existing.addedBy,
        addedAt: existing.addedAt,
      };
    });

    await Edition.updateOne(
      { _id: edition._id, organization: organizationId },
      { $set: { selectedArticles: reordered } },
      session ? { session } : {}
    );

    await EditorialActivity.create(
      [
        {
          organization: organizationId,
          actor: user._id,
          action: "edition_articles_reordered",
          summary: `Reordered ${reordered.length} article(s) in edition "${edition.name}"`,
          metadata: { editionId: edition._id.toString() },
        },
      ],
      session ? { session } : {}
    );
  });

  const hydrated = await ensureEditionInOrganization(edition._id, organizationId);
  return formatEditionDetails(hydrated);
};

export const removeArticleFromEdition = async ({
  organizationId,
  editionId,
  articleId,
  user,
}) => {
  const edition = await ensureEditionInOrganization(editionId, organizationId);

  if (edition.status === EDITION_STATUSES.ARCHIVED) {
    throw new ApiError(
      400,
      "Cannot remove articles from an archived edition."
    );
  }

  const remaining = (edition.selectedArticles || [])
    .filter(
      (entry) =>
        entry.article && entry.article._id.toString() !== String(articleId)
    )
    .sort((a, b) => a.order - b.order);

  if (remaining.length === (edition.selectedArticles || []).length) {
    throw new ApiError(404, "Article is not part of this edition.");
  }

  edition.selectedArticles = remaining.map((entry, idx) => ({
    article: entry.article._id,
    order: idx,
    addedBy: entry.addedBy,
    addedAt: entry.addedAt,
  }));

  await edition.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "edition_article_removed",
    summary: `Removed an article from edition "${edition.name}"`,
    metadata: {
      editionId: edition._id.toString(),
      articleId: String(articleId),
    },
  });

  const hydrated = await ensureEditionInOrganization(edition._id, organizationId);
  return formatEditionDetails(hydrated);
};
