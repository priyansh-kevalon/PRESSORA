import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import env from "../config/env.js";

export const AUTH_COOKIE_NAME = "pressora_token";
export const CSRF_COOKIE_NAME = "pressora_csrf";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * ONE_DAY_MS;

export const generateOpaqueToken = () => {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  return { rawToken, tokenHash };
};

export const hashToken = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken)).digest("hex");

export const signAuthJwt = (user, rememberMe = false) => {
  const expiresIn = rememberMe ? env.jwt.rememberExpiresIn : env.jwt.expiresIn;
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tv: user.tokenVersion ?? 0,
    },
    env.jwt.secret,
    {
      expiresIn,
      issuer: "pressora-api",
      audience: "pressora-client",
    }
  );
};

export const verifyAuthJwt = (token) =>
  jwt.verify(token, env.jwt.secret, {
    issuer: "pressora-api",
    audience: "pressora-client",
  });

export const getAuthCookieOptions = (rememberMe = false) => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax",
  maxAge: rememberMe ? SEVEN_DAYS_MS : ONE_DAY_MS,
  path: "/",
});

export const getClearCookieOptions = () => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax",
  path: "/",
});

export const getCsrfCookieOptions = () => ({
  httpOnly: false,
  secure: env.isProduction,
  sameSite: "lax",
  maxAge: SEVEN_DAYS_MS,
  path: "/",
});

export const issueAuthCookie = (res, user, rememberMe = false) => {
  const token = signAuthJwt(user, rememberMe);
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions(rememberMe));
  return token;
};

export const clearAuthCookie = (res) => {
  res.clearCookie(AUTH_COOKIE_NAME, getClearCookieOptions());
};
