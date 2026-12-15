import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import NewspaperPage from "../models/NewspaperPage.js";
import NewspaperTemplate from "../models/NewspaperTemplate.js";
import Edition, { EDITION_STATUSES } from "../models/Edition.js";
import Article, { ARTICLE_STATUSES } from "../models/Article.js";
import {
  signElementsImageUrls,
  stripMediaFileSignature,
} from "../utils/mediaAccessUrl.js";

const formatNewspaperPageResponse = (pageDoc, fallbackOrgId = null) => {
  if (!pageDoc) return null;
  const plain =
    typeof pageDoc.toObject === "function"
      ? pageDoc.toObject()
      : { ...pageDoc };
  const orgId = plain.organization?._id
    ? plain.organization._id.toString()
    : plain.organization?.toString() || fallbackOrgId?.toString() || "";

  if (Array.isArray(plain.elements)) {
    plain.elements = signElementsImageUrls(plain.elements, orgId);
  }

  return plain;
};

const normalizePageElementsForPersistence = (elements = []) => {
  if (!Array.isArray(elements)) {
    return [];
  }

  return elements.map((element) => {
    if (
      !element ||
      typeof element !== "object" ||
      !element.image ||
      typeof element.image !== "object" ||
      element.image.url === undefined
    ) {
      return element;
    }

    return {
      ...element,
      image: {
        ...element.image,
        url: stripMediaFileSignature(String(element.image.url ?? "")),
      },
    };
  });
};

const validateTemplateForOrganization = async (templateId, organizationId) => {
  if (templateId === undefined || templateId === null || templateId === "") {
    return null;
  }

  if (!mongoose.isValidObjectId(templateId)) {
    throw new ApiError(400, "Invalid template ID.");
  }

  const template = await NewspaperTemplate.findById(templateId).lean();
  if (!template) {
    throw new ApiError(404, "Selected newspaper template was not found.");
  }

  if (!template.isBuiltIn && String(template.organization) !== String(organizationId)) {
    throw new ApiError(403, "Selected template belongs to a different organization.");
  }

  return template._id;
};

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

const getPageForOrganization = async (
  pageId,
  organizationId,
  editionId = undefined
) => {
  let scopedEdition = null;
  if (editionId !== undefined) {
    scopedEdition = await getEditionForOrganization(editionId, organizationId);
  }

  if (!mongoose.isValidObjectId(pageId)) {
    throw new ApiError(400, "Invalid page ID.");
  }

  const query = {
    _id: pageId,
    organization: organizationId,
  };
  if (scopedEdition) {
    query.edition = scopedEdition._id;
  }

  const page = await NewspaperPage.findOne(query);

  if (!page) {
    throw new ApiError(404, "Newspaper page not found.");
  }

  return { page, edition: scopedEdition };
};

export const listNewspaperPages = async ({
  organizationId,
  editionId,
}) => {
  const edition = await getEditionForOrganization(
    editionId,
    organizationId
  );

  const pages = await NewspaperPage.find({
    organization: organizationId,
    edition: edition._id,
  }).sort({ pageNumber: 1 });

  return pages.map((page) => formatNewspaperPageResponse(page, organizationId));
};

export const getEditionPrintExportData = async ({
  organizationId,
  editionId,
  pageId = null,
}) => {
  if (!mongoose.isValidObjectId(editionId)) {
    throw new ApiError(400, "Invalid edition ID.");
  }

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

  return {
    edition,
    pages: pages.map((page) =>
      formatNewspaperPageResponse(page, organizationId)
    ),
  };
};

export const getNewspaperPage = async ({
  organizationId,
  editionId = undefined,
  pageId,
}) => {
  const { page } = await getPageForOrganization(
    pageId,
    organizationId,
    editionId
  );
  return formatNewspaperPageResponse(page, organizationId);
};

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

  const safeTemplateId =
    payload.templateId !== undefined
      ? await validateTemplateForOrganization(payload.templateId, organization._id)
      : null;

  const existingPage = await NewspaperPage.findOne({
    organization: organization._id,
    edition: edition._id,
    pageNumber: payload.pageNumber,
  });

  if (existingPage) {
    throw new ApiError(409, "This page number already exists.");
  }

  const createData = {
    ...payload,
    elements: normalizePageElementsForPersistence(payload.elements || []),
    organization: organization._id,
    newspaper: edition.newspaper,
    edition: edition._id,
    createdBy: user._id,
  };
  if (payload.templateId !== undefined) {
    createData.templateId = safeTemplateId;
  }

  const created = await NewspaperPage.create(createData);
  return formatNewspaperPageResponse(created, organization._id);
};

export const updateNewspaperPage = async ({
  organizationId,
  user,
  editionId = undefined,
  pageId,
  payload,
}) => {
  const { page, edition: scopedEdition } = await getPageForOrganization(
    pageId,
    organizationId,
    editionId
  );

  const edition =
    scopedEdition ||
    (await getEditionForOrganization(page.edition, organizationId));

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

  if (payload.templateId !== undefined) {
    payload.templateId = await validateTemplateForOrganization(
      payload.templateId,
      organizationId
    );
  }

  const allowedFields = [
    "pageNumber",
    "name",
    "pageSize",
    "orientation",
    "customDimensions",
    "margins",
    "columns",
    "templateId",
    "masthead",
    "header",
    "footer",
    "elements",
    "status",
  ];

  allowedFields.forEach((field) => {
    if (payload[field] !== undefined) {
      page[field] =
        field === "elements"
          ? normalizePageElementsForPersistence(payload.elements)
          : payload[field];
    }
  });

  page.updatedBy = user._id;

  await page.save();

  return formatNewspaperPageResponse(page, organizationId);
};

export const deleteNewspaperPage = async ({
  organizationId,
  editionId = undefined,
  pageId,
}) => {
  const { page, edition: scopedEdition } = await getPageForOrganization(
    pageId,
    organizationId,
    editionId
  );

  const edition =
    scopedEdition ||
    (await getEditionForOrganization(page.edition, organizationId));

  ensureEditionEditable(edition);

  await page.deleteOne();

  return { id: page._id.toString() };
};
