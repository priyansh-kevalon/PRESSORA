import nodemailer from "nodemailer";
import env from "../config/env.js";

const isSmtpConfigured = () =>
  Boolean(env.smtp.host && env.smtp.user && env.smtp.password && env.smtp.from);

let cachedTransporter = null;

const getTransporter = () => {
  if (!isSmtpConfigured()) {
    return null;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.password,
      },
    });
  }

  return cachedTransporter;
};

export const sendEmail = async ({ to, subject, text, html }) => {
  const transporter = getTransporter();

  if (!transporter) {
    if (env.isProduction) {
      throw new Error(
        "SMTP email credentials are not configured in environment variables."
      );
    }

    console.warn(
      `[MAIL] SMTP not configured. Skipping email delivery to ${to} (${subject}).`
    );
    return {
      delivered: false,
      configured: false,
      reason: "SMTP_NOT_CONFIGURED",
    };
  }

  const info = await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject,
    text,
    html,
  });

  return {
    delivered: true,
    configured: true,
    messageId: info.messageId,
  };
};

export const sendVerificationEmail = async ({ to, fullName, rawToken }) => {
  const verifyUrl = `${env.frontendUrl.replace(/\/$/, "")}/verify-email/${rawToken}`;

  return sendEmail({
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
  const resetUrl = `${env.frontendUrl.replace(/\/$/, "")}/reset-password/${rawToken}`;

  return sendEmail({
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
  const acceptUrl = `${env.frontendUrl.replace(/\/$/, "")}/invitations/accept/${rawToken}`;
  const greetingName = fullName || to;

  return sendEmail({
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
