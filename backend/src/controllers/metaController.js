import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import { INDIA_STATES_AND_UTS } from "../constants/indiaGeo.js";
import { LANGUAGES } from "../constants/languages.js";
import { findIndiaState } from "../utils/indiaGeoUtils.js";

export const getIndiaStates = asyncHandler(async (_req, res) => {
  const states = INDIA_STATES_AND_UTS.map((s) => ({
    code: s.code,
    name: s.name,
    slug: s.slug,
    type: s.type,
    districtCount: s.districts.length,
  }));

  res.status(200).json(
    new ApiResponse(200, { states, total: states.length }, "India states and union territories retrieved successfully.")
  );
});

export const getIndiaStateDistricts = asyncHandler(async (req, res) => {
  const state = findIndiaState({ code: req.params.stateCode, name: req.params.stateCode, slug: req.params.stateCode });
  if (!state) {
    throw new ApiError(404, "State/UT not found.");
  }

  res.status(200).json(
    new ApiResponse(
      200,
      {
        state: { code: state.code, name: state.name, slug: state.slug, type: state.type },
        districts: state.districts,
        total: state.districts.length,
      },
      "Districts retrieved successfully."
    )
  );
});

export const getLanguages = asyncHandler(async (_req, res) => {
  res.status(200).json(
    new ApiResponse(200, { languages: LANGUAGES, total: LANGUAGES.length }, "Languages retrieved successfully.")
  );
});
