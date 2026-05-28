import express from "express";
import { analyzeWebsite, getCachedResult, getScanHistory } from "../controllers/analyzeController.js";

const router = express.Router();

router.post("/", analyzeWebsite);
router.get("/history", getScanHistory);
router.get("/:domain", getCachedResult);

export default router;
