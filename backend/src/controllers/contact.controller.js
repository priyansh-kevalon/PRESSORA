import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

/**
 * POST /api/v1/contact
 * Validates and accepts a public website enquiry without SMTP email delivery.
 */
export const submitContactEnquiry = asyncHandler(async (_req, res) => {
  console.info("[CONTACT] Contact enquiry received (email delivery disabled).");

  res.status(200).json(
    new ApiResponse(
      200,
      {
        accepted: true,
        emailDeliveryStatus: "EMAIL_DELIVERY_UNAVAILABLE",
      },
      "Your enquiry has been received. Automated email delivery is unavailable in this environment."
    )
  );
});
