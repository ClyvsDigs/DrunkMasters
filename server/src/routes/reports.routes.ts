import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../lib/async-handler.js";
import { getReportSummary } from "../services/reports.service.js";

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

reportsRouter.get(
  "/summary",
  asyncHandler(async (_req, res) => {
    res.json(await getReportSummary());
  }),
);
