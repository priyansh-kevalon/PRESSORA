import ApiError from "../utils/ApiError.js";

export const STRONG_PASSWORD_MAX_LENGTH = 128;

/**
 * Checks whether a candidate password satisfies complexity and length requirements.
 */
export const hasRequiredPasswordComplexity = (
  password,
  { minLength = 8, maxLength = STRONG_PASSWORD_MAX_LENGTH } = {}
) =>
  typeof password === "string" &&
  password.length >= minLength &&
  password.length <= maxLength &&
  /[a-z]/.test(password) &&
  /[A-Z]/.test(password) &&
  /[0-9]/.test(password) &&
  /[^A-Za-z0-9]/.test(password);

/**
 * Throws a 400 ApiError when a password fails strength validation.
 */
export const assertStrongPassword = (
  password,
  {
    minLength = 8,
    maxLength = STRONG_PASSWORD_MAX_LENGTH,
    message = `Password must be ${minLength}-${maxLength} characters and include lower/upper case, a number, and a symbol.`,
  } = {}
) => {
  if (!hasRequiredPasswordComplexity(password, { minLength, maxLength })) {
    throw new ApiError(400, message);
  }
};

/**
 * Verifies the current password, updates passwordHash (hashed via model pre-save hook),
 * and increments tokenVersion to revoke active sessions.
 */
export const updateAccountPassword = async ({
  account,
  currentPassword,
  newPassword,
  confirmPassword,
  minLength = 8,
  trackPasswordChangedAt = false,
}) => {
  if (!account || !account.isActive) {
    throw new ApiError(401, "Account is inactive or no longer exists.");
  }

  if (typeof currentPassword !== "string" || currentPassword.length === 0) {
    throw new ApiError(400, "Current password is required.");
  }

  assertStrongPassword(newPassword, { minLength });

  if (confirmPassword !== newPassword) {
    throw new ApiError(400, "Password confirmation does not match.");
  }

  if (newPassword === currentPassword) {
    throw new ApiError(400, "New password must be different from your current password.");
  }

  const matches = await account.comparePassword(currentPassword);
  if (!matches) {
    throw new ApiError(401, "Current password is incorrect.");
  }

  account.passwordHash = newPassword;
  account.tokenVersion = (account.tokenVersion ?? 0) + 1;
  if (trackPasswordChangedAt) {
    account.passwordChangedAt = new Date();
  }

  await account.save();
  return account;
};
