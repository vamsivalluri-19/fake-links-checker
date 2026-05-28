import mongoose from "mongoose";

let hasSuccessfulConnection = false;

export const connectDatabase = async () => {
  const mongoUri = String(process.env.MONGODB_URI || "").trim();

  if (!mongoUri) {
    console.warn("[DB] MONGODB_URI not set. Running in in-memory fallback mode.");
    hasSuccessfulConnection = false;
    return false;
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });

    hasSuccessfulConnection = true;
    console.log("[DB] MongoDB connected.");
    return true;
  } catch (err) {
    hasSuccessfulConnection = false;
    console.warn(`[DB] MongoDB connection failed: ${err.message}`);
    console.warn("[DB] Continuing with in-memory fallback mode.");
    return false;
  }
};

export const isDatabaseConnected = () => {
  return hasSuccessfulConnection && mongoose.connection.readyState === 1;
};
