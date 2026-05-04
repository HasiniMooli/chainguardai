/**
 * routes/reportRoutes.js — SMAEMS Report API Routes
 */

import { Router } from "express";
import {
  createReport,
  getReport,
  verifyReport,
  listReports,
} from "../controllers/reportController.js";

const router = Router();

// POST /report/create   — create a new report + version + blockchain hash
router.post("/create", createReport);

// POST /report/verify   — verify a report against DB + blockchain
router.post("/verify", verifyReport);

// GET  /report/list     — list all reports (summary)
router.get("/list", listReports);

// GET  /report/:id      — get a single report with all versions
router.get("/:id", getReport);

export default router;