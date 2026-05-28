/**
 * Extract numeric/boolean signals from a raw profile object.
 * Works for Instagram and Twitter/X shapes.
 */
export const extractProfileFeatures = (profile) => {
  const followers = profile.followers || 0;
  const following = profile.following || 0;
  const posts     = profile.posts     || 0;
  const likes     = profile.avg_likes || 0;
  const bio       = (profile.bio || "").toLowerCase();
  const username  = (profile.username || "").toLowerCase();

  const SCAM_WORDS = [
    "dm", "crypto", "earn money", "free", "offer", "investment",
    "profit", "giveaway", "click link", "make money", "signal",
    "forex", "binary", "nft drop", "airdrop",
  ];

  const BIO_SCORE = SCAM_WORDS.reduce(
    (acc, w) => acc + (bio.includes(w) ? 1 : 0), 0
  );

  // Suspicious username patterns: lots of numbers, underscores
  const USERNAME_NUMBERS = (username.match(/\d/g) || []).length;
  const USERNAME_UNDERSCORES = (username.match(/_/g) || []).length;

  return {
    followers,
    following,
    posts,
    follower_ratio: followers / (following + 1),
    engagement_rate: likes / (followers + 1),
    bio_scam_score: BIO_SCORE,
    username_number_count: USERNAME_NUMBERS,
    username_underscore_count: USERNAME_UNDERSCORES,
    has_profile_pic: profile.has_profile_pic ? 1 : 0,
    is_verified: profile.is_verified ? 1 : 0,
    account_age_days: profile.account_age_days || 0,
  };
};

/**
 * Rule-based fake score (0–100).
 * Used alongside AI scoring for explainability.
 */
export const ruleBasedScore = (features) => {
  let score = 0;
  const reasons = [];
  const positives = [];

  // Low follower/following ratio — following far more than followers
  if (features.follower_ratio < 0.1) {
    score += 25;
    reasons.push("Following far more accounts than followers (bot pattern)");
  } else if (features.follower_ratio < 0.5) {
    score += 10;
    reasons.push("Low follower-to-following ratio");
  }

  // Very low engagement despite many followers
  if (features.engagement_rate < 0.005 && features.followers > 1000) {
    score += 25;
    reasons.push("Suspiciously low engagement rate for follower count");
  }

  // Scam keywords in bio
  if (features.bio_scam_score >= 2) {
    score += 25;
    reasons.push("Multiple scam-related keywords in bio");
  } else if (features.bio_scam_score === 1) {
    score += 10;
    reasons.push("Scam-related keyword detected in bio");
  }

  // Very few posts
  if (features.posts < 5) {
    score += 10;
    reasons.push("Very few posts — likely a new or inactive account");
  }

  // No profile picture
  if (!features.has_profile_pic) {
    score += 10;
    reasons.push("No profile picture set");
  }

  // Very new account
  if (features.account_age_days > 0 && features.account_age_days < 30) {
    score += 15;
    reasons.push("Account is less than 30 days old");
  }

  // Suspicious username
  if (features.username_number_count > 4) {
    score += 10;
    reasons.push("Username contains many numbers (bot pattern)");
  }

  // Positives
  if (features.is_verified) {
    score = Math.max(0, score - 20);
    positives.push("Account is verified by the platform");
  }
  if (features.follower_ratio > 2) {
    positives.push("Healthy follower-to-following ratio");
  }
  if (features.engagement_rate > 0.03) {
    positives.push("Good engagement rate relative to followers");
  }
  if (features.posts > 50) {
    positives.push("Active posting history");
  }
  if (features.account_age_days > 365) {
    positives.push("Account has been active for over a year");
  }

  return {
    rule_score: Math.min(100, score),
    reasons,
    positives,
  };
};
