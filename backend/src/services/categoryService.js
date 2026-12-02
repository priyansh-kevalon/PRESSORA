import ApiError from "../utils/ApiError.js";
import NewspaperCategory, {
  CATEGORY_STATUSES,
} from "../models/NewspaperCategory.js";
import Edition from "../models/Edition.js";
import Article from "../models/Article.js";
import EditorialActivity from "../models/EditorialActivity.js";
import { ensureNewspaperInOrganization, slugifyText } from "./newspaperService.js";
import { runWithOptionalTransaction } from "../utils/transactionHelper.js";

export const listCategoriesForNewspaper = async ({
  organizationId,
  newspaperId,
  status = "",
}) => {
  await ensureNewspaperInOrganization(newspaperId, organizationId);

  const query = {
    organization: organizationId,
    newspaper: newspaperId,
  };
  if (status && Object.values(CATEGORY_STATUSES).includes(status)) {
    query.status = status;
  }

  const categories = await NewspaperCategory.find(query).sort({
    displayOrder: 1,
    name: 1,
  });

  const categoryIds = categories.map((c) => c._id);
  const articleCounts =
    categoryIds.length > 0
      ? await Article.aggregate([
          {
            $match: {
              organization: organizationId,
              category: { $in: categoryIds },
            },
          },
          { $group: { _id: "$category", count: { $sum: 1 } } },
        ])
      : [];

  const countMap = new Map(
    articleCounts.map((row) => [row._id.toString(), row.count])
  );

  return categories.map((c) => ({
    ...c.toSafeObject(),
    articleCount: countMap.get(c._id.toString()) || 0,
  }));
};

export const createCategoryForNewspaper = async ({
  organizationId,
  newspaperId,
  user,
  payload,
}) => {
  const newspaper = await ensureNewspaperInOrganization(
    newspaperId,
    organizationId
  );

  const name = payload.name.trim();
  const normalizedName = name.toLowerCase();
  const slug = payload.slug ? slugifyText(payload.slug) : slugifyText(name);
  if (!slug) {
    throw new ApiError(400, "A valid category name or slug is required.");
  }

  const duplicate = await NewspaperCategory.findOne({
    newspaper: newspaper._id,
    $or: [{ nameNormalized: normalizedName }, { slug }],
  });

  if (duplicate) {
    throw new ApiError(
      409,
      `Category "${name}" or slug "${slug}" already exists in ${newspaper.name}.`
    );
  }

  let displayOrder = payload.displayOrder;
  if (displayOrder === undefined || displayOrder === null) {
    const last = await NewspaperCategory.findOne({ newspaper: newspaper._id })
      .sort({ displayOrder: -1 })
      .select("displayOrder");
    displayOrder = last ? last.displayOrder + 1 : 0;
  }

  const category = await NewspaperCategory.create({
    organization: organizationId,
    newspaper: newspaper._id,
    name,
    slug,
    description: (payload.description || "").trim(),
    displayOrder,
    status: payload.status || CATEGORY_STATUSES.ACTIVE,
  });

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "category_created",
    summary: `Added category "${category.name}" to ${newspaper.name}`,
    metadata: {
      newspaperId: newspaper._id.toString(),
      categoryId: category._id.toString(),
    },
  });

  return category.toSafeObject();
};

export const updateCategoryForNewspaper = async ({
  organizationId,
  newspaperId,
  categoryId,
  user,
  updates,
}) => {
  const newspaper = await ensureNewspaperInOrganization(
    newspaperId,
    organizationId
  );

  const category = await NewspaperCategory.findOne({
    _id: categoryId,
    newspaper: newspaper._id,
    organization: organizationId,
  });

  if (!category) {
    throw new ApiError(404, "Category not found for this newspaper.");
  }

  const nextName =
    updates.name !== undefined ? updates.name.trim() : category.name;
  const nextNormalized = nextName.toLowerCase();
  const nextSlug =
    updates.slug !== undefined
      ? slugifyText(updates.slug)
      : updates.name !== undefined
      ? slugifyText(nextName)
      : category.slug;

  if (!nextSlug) {
    throw new ApiError(400, "A valid category slug is required.");
  }

  const duplicate = await NewspaperCategory.findOne({
    newspaper: newspaper._id,
    _id: { $ne: category._id },
    $or: [{ nameNormalized: nextNormalized }, { slug: nextSlug }],
  });

  if (duplicate) {
    throw new ApiError(
      409,
      `Another category in ${newspaper.name} already uses "${nextName}" or slug "${nextSlug}".`
    );
  }

  category.name = nextName;
  category.nameNormalized = nextNormalized;
  category.slug = nextSlug;

  if (updates.description !== undefined) {
    category.description = updates.description.trim();
  }
  if (updates.displayOrder !== undefined) {
    category.displayOrder = updates.displayOrder;
  }
  if (updates.status !== undefined) {
    category.status = updates.status;
  }

  await category.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "category_updated",
    summary: `Updated category "${category.name}" in ${newspaper.name}`,
    metadata: {
      newspaperId: newspaper._id.toString(),
      categoryId: category._id.toString(),
    },
  });

  return category.toSafeObject();
};

export const reorderNewspaperCategories = async ({
  organizationId,
  newspaperId,
  user,
  orderedCategoryIds,
}) => {
  const newspaper = await ensureNewspaperInOrganization(
    newspaperId,
    organizationId
  );

  const existing = await NewspaperCategory.find({
    newspaper: newspaper._id,
    organization: organizationId,
  }).sort({ displayOrder: 1 });

  const existingIds = existing.map((c) => c._id.toString());
  if (
    orderedCategoryIds.length !== existingIds.length ||
    new Set(orderedCategoryIds).size !== existingIds.length ||
    orderedCategoryIds.some((id) => !existingIds.includes(id))
  ) {
    throw new ApiError(
      400,
      "orderedCategoryIds must include every category belonging to this newspaper exactly once."
    );
  }

  await runWithOptionalTransaction(async (session) => {
    const ops = orderedCategoryIds.map((catId, index) => ({
      updateOne: {
        filter: {
          _id: catId,
          newspaper: newspaper._id,
          organization: organizationId,
        },
        update: { $set: { displayOrder: index } },
      },
    }));

    await NewspaperCategory.bulkWrite(ops, session ? { session } : {});

    await EditorialActivity.create(
      [
        {
          organization: organizationId,
          actor: user._id,
          action: "categories_reordered",
          summary: `Reordered categories in ${newspaper.name}`,
          metadata: { newspaperId: newspaper._id.toString() },
        },
      ],
      session ? { session } : {}
    );
  });

  return listCategoriesForNewspaper({ organizationId, newspaperId });
};

export const deleteCategoryFromNewspaper = async ({
  organizationId,
  newspaperId,
  categoryId,
  user,
}) => {
  const newspaper = await ensureNewspaperInOrganization(
    newspaperId,
    organizationId
  );

  const category = await NewspaperCategory.findOne({
    _id: categoryId,
    newspaper: newspaper._id,
    organization: organizationId,
  });

  if (!category) {
    throw new ApiError(404, "Category not found for this newspaper.");
  }

  const [usedByArticle, usedByEdition] = await Promise.all([
    Article.exists({ organization: organizationId, category: category._id }),
    Edition.exists({
      organization: organizationId,
      newspaper: newspaper._id,
      categories: category._id,
    }),
  ]);

  if (usedByArticle || usedByEdition) {
    throw new ApiError(
      409,
      "Cannot delete category because it is referenced by existing articles or editions. Deactivate it instead."
    );
  }

  await NewspaperCategory.deleteOne({ _id: category._id });

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "category_deleted",
    summary: `Deleted category "${category.name}" from ${newspaper.name}`,
    metadata: { newspaperId: newspaper._id.toString() },
  });

  return { deleted: true, id: category._id.toString() };
};
