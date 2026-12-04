import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import env from "../config/env.js";
import { sendEmail } from "../services/emailService.js";

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const isSmtpConfigured = () =>
  Boolean(env.smtp.host && env.smtp.user && env.smtp.password && env.smtp.from);

/**
 * POST /api/v1/contact
 * Accepts a public website enquiry. Sends notification email when SMTP is configured.
 */
export const submitContactEnquiry = asyncHandler(async (req, res) => {
  const {
    enquiryType,
    fullName,
    email,
    organization,
    subject,
    teamSize,
    languagesCount,
    message,
  } = req.body;

  const normalizedSubject =
    String(subject || "").trim() ||
    (enquiryType === "business" ? "Business enquiry" : "General enquiry");

  const recipient = env.smtp.from || env.smtp.user;
  const emailConfigured = isSmtpConfigured();

  if (emailConfigured && recipient) {
    const safe = {
      fullName: escapeHtml(fullName),
      email: escapeHtml(email),
      organization: escapeHtml(organization || "Not provided"),
      enquiryType: escapeHtml(enquiryType),
      subject: escapeHtml(normalizedSubject),
      teamSize: escapeHtml(teamSize || "Not provided"),
      languagesCount: escapeHtml(languagesCount || "Not provided"),
      message: escapeHtml(message).replace(/\n/g, "<br />"),
    };

    await sendEmail({
      to: recipient,
      subject: `[PRESSORA Contact] ${normalizedSubject}`,
      text: [
        `Type: ${enquiryType}`,
        `Name: ${fullName}`,
        `Email: ${email}`,
        `Organization: ${organization || "Not provided"}`,
        `Subject: ${normalizedSubject}`,
        `Team size: ${teamSize || "Not provided"}`,
        `Languages: ${languagesCount || "Not provided"}`,
        "",
        message,
      ].join("\n"),
      html: `
        <h2>New PRESSORA contact enquiry</h2>
        <p><strong>Type:</strong> ${safe.enquiryType}</p>
        <p><strong>Name:</strong> ${safe.fullName}</p>
        <p><strong>Email:</strong> ${safe.email}</p>
        <p><strong>Organization:</strong> ${safe.organization}</p>
        <p><strong>Subject:</strong> ${safe.subject}</p>
        <p><strong>Team size:</strong> ${safe.teamSize}</p>
        <p><strong>Languages:</strong> ${safe.languagesCount}</p>
        <p><strong>Message:</strong><br />${safe.message}</p>
      `,
    });
  } else {
    console.info("[CONTACT] Contact enquiry received (SMTP not configured; email delivery skipped).");
  }

  res.status(200).json(
    new ApiResponse(
      200,
      { accepted: true },
      emailConfigured
        ? "Your enquiry has been submitted successfully."
        : "Your enquiry has been received. Email delivery is not configured in this environment."
    )
  );
});
