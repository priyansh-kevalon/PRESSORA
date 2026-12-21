import env from "../../config/env.js";
import Article, { ARTICLE_STATUSES } from "../../models/Article.js";
import CollectedNews, {
  COLLECTED_DUPLICATE_STATUSES,
  COLLECTED_VERIFICATION_STATUSES,
} from "../../models/CollectedNews.js";
import VerificationActivity from "../../models/VerificationActivity.js";
import VerificationEvidence, {
  EVIDENCE_STANCES,
  EVIDENCE_TYPES,
} from "../../models/VerificationEvidence.js";
import ApiError from "../../utils/ApiError.js";
import { computeTextSimilarity } from "../ai/aiDuplicateService.js";
import {
  assertSafeExternalUrl,
  extractHtmlMetadataAndExcerpt,
  fetchSafeExternalText,
  SSRF_SECURITY_ERROR_CODES,
} from "../ai/urlFetcher.js";
import {
  assessDomainCredibility,
  syncDomainCredibilityFromEvidence,
} from "./sourceCredibilityService.js";
import {
  assertValidObjectId,
  assertVerificationArticleAccess,
  assertVerificationReportAccess,
  extractNormalizedDomain,
} from "./verificationAccessHelper.js";

const INTERNAL_SIMILARITY_THRESHOLD = 18;
const MAX_STORED_EXCERPT = 900;

// Serializes concurrent duplicate URL attachments for the same report & canonical URL.
const pendingUrlAttachments = new Map();

const withAttachmentLock = async (lockKey, fn) => {
  const prev = pendingUrlAttachments.get(lockKey) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  pendingUrlAttachments.set(lockKey, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (pendingUrlAttachments.get(lockKey) === chained) {
      pendingUrlAttachments.delete(lockKey);
    }
  }
};

const isPaywalledOrAccessRestricted = (status, rawText = "") => {
  if ([401, 402, 403, 451].includes(status)) return true;
  const lower = String(rawText || "").toLowerCase();
  return (
    lower.includes("subscribe to continue reading") ||
    lower.includes("subscribers only") ||
    lower.includes("enable javascript and cookies to continue")
  );
};

const validateStance = (stance) =>
  Object.values(EVIDENCE_STANCES).includes(stance)
    ? stance
    : EVIDENCE_STANCES.NEUTRAL_CONTEXT;

/**
 * Collects grounded internal matches from the organization's CollectedNews
 * and approved/published Article corpus (restricting unpublished Draft context
 * strictly to the same author and never including Rejected articles).
 */
export const collectInternalCorpusEvidence = async ({
  organizationId,
  reportId,
  article,
  actorId,
  limit = 5,
}) => {
  assertValidObjectId(organizationId, "Organization");
  await assertVerificationReportAccess({
    organizationId,
    reportId,
    articleId: article._id,
  });

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 5, 1), 15);
  const queryTitle = article.title || "";
  const queryBody = `${article.summary || ""} ${article.content || ""}`.slice(
    0,
    4000
  );

  const [collectedCandidates, articleCandidates] = await Promise.all([
    CollectedNews.find({
      organization: organizationId,
      verificationStatus: { $ne: COLLECTED_VERIFICATION_STATUSES.REJECTED },
      duplicateStatus: { $ne: COLLECTED_DUPLICATE_STATUSES.CONFIRMED_DUPLICATE },
    })
      .select(
        "headline excerpt shortSummary originalUrl source sourceNameSnapshot sourceReliabilitySnapshot publishedAt verificationStatus"
      )
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(80),
    Article.find({
      organization: organizationId,
      _id: { $ne: article._id },
      $or: [
        {
          status: {
            $in: [ARTICLE_STATUSES.APPROVED, ARTICLE_STATUSES.PUBLISHED],
          },
        },
        {
          author: article.author,
          status: {
            $in: [ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.SUBMITTED],
          },
        },
      ],
    })
      .select("title summary content sourceInfo status author updatedAt")
      .sort({ updatedAt: -1 })
      .limit(60),
  ]);

  const scoredMatches = [];

  for (const item of collectedCandidates) {
    const sim = computeTextSimilarity({
      titleA: queryTitle,
      bodyA: queryBody,
      titleB: item.headline || "",
      bodyB: item.shortSummary || item.excerpt || "",
    });
    if (sim.similarityScore >= INTERNAL_SIMILARITY_THRESHOLD) {
      scoredMatches.push({
        kind: "collected",
        item,
        similarityScore: sim.similarityScore,
      });
    }
  }

  for (const otherArticle of articleCandidates) {
    const sim = computeTextSimilarity({
      titleA: queryTitle,
      bodyA: queryBody,
      titleB: otherArticle.title || "",
      bodyB: `${otherArticle.summary || ""} ${(otherArticle.content || "").slice(0, 1200)}`,
    });
    if (sim.similarityScore >= INTERNAL_SIMILARITY_THRESHOLD) {
      scoredMatches.push({
        kind: "article",
        item: otherArticle,
        similarityScore: sim.similarityScore,
      });
    }
  }

  scoredMatches.sort((a, b) => b.similarityScore - a.similarityScore);
  const topMatches = scoredMatches.slice(0, safeLimit);

  const created = [];
  for (const match of topMatches) {
    if (match.kind === "collected") {
      const { item, similarityScore } = match;
      const existing = await VerificationEvidence.findOne({
        organization: organizationId,
        report: reportId,
        collectedNews: item._id,
      });
      if (existing) continue;

      const domain = extractNormalizedDomain(item.originalUrl);
      const credibility = domain
        ? await assessDomainCredibility({
            organizationId,
            domainOrUrl: domain,
            newsSourceId: item.source,
          })
        : null;

      const doc = await VerificationEvidence.create({
        organization: organizationId,
        report: reportId,
        article: article._id,
        collectedNews: item._id,
        newsSource: item.source || null,
        evidenceType: EVIDENCE_TYPES.INTERNAL_COLLECTED_NEWS,
        stance: EVIDENCE_STANCES.NEUTRAL_CONTEXT,
        title: (item.headline || "Collected News Match").slice(0, 260),
        url: item.originalUrl || "",
        domain,
        excerpt: (item.shortSummary || item.excerpt || "").slice(
          0,
          MAX_STORED_EXCERPT
        ),
        similarityScore,
        credibilitySnapshot: credibility
          ? { tier: credibility.tier, score: credibility.credibilityScore }
          : { tier: item.sourceReliabilitySnapshot || "pending", score: null },
        addedBy: actorId || null,
      });
      created.push(doc);
    } else {
      const { item: refArticle, similarityScore } = match;
      const existing = await VerificationEvidence.findOne({
        organization: organizationId,
        report: reportId,
        referencedArticle: refArticle._id,
      });
      if (existing) continue;

      const isUnpublishedContext = ![
        ARTICLE_STATUSES.APPROVED,
        ARTICLE_STATUSES.PUBLISHED,
      ].includes(refArticle.status);
      const contextPrefix = isUnpublishedContext
        ? `[Unpublished Same-Author ${refArticle.status} Context — Unverified] `
        : `[Internal ${refArticle.status} Article] `;
      const rawBodyExcerpt = (
        refArticle.summary ||
        refArticle.content ||
        ""
      ).trim();

      const domain = extractNormalizedDomain(refArticle.sourceInfo?.url || "");
      const doc = await VerificationEvidence.create({
        organization: organizationId,
        report: reportId,
        article: article._id,
        referencedArticle: refArticle._id,
        evidenceType: EVIDENCE_TYPES.INTERNAL_ARTICLE,
        stance: EVIDENCE_STANCES.NEUTRAL_CONTEXT,
        title: (refArticle.title || "Internal Article Match").slice(0, 260),
        url: refArticle.sourceInfo?.url || "",
        domain,
        excerpt: `${contextPrefix}${rawBodyExcerpt}`.slice(0, MAX_STORED_EXCERPT),
        similarityScore,
        credibilitySnapshot: { tier: "pending", score: null },
        addedBy: actorId || null,
      });
      created.push(doc);
    }
  }

  return created;
};

/**
 * Safely fetches an external URL via urlFetcher.js (SSRF, DNS, redirect,
 * timeout and size guarded), deduplicates per report & final redirected URL,
 * and persists grounded evidence metadata/snippet without scraping paywalls.
 */
export const attachExternalEvidenceUrl = async ({
  organizationId,
  reportId,
  articleId,
  userId,
  membershipRole,
  rawUrl,
  claimId = null,
  stance = EVIDENCE_STANCES.NEUTRAL_CONTEXT,
  title = "",
  evidenceType = EVIDENCE_TYPES.EDITOR_SUPPLIED_URL,
}) => {
  await assertVerificationArticleAccess({
    organizationId,
    articleId,
    userId,
    membershipRole,
    action: "run",
  });

  await assertVerificationReportAccess({
    organizationId,
    reportId,
    articleId,
  });

  if (
    ![EVIDENCE_TYPES.SOURCE_URL, EVIDENCE_TYPES.EDITOR_SUPPLIED_URL].includes(
      evidenceType
    )
  ) {
    throw new ApiError(
      400,
      "External URL attachments must use source_url or editor_supplied_url type."
    );
  }

  const trimmedUrl = String(rawUrl || "").trim();
  if (!trimmedUrl) {
    throw new ApiError(400, "Evidence URL is required.");
  }

  const fetched = await fetchSafeExternalText(trimmedUrl, {
    timeoutMs: env.rss.fetchTimeoutMs,
  });

  if (isPaywalledOrAccessRestricted(fetched.status || 200, fetched.rawText)) {
    throw new ApiError(
      400,
      "External source appears paywalled or access-restricted; full content cannot be collected."
    );
  }

  const canonicalFinalUrl = fetched.finalUrl.slice(0, 600);
  const domain = extractNormalizedDomain(canonicalFinalUrl);
  const lockKey = `${organizationId.toString()}:${reportId.toString()}:${canonicalFinalUrl}`;

  return withAttachmentLock(lockKey, async () => {
    const existingEvidence = await VerificationEvidence.findOne({
      organization: organizationId,
      report: reportId,
      url: canonicalFinalUrl,
      evidenceType: {
        $in: [EVIDENCE_TYPES.SOURCE_URL, EVIDENCE_TYPES.EDITOR_SUPPLIED_URL],
      },
    });

    const credibility = domain
      ? await assessDomainCredibility({ organizationId, domainOrUrl: domain })
      : { tier: "pending", credibilityScore: null };

    if (existingEvidence) {
      return {
        evidence: existingEvidence,
        credibility,
        deduplicated: true,
      };
    }

    const existingUrlCount = await VerificationEvidence.countDocuments({
      organization: organizationId,
      report: reportId,
      evidenceType: {
        $in: [EVIDENCE_TYPES.SOURCE_URL, EVIDENCE_TYPES.EDITOR_SUPPLIED_URL],
      },
    });

    if (existingUrlCount >= env.verification.maxEvidenceUrls) {
      throw new ApiError(
        400,
        `Maximum of ${env.verification.maxEvidenceUrls} external evidence URLs allowed per verification report.`
      );
    }

    const extracted = extractHtmlMetadataAndExcerpt(
      fetched.rawText,
      canonicalFinalUrl
    );

    const safeTitle =
      String(title || "").trim() ||
      extracted.headline ||
      domain ||
      "External Source Reference";

    const evidence = await VerificationEvidence.create({
      organization: organizationId,
      report: reportId,
      article: articleId,
      claim: claimId || null,
      evidenceType,
      stance: validateStance(stance),
      title: safeTitle.slice(0, 260),
      url: canonicalFinalUrl,
      domain,
      excerpt: (extracted.excerpt || "").slice(0, MAX_STORED_EXCERPT),
      fetchedAt: new Date(),
      httpStatus: fetched.status || 200,
      credibilitySnapshot: {
        tier: credibility.tier,
        score: credibility.credibilityScore,
      },
      addedBy: userId,
    });

    if (domain) {
      await syncDomainCredibilityFromEvidence({
        organizationId,
        domainOrUrl: domain,
      });
    }

    await VerificationActivity.create({
      organization: organizationId,
      report: reportId,
      article: articleId,
      claim: claimId || null,
      actor: userId,
      action: "evidence.attached",
      summary: `Attached external evidence URL from ${domain || "external source"}`,
      details: {
        evidenceId: evidence._id.toString(),
        evidenceType,
        domain,
        url: canonicalFinalUrl,
      },
    });

    return { evidence, credibility, deduplicated: false };
  });
};

/**
 * Attaches an official document reference or editorial note as grounded
 * non-AI editorial provenance inside an organization verification report.
 */
export const attachOfficialDocumentNote = async ({
  organizationId,
  reportId,
  articleId,
  userId,
  membershipRole,
  title,
  excerpt = "",
  documentUrl = "",
  claimId = null,
  stance = EVIDENCE_STANCES.NEUTRAL_CONTEXT,
}) => {
  await assertVerificationArticleAccess({
    organizationId,
    articleId,
    userId,
    membershipRole,
    action: "run",
  });

  await assertVerificationReportAccess({
    organizationId,
    reportId,
    articleId,
  });

  const cleanTitle = String(title || "").trim();
  const cleanExcerpt = String(excerpt || "").trim();
  const cleanUrl = String(documentUrl || "").trim();

  if (cleanTitle.length < 2) {
    throw new ApiError(400, "Official document reference title is required.");
  }

  if (!cleanExcerpt && !cleanUrl) {
    throw new ApiError(
      400,
      "Official document note requires an editorial excerpt or valid document URL."
    );
  }

  let validatedUrl = "";
  let domain = "";
  if (cleanUrl) {
    const parsed = await assertSafeExternalUrl(cleanUrl);
    validatedUrl = parsed.toString().slice(0, 600);
    domain = extractNormalizedDomain(validatedUrl);
  }

  const evidence = await VerificationEvidence.create({
    organization: organizationId,
    report: reportId,
    article: articleId,
    claim: claimId || null,
    evidenceType: EVIDENCE_TYPES.OFFICIAL_DOCUMENT_NOTE,
    stance: validateStance(stance),
    title: cleanTitle.slice(0, 260),
    url: validatedUrl,
    domain,
    excerpt: cleanExcerpt.slice(0, MAX_STORED_EXCERPT),
    credibilitySnapshot: { tier: "pending", score: null },
    addedBy: userId,
  });

  await VerificationActivity.create({
    organization: organizationId,
    report: reportId,
    article: articleId,
    claim: claimId || null,
    actor: userId,
    action: "evidence.attached",
    summary: `Attached official document note: "${cleanTitle.slice(0, 80)}"`,
    details: {
      evidenceId: evidence._id.toString(),
      evidenceType: EVIDENCE_TYPES.OFFICIAL_DOCUMENT_NOTE,
      url: validatedUrl || null,
    },
  });

  return evidence;
};

/**
 * Orchestrates grounded evidence collection across internal org records,
 * article sourceInfo.url, editor URLs, and official document notes.
 */
export const collectArticleEvidence = async ({
  organizationId,
  reportId,
  articleId,
  userId,
  membershipRole,
  editorUrls = [],
  officialNotes = [],
}) => {
  const article = await assertVerificationArticleAccess({
    organizationId,
    articleId,
    userId,
    membershipRole,
    action: "run",
  });

  await assertVerificationReportAccess({
    organizationId,
    reportId,
    articleId,
  });

  const cleanEditorUrls = Array.isArray(editorUrls)
    ? [...new Set(editorUrls.map((u) => String(u || "").trim()).filter(Boolean))]
    : [];

  const maxUrls = env.verification.maxEvidenceUrls;
  if (cleanEditorUrls.length > maxUrls) {
    throw new ApiError(
      400,
      `At most ${maxUrls} external evidence URLs may be submitted per verification run.`
    );
  }

  const internalEvidence = await collectInternalCorpusEvidence({
    organizationId,
    reportId,
    article,
    actorId: userId,
  });

  const externalCandidates = [];
  const sourceUrl = String(article.sourceInfo?.url || "").trim();
  if (sourceUrl && !cleanEditorUrls.includes(sourceUrl)) {
    externalCandidates.push({
      url: sourceUrl,
      evidenceType: EVIDENCE_TYPES.SOURCE_URL,
      strict: false,
    });
  }
  for (const url of cleanEditorUrls) {
    externalCandidates.push({
      url,
      evidenceType: EVIDENCE_TYPES.EDITOR_SUPPLIED_URL,
      strict: true,
    });
  }

  const cappedExternal = externalCandidates.slice(0, maxUrls);
  const externalEvidence = [];
  const seenExternalIds = new Set();
  const inaccessibleUrls = [];

  for (const candidate of cappedExternal) {
    try {
      const { evidence } = await attachExternalEvidenceUrl({
        organizationId,
        reportId,
        articleId,
        userId,
        membershipRole,
        rawUrl: candidate.url,
        evidenceType: candidate.evidenceType,
      });
      const idStr = evidence._id.toString();
      if (!seenExternalIds.has(idStr)) {
        seenExternalIds.add(idStr);
        externalEvidence.push(evidence);
      }
    } catch (err) {
      if (candidate.strict && SSRF_SECURITY_ERROR_CODES.has(err?.errorCode)) {
        throw err;
      }
      inaccessibleUrls.push({
        url: candidate.url,
        evidenceType: candidate.evidenceType,
        statusCode: err?.statusCode || 400,
        errorCode: err?.errorCode || "",
        reason: String(err?.message || "URL could not be accessed."),
        treatedAsVerified: false,
      });
    }
  }

  const noteEvidence = [];
  if (Array.isArray(officialNotes)) {
    for (const note of officialNotes.slice(0, 10)) {
      if (!note || typeof note !== "object") continue;
      const saved = await attachOfficialDocumentNote({
        organizationId,
        reportId,
        articleId,
        userId,
        membershipRole,
        title: note.title,
        excerpt: note.excerpt,
        documentUrl: note.documentUrl || note.url || "",
        claimId: note.claimId || null,
        stance: note.stance,
      });
      noteEvidence.push(saved);
    }
  }

  return {
    collectedEvidence: [...internalEvidence, ...externalEvidence, ...noteEvidence],
    inaccessibleUrls,
    counts: {
      internal: internalEvidence.length,
      external: externalEvidence.length,
      officialNotes: noteEvidence.length,
      inaccessible: inaccessibleUrls.length,
    },
  };
};

/**
 * Lists grounded evidence belonging to a specific article inside the organization.
 */
export const listArticleEvidence = async ({
  organizationId,
  articleId,
  userId,
  membershipRole,
  reportId = null,
}) => {
  await assertVerificationArticleAccess({
    organizationId,
    articleId,
    userId,
    membershipRole,
    action: "view",
    reportId,
  });

  const query = {
    organization: organizationId,
    article: articleId,
  };

  if (reportId) {
    await assertVerificationReportAccess({
      organizationId,
      reportId,
      articleId,
    });
    query.report = reportId;
  }

  return VerificationEvidence.find(query)
    .populate("addedBy", "fullName email")
    .sort({ createdAt: -1 });
};
