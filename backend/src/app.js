import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import morgan from "morgan";
import env from "./config/env.js";
import apiRoutes from "./routes/index.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import organizationRoutes from "./routes/organizationRoutes.js";
import scopedAssignmentRoutes from "./routes/scopedAssignmentRoutes.js";
import invitationRoutes from "./routes/invitationRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import newspaperRoutes from "./routes/newspaperRoutes.js";
import editionRoutes from "./routes/editionRoutes.js";
import newspaperPageRoutes from "./routes/newspaperPageRoutes.js";
import newspaperTemplateRoutes from "./routes/newspaperTemplateRoutes.js";
import mediaRoutes from "./routes/mediaRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import newsSourceRoutes from "./routes/newsSourceRoutes.js";
import collectedNewsRoutes from "./routes/collectedNewsRoutes.js";
import newsImportRoutes from "./routes/newsImportRoutes.js";
import scraperRoutes from "./routes/scraperRoutes.js";
import verificationRoutes from "./routes/verificationRoutes.js";
import articleRoutes from "./routes/articleRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import metaRoutes from "./routes/metaRoutes.js";
import platformSuperAdminRoutes from "./routes/platformSuperAdminRoutes.js";
import advertisingRoutes from "./routes/advertisingRoutes.js";
import collectionWorkspaceRoutes from "./routes/collectionWorkspaceRoutes.js";
import auditHistoryRoutes from "./routes/auditHistoryRoutes.js";
import drawOperationsRoutes from "./routes/drawOperationsRoutes.js";
import audienceRoutes from "./routes/audienceRoutes.js";
import notFound from "./middlewares/notFound.js";
import errorHandler from "./middlewares/errorHandler.js";

const createApp = () => {
  const app = express();

  if (env.trustProxy !== false) {
    app.set("trust proxy", env.trustProxy);
  }

  const normalizeOrigin = (value = "") => String(value).trim().replace(/\/+$/, "");
  const allowedOrigins = Array.from(
    new Set(
      [env.clientOrigin, env.frontendUrl]
        .join(",")
        .split(",")
        .map((origin) => normalizeOrigin(origin))
        .filter(Boolean)
    )
  );

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }

        const normalizedOrigin = normalizeOrigin(origin);
        if (allowedOrigins.includes(normalizedOrigin)) {
          return callback(null, true);
        }

        return callback(new Error(`Origin ${origin} is not allowed by CORS`));
      },
      credentials: true,
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-CSRF-Token",
        "X-Organization-Id",
      ],
    })
  );

  app.use(morgan(env.isProduction ? "combined" : "dev"));
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      service: "PRESSORA Backend",
      apiBase: env.apiPrefix,
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use(
    "/api/organizations/:organizationId/scoped-assignments",
    scopedAssignmentRoutes
  );
  app.use("/api/organizations", organizationRoutes);
  app.use("/api/invitations", invitationRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/newspapers", newspaperRoutes);
  app.use("/api/editions", editionRoutes);
  app.use("/api/editions/:editionId/pages", newspaperPageRoutes);
  app.use("/api/templates", newspaperTemplateRoutes);
  app.use("/api/media", mediaRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/news-sources", newsSourceRoutes);
  app.use("/api/collected-news", collectedNewsRoutes);
  app.use("/api/news-import", newsImportRoutes);
  app.use("/api/scraper", scraperRoutes);
  app.use("/api/verification", verificationRoutes);
  app.use("/api/articles", articleRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/meta", metaRoutes);
  app.use("/api/platform/super-admin", platformSuperAdminRoutes);
  app.use("/api/advertising", advertisingRoutes);
  app.use("/api/collection", collectionWorkspaceRoutes);
  app.use("/api/audit", auditHistoryRoutes);
  app.use("/api/draw", drawOperationsRoutes);
  app.use("/api/audience", audienceRoutes);
  app.use(env.apiPrefix, apiRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
};

export default createApp;

