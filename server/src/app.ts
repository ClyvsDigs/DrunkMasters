import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { allowedOrigins, isProd } from "./config/env.js";
import { attachAuth, requireAuth } from "./middleware/auth.js";
import { authRouter } from "./routes/auth.routes.js";
import { adminRouter } from "./routes/admin.routes.js";
import { settingsRouter } from "./routes/settings.routes.js";
import { participantsRouter } from "./routes/participants.routes.js";
import { sessionsRouter } from "./routes/sessions.routes.js";
import { reportsRouter } from "./routes/reports.routes.js";
import { queueRouter } from "./routes/queue.routes.js";

export function createApp() {
  const app = express();

  if (isProd) {
    app.set("trust proxy", 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: isProd ? undefined : false,
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const normalized = origin.trim().replace(/\/$/, "");
        if (allowedOrigins.includes(normalized)) return callback(null, true);
        return callback(new Error("Not allowed by CORS"));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "16kb" }));
  app.use(cookieParser());
  app.use(attachAuth);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Example protected routes for private data areas (sessions/participants/settings/reports)
  app.use("/api/auth", authRouter);
  app.use("/api/admins", requireAuth, adminRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/participants", participantsRouter);
  app.use("/api/sessions/:sessionId/queue", queueRouter);
  app.use("/api/sessions", sessionsRouter);
  app.use("/api/reports", reportsRouter);

  // Error handler
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    if (res.headersSent) return;
    res.status(500).json({ error: "INTERNAL_ERROR", message: "An unexpected error occurred" });
  });

  return app;
}
