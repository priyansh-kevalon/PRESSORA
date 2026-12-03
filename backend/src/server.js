import env from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import createApp from "./app.js";
import {
  startRssScheduler,
  stopRssScheduler,
} from "./services/news/rssSchedulerService.js";
import {
  startVerificationJobRunner,
  stopVerificationJobRunner,
} from "./services/verification/verificationJobRunnerService.js";

let server;

const startServer = async () => {
  await connectDB();

  const app = createApp();
  startRssScheduler();
  startVerificationJobRunner();

  server = app.listen(env.port, () => {
    console.log(
      `[SERVER] PRESSORA backend running in ${env.nodeEnv} mode on http://localhost:${env.port}`
    );
  });
};

const shutdown = async (signal) => {
  console.log(`\n[SERVER] ${signal} received. Shutting down gracefully...`);

  stopRssScheduler();
  stopVerificationJobRunner();

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await disconnectDB();
  process.exit(0);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("[SERVER] Unhandled Promise Rejection:", reason);
  shutdown("unhandledRejection");
});

startServer().catch((error) => {
  console.error("[SERVER] Failed to start server:", error);
  process.exit(1);
});
