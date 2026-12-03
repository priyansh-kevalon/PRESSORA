/**
 * Escapes regex metacharacters and limits input length to prevent malformed
 * MongoDB regex queries and ReDoS vectors.
 */
export const escapeRegex = (input = "", maxLength = 120) => {
  const safeLimit = Math.max(Number.parseInt(maxLength, 10) || 120, 1);
  const trimmed = String(input ?? "").trim().slice(0, safeLimit);
  if (!trimmed) return "";
  return trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

export const buildSafeRegexFilter = (input = "", maxLength = 120) => {
  const escaped = escapeRegex(input, maxLength);
  if (!escaped) return null;
  return { $regex: escaped, $options: "i" };
};
