import express from "express";
import { analyzeProfile, getProfileLiveReadiness, getProfileScraperDebug } from "../controllers/profileController.js";

const router = express.Router();

// POST /api/profile/analyze
router.post("/analyze", analyzeProfile);
router.get("/debug-scraper", getProfileScraperDebug);
router.get("/live-readiness", getProfileLiveReadiness);

export default router;
