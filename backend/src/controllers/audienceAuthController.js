import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import AudienceAccount, {
  AUDIENCE_ACCOUNT_TYPES,
} from "../models/AudienceAccount.js";
import {
  clearAudienceCookie,
  issueAudienceCookie,
} from "../services/audienceTokenService.js";
import {
  assertStrongPassword,
  updateAccountPassword,
} from "../services/passwordService.js";

const validateCredentials = ({ fullName, email, password, accountType }) => {
  const safeName = String(fullName || "").trim();
  const safeEmail = String(email || "").trim().toLowerCase();
  if (safeName.length < 2 || safeName.length > 100) {
    throw new ApiError(400, "Name must be between 2 and 100 characters.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeEmail)) {
    throw new ApiError(400, "Enter a valid email address.");
  }
  if (!AUDIENCE_ACCOUNT_TYPES.includes(accountType)) {
    throw new ApiError(400, "Choose Reader or Participant account type.");
  }
  assertStrongPassword(password, { minLength: 10 });
  return { fullName: safeName, email: safeEmail };
};

export const registerAudienceAccountController = asyncHandler(async (req, res) => {
  const values = validateCredentials(req.body);
  if (req.body.confirmPassword !== req.body.password) {
    throw new ApiError(400, "Password confirmation does not match.");
  }
  let account;
  try {
    account = await AudienceAccount.create({
      ...values,
      passwordHash: req.body.password,
      accountType: req.body.accountType,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, "An audience account with this email already exists.");
    }
    throw error;
  }
  issueAudienceCookie(res, account);
  res.status(201).json(
    new ApiResponse(201, { account: account.toSafeObject() }, "Audience account created.")
  );
});

export const loginAudienceAccountController = asyncHandler(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const accountType = String(req.body.accountType || "");
  const account = await AudienceAccount.findOne({ email }).select("+passwordHash");
  if (
    !account ||
    !account.isActive ||
    !AUDIENCE_ACCOUNT_TYPES.includes(accountType) ||
    account.accountType !== accountType ||
    !(await account.comparePassword(String(req.body.password || "")))
  ) {
    throw new ApiError(401, "Invalid audience account credentials.");
  }
  account.lastLoginAt = new Date();
  await account.save({ validateBeforeSave: false });
  issueAudienceCookie(
    res,
    account,
    req.body.rememberMe === true || req.body.rememberMe === "true"
  );
  res.status(200).json(
    new ApiResponse(200, { account: account.toSafeObject() }, "Audience account signed in.")
  );
});

export const getAudienceAccountController = asyncHandler(async (req, res) => {
  res.status(200).json(
    new ApiResponse(
      200,
      { account: req.audienceAccount.toSafeObject() },
      "Audience account loaded."
    )
  );
});

export const logoutAudienceAccountController = asyncHandler(async (req, res) => {
  req.audienceAccount.tokenVersion += 1;
  await req.audienceAccount.save({ validateBeforeSave: false });
  clearAudienceCookie(res);
  res.status(200).json(new ApiResponse(200, null, "Audience account signed out."));
});

export const updateAudienceProfileController = asyncHandler(async (req, res) => {
  const account = req.audienceAccount;
  if (req.body.fullName !== undefined) {
    const fullName = String(req.body.fullName || "").trim();
    if (fullName.length < 2 || fullName.length > 100) {
      throw new ApiError(400, "Name must be between 2 and 100 characters.");
    }
    account.fullName = fullName;
  }
  if (req.body.preferences !== undefined) {
    const prefs = req.body.preferences;
    if (!prefs || typeof prefs !== "object" || Array.isArray(prefs)) {
      throw new ApiError(400, "Preferences must be an object.");
    }
    if (prefs.language !== undefined) {
      account.preferences.language = String(prefs.language || "").trim().slice(0, 60);
    }
    if (prefs.region !== undefined) {
      account.preferences.region = String(prefs.region || "").trim().slice(0, 120);
    }
    if (prefs.categories !== undefined) {
      if (!Array.isArray(prefs.categories) || prefs.categories.length > 20) {
        throw new ApiError(400, "Choose no more than 20 preferred categories.");
      }
      account.preferences.categories = Array.from(new Set(
        prefs.categories.map((value) => String(value).trim()).filter(Boolean)
      )).slice(0, 20).map((value) => value.slice(0, 60));
    }
  }
  await account.save();
  res.status(200).json(
    new ApiResponse(200, { account: account.toSafeObject() }, "Audience profile updated.")
  );
});

export const changeAudiencePasswordController = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;
  const account = await AudienceAccount.findById(req.audienceAccount._id).select(
    "+passwordHash"
  );

  await updateAccountPassword({
    account,
    currentPassword,
    newPassword,
    confirmPassword,
    minLength: 10,
    trackPasswordChangedAt: false,
  });

  clearAudienceCookie(res);

  res.status(200).json(
    new ApiResponse(
      200,
      null,
      "Password updated successfully. Please sign in with your new password."
    )
  );
});
