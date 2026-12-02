import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  createCategoryForNewspaper,
  deleteCategoryFromNewspaper,
  listCategoriesForNewspaper,
  reorderNewspaperCategories,
  updateCategoryForNewspaper,
} from "../services/categoryService.js";

/**
 * GET /api/newspapers/:newspaperId/categories
 */
export const getNewspaperCategories = asyncHandler(async (req, res) => {
  const categories = await listCategoriesForNewspaper({
    organizationId: req.organization._id,
    newspaperId: req.params.newspaperId,
    status: req.query.status || "",
  });

  res.status(200).json(
    new ApiResponse(
      200,
      { count: categories.length, categories },
      "Newspaper categories retrieved."
    )
  );
});

/**
 * POST /api/newspapers/:newspaperId/categories
 */
export const createNewspaperCategory = asyncHandler(async (req, res) => {
  const category = await createCategoryForNewspaper({
    organizationId: req.organization._id,
    newspaperId: req.params.newspaperId,
    user: req.user,
    payload: req.body,
  });

  res
    .status(201)
    .json(
      new ApiResponse(201, { category }, "Category created successfully.")
    );
});

/**
 * PATCH /api/newspapers/:newspaperId/categories/reorder
 */
export const reorderCategories = asyncHandler(async (req, res) => {
  const categories = await reorderNewspaperCategories({
    organizationId: req.organization._id,
    newspaperId: req.params.newspaperId,
    user: req.user,
    orderedCategoryIds: req.body.orderedCategoryIds,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { categories }, "Categories reordered successfully.")
    );
});

/**
 * PATCH /api/newspapers/:newspaperId/categories/:categoryId
 */
export const updateNewspaperCategory = asyncHandler(async (req, res) => {
  const category = await updateCategoryForNewspaper({
    organizationId: req.organization._id,
    newspaperId: req.params.newspaperId,
    categoryId: req.params.categoryId,
    user: req.user,
    updates: req.body,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { category }, "Category updated successfully.")
    );
});

/**
 * DELETE /api/newspapers/:newspaperId/categories/:categoryId
 */
export const deleteNewspaperCategory = asyncHandler(async (req, res) => {
  const result = await deleteCategoryFromNewspaper({
    organizationId: req.organization._id,
    newspaperId: req.params.newspaperId,
    categoryId: req.params.categoryId,
    user: req.user,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "Category deleted successfully."));
});
