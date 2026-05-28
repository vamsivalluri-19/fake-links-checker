import mongoose from "mongoose";

const scanSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
    },
    domain: {
      type: String,
      required: true,
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
    },
    score: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    summary: {
      type: String,
      default: "",
      trim: true,
    },
    factors: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    risk_indicators: {
      type: [String],
      default: [],
    },
    positive_indicators: {
      type: [String],
      default: [],
    },
    verdict: {
      type: String,
      default: "",
      trim: true,
    },
    analysis_mode: {
      type: String,
      default: "local-rules",
      trim: true,
    },
    analyzedAt: {
      type: Date,
      default: Date.now,
    },
    analyzeCount: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("Scan", scanSchema);
