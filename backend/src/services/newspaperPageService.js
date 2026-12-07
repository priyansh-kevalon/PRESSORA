import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import NewspaperPage from "../models/NewspaperPage.js";
import Edition, { EDITION_STATUSES } from "../models/Edition.js";
import Article, { ARTICLE_STATUSES } from "../models/Article.js";

const getEditionForOrganization = async (editionId, organizationId) => {
  if (!mongoose.isValidObjectId(editionId)) {
    throw new ApiError(400, "Invalid edition ID.");
  }

  const edition = await Edition.findOne({
    _id: editionId,
    organization: organizationId,
  });

  if (!edition) {
    throw new ApiError(404, "Edition not found.");
  }

  return edition;
};

const ensureEditionEditable = (edition) => {
  if (
    [
      EDITION_STATUSES.PUBLISHED,
      EDITION_STATUSES.ARCHIVED,
    ].includes(edition.status)
  ) {
    throw new ApiError(
      403,
      "Pages cannot be modified in published or archived editions."
    );
  }
};

const validatePageElements = async (elements, edition) => {
  if (!Array.isArray(elements)) {
    throw new ApiError(400, "Page elements must be an array.");
  }

  if (elements.length > 200) {
    throw new ApiError(400, "Maximum 200 elements are allowed per page.");
  }

  const articleIds = [
    ...new Set(
      elements
        .filter((element) => element.type === "article" && element.article)
        .map((element) => element.article.toString())
    ),
  ];

  if (!articleIds.length) return;

  const selectedIds = edition.selectedArticles.map((item) =>
    item.article.toString()
  );

  const validIds = articleIds.filter((id) => selectedIds.includes(id));

  if (validIds.length !== articleIds.length) {
    throw new ApiError(
      400,
      "An article is not selected in this edition."
    );
  }

  const articles = await Article.find({
    _id: { $in: articleIds },
    organization: edition.organization,
    status: ARTICLE_STATUSES.APPROVED,
  }).select("_id");

  if (articles.length !== articleIds.length) {
    throw new ApiError(
      400,
      "Only approved articles belonging to this organization can be placed."
    );
  }
};

const getPageForOrganization = async (pageId, organizationId) => {
  if (!mongoose.isValidObjectId(pageId)) {
    throw new ApiError(400, "Invalid page ID.");
  }

  const page = await NewspaperPage.findOne({
    _id: pageId,
    organization: organizationId,
  });

  if (!page) {
    throw new ApiError(404, "Newspaper page not found.");
  }

  return page;
};

export const listNewspaperPages = async ({
  organizationId,
  editionId,
}) => {
  const edition = await getEditionForOrganization(
    editionId,
    organizationId
  );

  return NewspaperPage.find({
    organization: organizationId,
    edition: edition._id,
  }).sort({ pageNumber: 1 });
};

export const getEditionPrintExportData = async ({
  organizationId,
  editionId,
  pageId = null,
}) => {
  const edition = await Edition.findOne({
    _id: editionId,
    organization: organizationId,
  })
    .populate("newspaper", "name slug language primaryColor secondaryColor status")
    .populate("createdBy", "fullName email");

  if (!edition) {
    throw new ApiError(404, "Edition not found.");
  }

  const pageFilter = {
    organization: organizationId,
    edition: edition._id,
  };

  if (pageId) {
    if (!mongoose.isValidObjectId(pageId)) {
      throw new ApiError(400, "Invalid page ID.");
    }
    pageFilter._id = pageId;
  }

  const pages = await NewspaperPage.find(pageFilter)
    .populate({
      path: "elements.article",
      select: "title summary content status section language author category",
      populate: [
        { path: "author", select: "fullName email" },
        { path: "category", select: "name slug" },
      ],
    })
    .sort({ pageNumber: 1 });

  if (pageId && pages.length === 0) {
    throw new ApiError(404, "Newspaper page not found.");
  }

  return { edition, pages };
};

export const getNewspaperPage = async ({
  organizationId,
  pageId,
}) => getPageForOrganization(pageId, organizationId);

export const createNewspaperPage = async ({
  organization,
  user,
  editionId,
  payload,
}) => {
  const edition = await getEditionForOrganization(
    editionId,
    organization._id
  );

  ensureEditionEditable(edition);

  if (payload.pageNumber > edition.pageCount) {
    throw new ApiError(
      400,
      "Page number cannot exceed the edition page count."
    );
  }

  await validatePageElements(payload.elements || [], edition);

  const existingPage = await NewspaperPage.findOne({
    organization: organization._id,
    edition: edition._id,
    pageNumber: payload.pageNumber,
  });

  if (existingPage) {
    throw new ApiError(409, "This page number already exists.");
  }

  return NewspaperPage.create({
    ...payload,
    organization: organization._id,
    newspaper: edition.newspaper,
    edition: edition._id,
    createdBy: user._id,
  });
};

export const updateNewspaperPage = async ({
  organizationId,
  user,
  pageId,
  payload,
}) => {
  const page = await getPageForOrganization(pageId, organizationId);

  const edition = await getEditionForOrganization(
    page.edition,
    organizationId
  );

  ensureEditionEditable(edition);

  if (
    payload.pageNumber !== undefined &&
    payload.pageNumber > edition.pageCount
  ) {
    throw new ApiError(
      400,
      "Page number cannot exceed the edition page count."
    );
  }

  if (payload.elements !== undefined) {
    await validatePageElements(payload.elements, edition);
  }

  const allowedFields = [
    "pageNumber",
    "name",
    "pageSize",
    "orientation",
    "customDimensions",
    "margins",
    "columns",
    "elements",
    "status",
  ];

  allowedFields.forEach((field) => {
    if (payload[field] !== undefined) {
      page[field] = payload[field];
    }
  });

  page.updatedBy = user._id;

  await page.save();

  return page;
};

export const deleteNewspaperPage = async ({
  organizationId,
  pageId,
}) => {
  const page = await getPageForOrganization(pageId, organizationId);

  const edition = await getEditionForOrganization(
    page.edition,
    organizationId
  );

  ensureEditionEditable(edition);

  await page.deleteOne();

  return { id: page._id.toString() };
};
