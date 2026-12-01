import env from "../config/env.js";
import { connectDB, disconnectDB } from "../config/db.js";
import User, { USER_ROLES } from "../models/User.js";

/**
 * Secure administrative CLI bootstrap for creating or promoting an Admin account.
 * Usage:
 *   ADMIN_EMAIL=admin@domain.com ADMIN_PASSWORD=StrongPassword1! ADMIN_NAME="Chief Admin" npm run create-admin
 */
const run = async () => {
  const email = (process.env.ADMIN_EMAIL || process.argv[2] || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || process.argv[3] || "";
  const fullName = (process.env.ADMIN_NAME || process.argv[4] || "PRESSORA Administrator").trim();

  if (!email || !password) {
    console.error(
      "Usage: ADMIN_EMAIL=<email> ADMIN_PASSWORD=<password> [ADMIN_NAME=<name>] npm run create-admin"
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("ADMIN_PASSWORD must be at least 8 characters.");
    process.exit(1);
  }

  if (!env.mongodbUri) {
    console.error("MONGODB_URI is required.");
    process.exit(1);
  }

  await connectDB();

  let user = await User.findOne({ email });
  if (user) {
    user.role = USER_ROLES.ADMIN;
    user.isEmailVerified = true;
    user.emailVerifiedAt = user.emailVerifiedAt || new Date();
    user.passwordHash = password;
    await user.save();
    console.log(`[ADMIN] Updated existing account (${email}) as Admin.`);
  } else {
    user = await User.create({
      fullName,
      email,
      passwordHash: password,
      role: USER_ROLES.ADMIN,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    });
    console.log(`[ADMIN] Created new Admin account (${email}).`);
  }

  await disconnectDB();
  process.exit(0);
};

run().catch(async (error) => {
  console.error("[ADMIN] Failed to create admin account:", error.message);
  await disconnectDB();
  process.exit(1);
});
