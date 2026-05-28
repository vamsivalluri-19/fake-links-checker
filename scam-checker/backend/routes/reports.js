import express from "express";
import { getReports, submitReport, exportHtmlReport } from "../controllers/reportsController.js";

const router = express.Router();

router.get("/", getReports);
router.post("/", submitReport);
router.post("/export-html", exportHtmlReport);

export default router;
