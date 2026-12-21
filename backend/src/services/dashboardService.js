import mongoose from "mongoose";
import Article, { ARTICLE_STATUSES } from "../models/Article.js";
import EditorialActivity from "../models/EditorialActivity.js";
import Newspaper, { NEWSPAPER_STATUSES } from "../models/Newspaper.js";
import Edition, { EDITION_STATUSES } from "../models/Edition.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import { USER_ROLES } from "../models/User.js";
import { ORG_ROLE_KEYS } from "../config/roles.js";
import {
  createWorkflowArticle,
  dispatchCanonicalStatusTransition,
} from "./articleWorkflowService.js";

const WORKFLOW_ORDER = [
  ARTICLE_STATUSES.DRAFT,
  ARTICLE_STATUSES.SUBMITTED,
  ARTICLE_STATUSES.UNDER_REVIEW,
  ARTICLE_STATUSES.CHANGES_REQUESTED,
  ARTICLE_STATUSES.APPROVED,
  ARTICLE_STATUSES.REJECTED,
  ARTICLE_STATUSES.PUBLISHED,
];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const hasScopedDashboardFilter = (scopeFilter) =>
  Boolean(scopeFilter && !scopeFilter.bypass);

const objectIdStrings = (values) =>
  Array.isArray(values)
    ? values.map((value) => String(value)).filter(Boolean)
    : [];

// Mongoose aggregate pipelines do not cast string IDs the way find() does.
const objectIds = (values) =>
  objectIdStrings(values).map((value) => new mongoose.Types.ObjectId(value));

/**
 * Resolves the article IDs a scoped dashboard role is allowed to see.
 * StateManager articles come from assigned publications/states; EditionManager
 * articles come from selectedArticles on assigned editions. Empty assignments
 * resolve to an empty list so every downstream query fails closed.
 */
const resolveScopedDashboardArticleIds = async ({ organization, scopeFilter }) => {
  if (!hasScopedDashboardFilter(scopeFilter) || !organization?._id) return null;

  const articleIds = new Set();
  const newspaperIds = objectIdStrings(scopeFilter.newspaperIds);
  const editionIds = objectIdStrings(scopeFilter.editionIds);

  if (newspaperIds.length > 0) {
    const newspaperArticles = await Article.find({
      organization: organization._id,
      newspaper: { $in: newspaperIds },
    })
      .select("_id")
      .lean();
    newspaperArticles.forEach((article) => articleIds.add(String(article._id)));
  }

  if (editionIds.length > 0) {
    const editions = await Edition.find({
      organization: organization._id,
      _id: { $in: editionIds },
    })
      .select("selectedArticles.article")
      .lean();
    editions.forEach((edition) => {
      (edition.selectedArticles || []).forEach((entry) => {
        if (entry?.article) articleIds.add(String(entry.article));
      });
    });
  }

  return [...articleIds];
};

const scopedNewspaperMatch = (scopeFilter) =>
  hasScopedDashboardFilter(scopeFilter)
    ? { _id: { $in: objectIds(scopeFilter.newspaperIds) } }
    : {};

const scopedEditionMatch = ({ membershipRole, scopeFilter }) => {
  if (!hasScopedDashboardFilter(scopeFilter)) return {};

  if (membershipRole === ORG_ROLE_KEYS.EDITION_MANAGER) {
    return { _id: { $in: objectIds(scopeFilter.editionIds) } };
  }
  if (membershipRole === ORG_ROLE_KEYS.STATE_MANAGER) {
    return { newspaper: { $in: objectIds(scopeFilter.newspaperIds) } };
  }

  // Unknown scoped roles fail closed.
  return { _id: { $in: [] } };
};

const buildEmptyOverview = (user) => ({
  hasOrganization: false,
  organization: null,
  role: user.role,
  stats: {
    totalArticles: 0,
    draftArticles: 0,
    pendingReview: 0,
    approvedArticles: 0,
    rejectedArticles: 0,
    publishedArticles: 0,
  },
  personalStats: {
    myArticles: 0,
    myDrafts: 0,
    mySubmitted: 0,
    myPublished: 0,
  },
  newspaperStats: {
    totalNewspapers: 0,
    activeNewspapers: 0,
    inactiveNewspapers: 0,
    archivedNewspapers: 0,
  },
  editionStats: {
    totalEditions: 0,
    draftEditions: 0,
    readyForReviewEditions: 0,
    scheduledEditions: 0,
    publishedEditions: 0,
  },
  recentEditions: [],
  memberCount: 0,
});

export const fetchDashboardOverview = async ({
  organization,
  membership,
  user,
  scopeFilter = null,
}) => {
  if (!organization) {
    return buildEmptyOverview(user);
  }

  const orgMatch = { organization: organization._id };
  const personalMatch = { organization: organization._id, author: user._id };

  const isScoped = hasScopedDashboardFilter(scopeFilter);
  const scopedArticleIds = isScoped
    ? await resolveScopedDashboardArticleIds({ organization, scopeFilter })
    : null;
  const scopedArticleMatch = isScoped
    ? { _id: { $in: objectIds(scopedArticleIds || []) } }
    : {};
  const articleOrgMatch = { ...orgMatch, ...scopedArticleMatch };
  const articlePersonalMatch = { ...personalMatch, ...scopedArticleMatch };
  const newspaperMatch = { ...orgMatch, ...scopedNewspaperMatch(scopeFilter) };
  const editionMatch = {
    ...orgMatch,
    ...scopedEditionMatch({ membershipRole: membership.role, scopeFilter }),
  };

  const toMap = (rows) =>
    rows.reduce((acc, row) => {
      acc[row._id] = row.count;
      return acc;
    }, {});

  if (membership.role === USER_ROLES.JOURNALIST || membership.role === ORG_ROLE_KEYS.REPORTER) {
    const personalCounts = await Article.aggregate([
      { $match: personalMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);
    const myMap = toMap(personalCounts);
    const myDrafts = myMap[ARTICLE_STATUSES.DRAFT] || 0;
    const mySubmitted =
      (myMap[ARTICLE_STATUSES.SUBMITTED] || 0) +
      (myMap[ARTICLE_STATUSES.UNDER_REVIEW] || 0);
    const myChangesRequested = myMap[ARTICLE_STATUSES.CHANGES_REQUESTED] || 0;
    const myPublished = myMap[ARTICLE_STATUSES.PUBLISHED] || 0;
    const myArticles = Object.values(myMap).reduce((sum, n) => sum + n, 0);

    return {
      hasOrganization: true,
      organization: organization.toSafeObject(),
      role: membership.role,
      personalStats: {
        myArticles,
        myDrafts,
        mySubmitted,
        myChangesRequested,
        myPublished,
      },
    };
  }

  const [
    orgCounts,
    personalCounts,
    memberCount,
    newspaperCounts,
    editionCounts,
    recentEditions,
  ] = await Promise.all([
    Article.aggregate([
      { $match: articleOrgMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Article.aggregate([
      { $match: articlePersonalMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    isScoped
      ? Promise.resolve(0)
      : OrganizationMembership.countDocuments({
          organization: organization._id,
          status: MEMBERSHIP_STATUSES.ACTIVE,
        }),
    Newspaper.aggregate([
      { $match: newspaperMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Edition.aggregate([
      { $match: editionMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Edition.find(editionMatch)
      .populate("newspaper", "name slug primaryColor")
      .sort({ publicationDate: -1, updatedAt: -1 })
      .limit(5),
  ]);

  const orgMap = toMap(orgCounts);
  const myMap = toMap(personalCounts);
  const newsMap = toMap(newspaperCounts);
  const edMap = toMap(editionCounts);

  const draftArticles = orgMap[ARTICLE_STATUSES.DRAFT] || 0;
  const submitted = orgMap[ARTICLE_STATUSES.SUBMITTED] || 0;
  const underReview = orgMap[ARTICLE_STATUSES.UNDER_REVIEW] || 0;
  const changesRequestedArticles =
    orgMap[ARTICLE_STATUSES.CHANGES_REQUESTED] || 0;
  const approvedArticles = orgMap[ARTICLE_STATUSES.APPROVED] || 0;
  const rejectedArticles = orgMap[ARTICLE_STATUSES.REJECTED] || 0;
  const publishedArticles = orgMap[ARTICLE_STATUSES.PUBLISHED] || 0;

  const totalArticles =
    draftArticles +
    submitted +
    underReview +
    changesRequestedArticles +
    approvedArticles +
    rejectedArticles +
    publishedArticles;

  const myDrafts = myMap[ARTICLE_STATUSES.DRAFT] || 0;
  const mySubmitted =
    (myMap[ARTICLE_STATUSES.SUBMITTED] || 0) +
    (myMap[ARTICLE_STATUSES.UNDER_REVIEW] || 0);
  const myChangesRequested = myMap[ARTICLE_STATUSES.CHANGES_REQUESTED] || 0;
  const myPublished = myMap[ARTICLE_STATUSES.PUBLISHED] || 0;
  const myArticles = Object.values(myMap).reduce((sum, n) => sum + n, 0);

  const totalNewspapers = Object.values(newsMap).reduce((sum, n) => sum + n, 0);
  const totalEditions = Object.values(edMap).reduce((sum, n) => sum + n, 0);

  return {
    hasOrganization: true,
    organization: organization.toSafeObject(),
    role: membership.role,
    stats: {
      totalArticles,
      draftArticles,
      pendingReview: submitted + underReview,
      changesRequestedArticles,
      approvedArticles,
      rejectedArticles,
      publishedArticles,
    },
    personalStats: {
      myArticles,
      myDrafts,
      mySubmitted,
      myChangesRequested,
      myPublished,
    },
    newspaperStats: {
      totalNewspapers,
      activeNewspapers: newsMap[NEWSPAPER_STATUSES.ACTIVE] || 0,
      inactiveNewspapers: newsMap[NEWSPAPER_STATUSES.INACTIVE] || 0,
      archivedNewspapers: newsMap[NEWSPAPER_STATUSES.ARCHIVED] || 0,
    },
    editionStats: {
      totalEditions,
      draftEditions: edMap[EDITION_STATUSES.DRAFT] || 0,
      readyForReviewEditions: edMap[EDITION_STATUSES.READY_FOR_REVIEW] || 0,
      scheduledEditions: edMap[EDITION_STATUSES.SCHEDULED] || 0,
      publishedEditions: edMap[EDITION_STATUSES.PUBLISHED] || 0,
    },
    recentEditions: recentEditions.map((ed) => ({
      id: ed._id.toString(),
      name: ed.name,
      editionCode: ed.editionCode,
      publicationDate: ed.publicationDate,
      language: ed.language,
      status: ed.status,
      articleCount: Array.isArray(ed.selectedArticles)
        ? ed.selectedArticles.length
        : 0,
      newspaper: ed.newspaper
        ? {
            id: ed.newspaper._id.toString(),
            name: ed.newspaper.name,
            primaryColor: ed.newspaper.primaryColor,
          }
        : null,
    })),
    memberCount,
  };
};

export const fetchRecentArticles = async ({
  organization,
  membership,
  user,
  search = "",
  status = "",
  limit = 10,
  scopeFilter = null,
}) => {
  if (!organization) {
    return { hasOrganization: false, articles: [] };
  }

  const query = { organization: organization._id };

  if (membership.role === USER_ROLES.JOURNALIST || membership.role === ORG_ROLE_KEYS.REPORTER) {
    query.author = user._id;
  }

  if (hasScopedDashboardFilter(scopeFilter)) {
    const articleIds = await resolveScopedDashboardArticleIds({
      organization,
      scopeFilter,
    });
    query._id = { $in: articleIds || [] };
  }

  if (status && Object.values(ARTICLE_STATUSES).includes(status)) {
    query.status = status;
  }

  if (search && search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    query.$or = [{ title: pattern }, { section: pattern }];
  }

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 10, 1), 50);

  const articles = await Article.find(query)
    .populate("author", "fullName email")
    .populate("reviewedBy", "fullName")
    .populate("assignedReviewer", "fullName email")
    .populate("newspaper", "name slug region distribution")
    .populate("category", "name slug")
    .sort({ updatedAt: -1 })
    .limit(safeLimit);

  return {
    hasOrganization: true,
    articles: articles.map((doc) => ({
      id: doc._id.toString(),
      title: doc.title,
      section: doc.section,
      language: doc.language || "English",
      summary: doc.summary,
      status: doc.status,
      workflowVersion: doc.workflowVersion ?? 0,
      revisionNumber: doc.revisionNumber ?? 1,
      newspaper: doc.newspaper
        ? {
            id: doc.newspaper._id.toString(),
            name: doc.newspaper.name,
            slug: doc.newspaper.slug,
            ...(doc.newspaper.region !== undefined ? { region: doc.newspaper.region || "" } : {}),
            ...(doc.newspaper.distribution
              ? {
                  distribution: {
                    country: doc.newspaper.distribution.country || "",
                    state: doc.newspaper.distribution.state || "",
                    stateCode: doc.newspaper.distribution.stateCode || "",
                    district: doc.newspaper.distribution.district || "",
                    districtCode: doc.newspaper.distribution.districtCode || "",
                    city: doc.newspaper.distribution.city || "",
                    coverageType: doc.newspaper.distribution.coverageType || "",
                    areaLabel: doc.newspaper.distribution.areaLabel || "",
                  },
                }
              : {}),
          }
        : null,
      category: doc.category
        ? { id: doc.category._id.toString(), name: doc.category.name, slug: doc.category.slug }
        : null,
      author: doc.author
        ? {
            id: doc.author._id.toString(),
            fullName: doc.author.fullName,
            email: doc.author.email,
          }
        : null,
      assignedReviewer: doc.assignedReviewer
        ? {
            id: doc.assignedReviewer._id.toString(),
            fullName: doc.assignedReviewer.fullName,
            email: doc.assignedReviewer.email,
          }
        : null,
      reviewedBy: doc.reviewedBy
        ? {
            id: doc.reviewedBy._id.toString(),
            fullName: doc.reviewedBy.fullName,
          }
        : null,
      latestEditorialFeedback: doc.latestEditorialFeedback?.decision
        ? {
            decision: doc.latestEditorialFeedback.decision,
            comment: doc.latestEditorialFeedback.comment || "",
            createdAt: doc.latestEditorialFeedback.createdAt || null,
          }
        : null,
      verificationSummary: doc.verificationSummary || null,
      aiMetadata: doc.aiMetadata || null,
      seoMetadata: doc.seoMetadata || null,
      translationsCount: Array.isArray(doc.translations)
        ? doc.translations.length
        : 0,
      publishedAt: doc.publishedAt,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    })),
  };
};

export const fetchDashboardActivity = async ({
  organization,
  membership,
  user,
  limit = 12,
  scopeFilter = null,
}) => {
  if (!organization) {
    return { hasOrganization: false, activities: [] };
  }

  const query = { organization: organization._id };
  if (hasScopedDashboardFilter(scopeFilter)) {
    const articleIds = await resolveScopedDashboardArticleIds({
      organization,
      scopeFilter,
    });
    query.article = { $in: articleIds || [] };
  }
  if (membership.role === USER_ROLES.JOURNALIST || membership.role === ORG_ROLE_KEYS.REPORTER) {
    const myArticleIds = await Article.find({
      organization: organization._id,
      author: user._id,
    }).distinct("_id");
    query.$or = [
      { actor: user._id },
      { targetUser: user._id },
      ...(myArticleIds.length > 0 ? [{ article: { $in: myArticleIds } }] : []),
    ];
  }

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 12, 1), 40);

  const activities = await EditorialActivity.find(query)
    .populate("actor", "fullName email")
    .populate("article", "title status")
    .sort({ createdAt: -1 })
    .limit(safeLimit);

  return {
    hasOrganization: true,
    activities: activities.map((act) => ({
      id: act._id.toString(),
      action: act.action,
      summary: act.summary,
      actor: act.actor
        ? {
            id: act.actor._id.toString(),
            fullName: act.actor.fullName,
          }
        : null,
      article: act.article
        ? {
            id: act.article._id.toString(),
            title: act.article.title,
            status: act.article.status,
          }
        : null,
      createdAt: act.createdAt,
    })),
  };
};

export const fetchDashboardWorkflow = async ({
  organization,
  membership,
  user,
  scopeFilter = null,
}) => {
  const emptyStages = WORKFLOW_ORDER.map((stage) => ({ stage, count: 0 }));

  const today = new Date();
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i)
    );
    days.push(d.toISOString().slice(0, 10));
  }

  if (!organization) {
    return {
      hasOrganization: false,
      stages: emptyStages,
      chartSeries: days.map((date) => ({
        date,
        label: date.slice(5),
        created: 0,
        published: 0,
      })),
    };
  }

  const matchScope = { organization: organization._id };
  if (membership.role === USER_ROLES.JOURNALIST || membership.role === ORG_ROLE_KEYS.REPORTER) {
    matchScope.author = user._id;
  }
  if (hasScopedDashboardFilter(scopeFilter)) {
    const articleIds = await resolveScopedDashboardArticleIds({
      organization,
      scopeFilter,
    });
    matchScope._id = { $in: objectIds(articleIds || []) };
  }

  const startDate = new Date(`${days[0]}T00:00:00.000Z`);

  const [stageRows, createdSeries, publishedSeries] = await Promise.all([
    Article.aggregate([
      { $match: matchScope },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Article.aggregate([
      { $match: { ...matchScope, createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
    ]),
    Article.aggregate([
      {
        $match: {
          ...matchScope,
          status: ARTICLE_STATUSES.PUBLISHED,
          publishedAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$publishedAt" } },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const stageMap = stageRows.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const createdMap = createdSeries.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const publishedMap = publishedSeries.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  return {
    hasOrganization: true,
    stages: WORKFLOW_ORDER.map((stage) => ({
      stage,
      count: stageMap[stage] || 0,
    })),
    chartSeries: days.map((date) => ({
      date,
      label: date.slice(5),
      created: createdMap[date] || 0,
      published: publishedMap[date] || 0,
    })),
  };
};

export const createArticleInOrganization = async (params) =>
  createWorkflowArticle(params);

export const transitionArticleStatus = async ({
  organization,
  membership,
  user,
  articleId,
  nextStatus,
  comment = "",
  reason = "",
  expectedVersion,
}) =>
  dispatchCanonicalStatusTransition({
    organization,
    membership,
    user,
    articleId,
    nextStatus,
    comment,
    reason,
    expectedVersion,
  });
