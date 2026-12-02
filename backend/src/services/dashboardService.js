import ApiError from "../utils/ApiError.js";
import Article, { ARTICLE_STATUSES } from "../models/Article.js";
import EditorialActivity from "../models/EditorialActivity.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import { USER_ROLES } from "../models/User.js";
import { PERMISSIONS, roleHasPermission } from "../config/permissions.js";

const WORKFLOW_ORDER = [
  ARTICLE_STATUSES.DRAFT,
  ARTICLE_STATUSES.SUBMITTED,
  ARTICLE_STATUSES.UNDER_REVIEW,
  ARTICLE_STATUSES.APPROVED,
  ARTICLE_STATUSES.REJECTED,
  ARTICLE_STATUSES.PUBLISHED,
];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
  memberCount: 0,
});

export const fetchDashboardOverview = async ({
  organization,
  membership,
  user,
}) => {
  if (!organization) {
    return buildEmptyOverview(user);
  }

  const orgMatch = { organization: organization._id };
  const personalMatch = { organization: organization._id, author: user._id };

  const [orgCounts, personalCounts, memberCount] = await Promise.all([
    Article.aggregate([
      { $match: orgMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Article.aggregate([
      { $match: personalMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    OrganizationMembership.countDocuments({
      organization: organization._id,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }),
  ]);

  const toMap = (rows) =>
    rows.reduce((acc, row) => {
      acc[row._id] = row.count;
      return acc;
    }, {});

  const orgMap = toMap(orgCounts);
  const myMap = toMap(personalCounts);

  const draftArticles = orgMap[ARTICLE_STATUSES.DRAFT] || 0;
  const submitted = orgMap[ARTICLE_STATUSES.SUBMITTED] || 0;
  const underReview = orgMap[ARTICLE_STATUSES.UNDER_REVIEW] || 0;
  const approvedArticles = orgMap[ARTICLE_STATUSES.APPROVED] || 0;
  const rejectedArticles = orgMap[ARTICLE_STATUSES.REJECTED] || 0;
  const publishedArticles = orgMap[ARTICLE_STATUSES.PUBLISHED] || 0;

  const totalArticles =
    draftArticles +
    submitted +
    underReview +
    approvedArticles +
    rejectedArticles +
    publishedArticles;

  const myDrafts = myMap[ARTICLE_STATUSES.DRAFT] || 0;
  const mySubmitted =
    (myMap[ARTICLE_STATUSES.SUBMITTED] || 0) +
    (myMap[ARTICLE_STATUSES.UNDER_REVIEW] || 0);
  const myPublished = myMap[ARTICLE_STATUSES.PUBLISHED] || 0;
  const myArticles = Object.values(myMap).reduce((sum, n) => sum + n, 0);

  return {
    hasOrganization: true,
    organization: organization.toSafeObject(),
    role: membership.role,
    stats: {
      totalArticles,
      draftArticles,
      pendingReview: submitted + underReview,
      approvedArticles,
      rejectedArticles,
      publishedArticles,
    },
    personalStats: {
      myArticles,
      myDrafts,
      mySubmitted,
      myPublished,
    },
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
}) => {
  if (!organization) {
    return { hasOrganization: false, articles: [] };
  }

  const query = { organization: organization._id };

  if (membership.role === USER_ROLES.JOURNALIST) {
    query.author = user._id;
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
    .sort({ updatedAt: -1 })
    .limit(safeLimit);

  return {
    hasOrganization: true,
    articles: articles.map((doc) => ({
      id: doc._id.toString(),
      title: doc.title,
      section: doc.section,
      summary: doc.summary,
      status: doc.status,
      author: doc.author
        ? {
            id: doc.author._id.toString(),
            fullName: doc.author.fullName,
            email: doc.author.email,
          }
        : null,
      reviewedBy: doc.reviewedBy
        ? {
            id: doc.reviewedBy._id.toString(),
            fullName: doc.reviewedBy.fullName,
          }
        : null,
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
}) => {
  if (!organization) {
    return { hasOrganization: false, activities: [] };
  }

  const query = { organization: organization._id };
  if (membership.role === USER_ROLES.JOURNALIST) {
    query.actor = user._id;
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
  if (membership.role === USER_ROLES.JOURNALIST) {
    matchScope.author = user._id;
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

export const createArticleInOrganization = async ({
  organization,
  user,
  title,
  section = "General",
  summary = "",
  content = "",
  status = ARTICLE_STATUSES.DRAFT,
}) => {
  const article = await Article.create({
    organization: organization._id,
    author: user._id,
    title: title.trim(),
    section: section.trim() || "General",
    summary: summary.trim(),
    content,
    status,
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: user._id,
    article: article._id,
    action:
      status === ARTICLE_STATUSES.SUBMITTED
        ? "article_submitted"
        : "article_created",
    summary:
      status === ARTICLE_STATUSES.SUBMITTED
        ? `Submitted "${article.title}" for editorial review`
        : `Created draft "${article.title}"`,
  });

  return {
    id: article._id.toString(),
    title: article.title,
    section: article.section,
    summary: article.summary,
    status: article.status,
    createdAt: article.createdAt,
    updatedAt: article.updatedAt,
  };
};

export const transitionArticleStatus = async ({
  organization,
  membership,
  user,
  articleId,
  nextStatus,
}) => {
  const article = await Article.findOne({
    _id: articleId,
    organization: organization._id,
  });

  if (!article) {
    throw new ApiError(404, "Article not found in this organization.");
  }

  const canReview = roleHasPermission(membership.role, PERMISSIONS.ARTICLES_APPROVE);

  if (!canReview) {
    if (!article.author.equals(user._id)) {
      throw new ApiError(
        403,
        "You can only submit your own articles for editorial review."
      );
    }

    if (
      ![ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.SUBMITTED].includes(nextStatus)
    ) {
      throw new ApiError(
        403,
        "Only Editors or Admins can review, approve, reject, or publish articles."
      );
    }
  }

  article.status = nextStatus;

  if (
    [
      ARTICLE_STATUSES.UNDER_REVIEW,
      ARTICLE_STATUSES.APPROVED,
      ARTICLE_STATUSES.REJECTED,
      ARTICLE_STATUSES.PUBLISHED,
    ].includes(nextStatus)
  ) {
    article.reviewedBy = user._id;
  }

  if (nextStatus === ARTICLE_STATUSES.PUBLISHED && !article.publishedAt) {
    article.publishedAt = new Date();
  }

  await article.save();

  await EditorialActivity.create({
    organization: organization._id,
    actor: user._id,
    article: article._id,
    action: `article_${nextStatus.toLowerCase().replace(/\s+/g, "_")}`,
    summary: `Moved "${article.title}" to ${nextStatus}`,
  });

  return {
    id: article._id.toString(),
    title: article.title,
    section: article.section,
    status: article.status,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
  };
};
