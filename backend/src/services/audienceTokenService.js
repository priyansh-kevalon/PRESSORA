import jwt from "jsonwebtoken";
import env from "../config/env.js";
import { getAuthCookieOptions, getClearCookieOptions } from "./tokenService.js";

export const AUDIENCE_COOKIE_NAME = "pressora_audience_token";

export const issueAudienceCookie = (res, account, rememberMe = false) => {
  const expiresIn = rememberMe ? env.jwt.rememberExpiresIn : env.jwt.expiresIn;
  const token = jwt.sign(
    {
      sub: account._id.toString(),
      accountType: account.accountType,
      tv: account.tokenVersion || 0,
    },
    env.jwt.secret,
    {
      expiresIn,
      issuer: "pressora-audience-api",
      audience: "pressora-audience-client",
    }
  );
  res.cookie(AUDIENCE_COOKIE_NAME, token, getAuthCookieOptions(rememberMe));
  return token;
};

export const verifyAudienceToken = (token) =>
  jwt.verify(token, env.jwt.secret, {
    issuer: "pressora-audience-api",
    audience: "pressora-audience-client",
  });

export const clearAudienceCookie = (res) =>
  res.clearCookie(AUDIENCE_COOKIE_NAME, getClearCookieOptions());
