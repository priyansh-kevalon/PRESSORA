import env from "../config/env.js";
import { connectDB, disconnectDB } from "../config/db.js";
import PlatformAuditLog from "../models/PlatformAuditLog.js";
import PlatformSuperAdmin from "../models/PlatformSuperAdmin.js";
import User from "../models/User.js";

const run = async () => {
  const email = String(process.env.PLATFORM_ADMIN_EMAIL || process.argv[2] || "")
    .trim()
    .toLowerCase();

  if (!email) {
    throw new Error(
      "Usage: PLATFORM_ADMIN_EMAIL=<verified-account-email> npm run grant-platform-admin"
    );
  }
  if (!env.mongodbUri) {
    throw new Error("MONGODB_URI is required.");
  }

  await connectDB();
  const user = await User.findOne({
    email,
    isActive: true,
    isEmailVerified: true,
  }).select("_id email");
  if (!user) {
    throw new Error("An active, verified user account with that email was not found.");
  }

  const audit = await PlatformAuditLog.create({
    action: "platform_admin.granted",
    source: "bootstrap",
    targetType: "platform_admin",
    targetId: user._id,
    details: { email: user.email },
    status: "started",
  });
  let platformAdmin;
  try {
    platformAdmin = await PlatformSuperAdmin.findOneAndUpdate(
      { user: user._id },
      {
        $set: {
          isActive: true,
          grantedBy: null,
          revokedBy: null,
          revokedAt: null,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    audit.status = "completed";
    await audit.save();
  } catch (error) {
    audit.status = "failed";
    audit.failureReason = String(error.message || "Bootstrap failed").slice(0, 500);
    await audit.save();
    throw error;
  }

  console.log(
    `[PLATFORM ADMIN] Platform access enabled for ${user.email} (${platformAdmin._id}).`
  );
};

run()
  .catch((error) => {
    console.error("[PLATFORM ADMIN] Failed to grant platform access:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
