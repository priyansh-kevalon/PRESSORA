import nodemailer from "nodemailer";
import env from "../config/env.js";
import ApiError from "../utils/ApiError.js";

export const EMAIL_DELIVERY_STATUSES = Object.freeze({
  EMAIL_SENT: "EMAIL_SENT",
  SMTP_NOT_CONFIGURED: "SMTP_NOT_CONFIGURED",
  SMTP_SEND_FAILED: "SMTP_SEND_FAILED",
});

let cachedTransporter = null;
let testTransportOverride = null;
let testRuntimeConfigOverride = null;

const getActiveEmailEnv = (runtimeEnv = null) => {
  if (runtimeEnv) return runtimeEnv;
  if (testRuntimeConfigOverride) {
    return {
      isProduction:
        testRuntimeConfigOverride.isProduction !== undefined
          ? Boolean(testRuntimeConfigOverride.isProduction)
          : env.isProduction,
      frontendUrl: testRuntimeConfigOverride.frontendUrl || env.frontendUrl,
      smtp: {
        ...env.smtp,
        ...(testRuntimeConfigOverride.smtp || {}),
      },
    };
  }
  return env;
};

export const setEmailTransportForTesting = (handler) => {
  testTransportOverride = typeof handler === "function" ? handler : null;
  cachedTransporter = null;
};

export const setEmailRuntimeConfigForTesting = (configOverride) => {
  testRuntimeConfigOverride = configOverride || null;
  cachedTransporter = null;
};

export const isSmtpConfigured = (runtimeEnv = null) => {
  const active = getActiveEmailEnv(runtimeEnv);
  return Boolean(
    active?.smtp?.host &&
      active?.smtp?.user &&
      active?.smtp?.password &&
      active?.smtp?.from
  );
};

export const isProductionEmailMode = (runtimeEnv = null) =>
  Boolean(getActiveEmailEnv(runtimeEnv)?.isProduction);

const sanitizeSmtpErrorMessage = (err) => {
  const code = err?.code ? `[${err.code}] ` : "";
  const raw = String(err?.message || "SMTP transport error")
    .replace(/https?:\/\/\S+/gi, "[redacted-url]")
    .replace(/(?:smtps?:\/\/)?[^/\s:@]+:[^@\s]+@/gi, "[redacted-credentials]@")
    .replace(/(pass(?:word)?|auth|token|secret)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .slice(0, 160);
  return `${code}${raw}`.trim();
};

const getTransporter = (activeEnv) => {
  if (!isSmtpConfigured(activeEnv)) {
    return null;
  }

  if (testTransportOverride) {
    return { sendMail: testTransportOverride };
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: activeEnv.smtp.host,
      port: activeEnv.smtp.port,
      secure: activeEnv.smtp.secure,
      auth: {
        user: activeEnv.smtp.user,
        pass: activeEnv.smtp.password,
      },
    });
  }

  return cachedTransporter;
};

export const sendEmail = async ({
  to,
  subject,
  text,
  html,
  throwOnFailure = true,
}) => {
  const activeEnv = getActiveEmailEnv();
  const transporter = getTransporter(activeEnv);

  if (!transporter) {
    if (activeEnv.isProduction && throwOnFailure) {
      throw new ApiError(
        503,
        "SMTP email credentials are not configured in environment variables."
      );
    }

    if (!activeEnv.isProduction) {
      console.warn(
        `[MAIL] SMTP not configured. Skipping email delivery to ${to} (${subject}).`
      );
    }
    return {
      delivered: false,
      configured: false,
      status: EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED,
      reason: EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED,
    };
  }

  try {
    const info = await transporter.sendMail({
      from: activeEnv.smtp.from,
      to,
      subject,
      text,
      html,
    });

    return {
      delivered: true,
      configured: true,
      status: EMAIL_DELIVERY_STATUSES.EMAIL_SENT,
      reason: EMAIL_DELIVERY_STATUSES.EMAIL_SENT,
      messageId: info?.messageId || null,
    };
  } catch (err) {
    console.error("[MAIL] SMTP send failed:", sanitizeSmtpErrorMessage(err));
    if (throwOnFailure) {
      throw new ApiError(
        503,
        "Unable to deliver email right now. Please try again later."
      );
    }
    return {
      delivered: false,
      configured: true,
      status: EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED,
      reason: EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED,
    };
  }
};

export const sendEmailSafely = async (payload) =>
  sendEmail({ ...payload, throwOnFailure: false });

export const sendVerificationEmail = async ({ to, fullName, rawToken }) => {
  const verifyUrl = `${getActiveEmailEnv().frontendUrl.replace(/\/$/, "")}/verify-email/${rawToken}`;

  return sendEmailSafely({
    to,
    subject: "Verify your PRESSORA newsroom email",
    text: `Hello ${fullName},\n\nVerify your PRESSORA account by opening the link below (expires in 24 hours):\n${verifyUrl}\n\nIf you did not register this account, you can ignore this email.`,
    html: `
      <div style="font-family: Inter, Arial, sans-serif; color: #0F172A; max-width: 560px; margin: 0 auto;">
        <h2 style="font-family: Georgia, serif; color: #0B132B;">Verify your PRESSORA account</h2>
        <p>Hello ${fullName},</p>
        <p>Confirm your email address to activate full newsroom workspace capabilities. This link expires in 24 hours.</p>
        <p style="margin: 24px 0;">
          <a href="${verifyUrl}" style="background-color: #0B132B; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 600;">
            Verify Email Address
          </a>
        </p>
        <p style="font-size: 12px; color: #475569;">If the button does not work, copy and paste this URL:<br />${verifyUrl}</p>
      </div>
    `,
  });
};

export const sendPasswordResetEmail = async ({ to, fullName, rawToken }) => {
  const resetUrl = `${getActiveEmailEnv().frontendUrl.replace(/\/$/, "")}/reset-password/${rawToken}`;

  return sendEmailSafely({
    to,
    subject: "Reset your PRESSORA workspace password",
    text: `Hello ${fullName},\n\nA password reset was requested for your PRESSORA account. Use the link below within 30 minutes:\n${resetUrl}\n\nIf you did not request this reset, no changes have been made.`,
    html: `
      <div style="font-family: Inter, Arial, sans-serif; color: #0F172A; max-width: 560px; margin: 0 auto;">
        <h2 style="font-family: Georgia, serif; color: #0B132B;">Reset your password</h2>
        <p>Hello ${fullName},</p>
        <p>We received a request to reset your PRESSORA password. This link expires in 30 minutes and can only be used once.</p>
        <p style="margin: 24px 0;">
          <a href="${resetUrl}" style="background-color: #1D4ED8; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 600;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 12px; color: #475569;">If you did not request a password reset, you can safely ignore this message.</p>
      </div>
    `,
  });
};

export const sendOrganizationInvitationEmail = async ({
  to,
  fullName,
  organizationName,
  inviterName,
  role,
  rawToken,
}) => {
  const acceptUrl = `${getActiveEmailEnv().frontendUrl.replace(/\/$/, "")}/invitations/accept/${rawToken}`;
  const greetingName = fullName || to;

  return sendEmailSafely({
    to,
    subject: `You're invited to join ${organizationName} on PRESSORA`,
    text: `Hello ${greetingName},\n\n${inviterName} has invited you to join "${organizationName}" on PRESSORA as ${role}.\n\nAccept your invitation using the link below (expires in 7 days):\n${acceptUrl}\n\nIf you were not expecting this invitation, you can ignore this email.`,
    html: `
      <div style="font-family: Inter, Arial, sans-serif; color: #0F172A; max-width: 560px; margin: 0 auto;">
        <h2 style="font-family: Georgia, serif; color: #0B132B;">Join ${organizationName} on PRESSORA</h2>
        <p>Hello ${greetingName},</p>
        <p><strong>${inviterName}</strong> has invited you to join the <strong>${organizationName}</strong> newsroom workspace with the <strong>${role}</strong> role.</p>
        <p style="margin: 24px 0;">
          <a href="${acceptUrl}" style="background-color: #0B132B; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 600;">
            Accept Invitation
          </a>
        </p>
        <p style="font-size: 12px; color: #475569;">This invitation expires in 7 days. If the button does not work, open:<br />${acceptUrl}</p>
      </div>
    `,
  });
};
