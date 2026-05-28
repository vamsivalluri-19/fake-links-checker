import axios from "axios";
import { extractProfileFeatures, ruleBasedScore } from "../services/featureExtractor.js";
import { fetchProfileFromScraper, getScraperDebugStatus } from "../services/profileScraperService.js";
import { getCache, setCache } from "../utils/cache.js";

const PROFILE_AI_URL = process.env.PROFILE_AI_URL || "http://localhost:8001/predict-profile";
const PROFILE_STRICT_LIVE_MODE = (process.env.PROFILE_STRICT_LIVE_MODE || "true").toLowerCase() === "true";
const PROFILE_CACHE_ENABLED = (process.env.PROFILE_CACHE_ENABLED || "true").toLowerCase() === "true";
const PROFILE_ALLOW_DEMO_PROFILES = (process.env.PROFILE_ALLOW_DEMO_PROFILES || "false").toLowerCase() === "true";
const PROFILE_SCRAPER_FAIL_FAST = (process.env.PROFILE_SCRAPER_FAIL_FAST || "true").toLowerCase() === "true";
const PROFILE_USERNAME_REGEX = /^[A-Za-z0-9._-]{2,64}$/;
const SCRAPER_READY_LOGIN_STATES = new Set(["session_loaded", "logged_in_and_session_saved", "sessionid_login"]);
const INSTAGRAM_CONTENT_PATHS = new Set(["p", "reel", "tv"]);

const sanitizeScraperDetail = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const lowered = raw.toLowerCase();
  if (lowered.includes("checkpoint required") || lowered.includes("/challenge/")) {
    return "Instagram checkpoint required. The challenge page usually will not open as a standalone link. Open Instagram in the app or a normal browser session already signed into this account, complete the verification there, then retry.";
  }

  return raw;
};

const isScraperRateLimited = (value) => {
  const raw = String(value || "").toLowerCase();
  return raw.includes("rate-limit") || raw.includes("rate limited") || raw.includes("too many requests") || raw.includes("429");
};

const isScraperTimeoutLike = (value) => {
  const raw = String(value || "").toLowerCase();
  return (
    raw.includes("timeout") ||
    raw.includes("timed out") ||
    raw.includes("econnaborted") ||
    raw.includes("etimedout") ||
    raw.includes("socket hang up") ||
    raw.includes("network error")
  );
};

const isLiveScraperReadyForPlatform = (platform, scraperStatus) => {
  if (!scraperStatus || platform !== "instagram") {
    return true;
  }

  return SCRAPER_READY_LOGIN_STATES.has(String(scraperStatus.login_status || "").toLowerCase());
};

/**
 * Parse platform + username from a raw input.
 * Accepts: full URLs or plain "username" with a platform hint.
 */
function parseProfileInput(input) {
  input = String(input || "").trim();

  const cleaned = input.split("?")[0].split("#")[0].replace(/\/+$/, "");

  try {
    const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const segments = parsed.pathname.split("/").filter(Boolean);
    const lastSegment = segments[segments.length - 1] || "";

    if (host.includes("instagram.com") && segments[0] && INSTAGRAM_CONTENT_PATHS.has(segments[0].toLowerCase())) {
      return {
        platform: "instagram",
        username: "",
        error: "Instagram post, reel, and TV URLs are not supported here. Paste a profile URL like https://www.instagram.com/username/.",
      };
    }

    if (host.includes("instagram.com") && lastSegment) {
      return { platform: "instagram", username: lastSegment };
    }

    if ((host.includes("twitter.com") || host.includes("x.com")) && lastSegment) {
      return { platform: "twitter", username: lastSegment };
    }

    if (host.includes("linkedin.com") && segments[0] === "in" && segments[1]) {
      return { platform: "linkedin", username: segments[1] };
    }
  } catch {
    // Fall through to regex and plain username handling.
  }

  // Instagram URL
  if (/instagram\.com\/(p|reel|tv)\/[^/?#]+/i.test(cleaned)) {
    return {
      platform: "instagram",
      username: "",
      error: "Instagram post, reel, and TV URLs are not supported here. Paste a profile URL like https://www.instagram.com/username/.",
    };
  }

  if (/instagram\.com\/([^/?#]+)/i.test(cleaned)) {
    const match = cleaned.match(/instagram\.com\/([^/?#]+)/i);
    return { platform: "instagram", username: match[1].replace(/\//g, "") };
  }

  // Twitter / X URL
  if (/(twitter|x)\.com\/([^/?#]+)/i.test(cleaned)) {
    const match = cleaned.match(/(twitter|x)\.com\/([^/?#]+)/i);
    return { platform: "twitter", username: match[2].replace(/\//g, "") };
  }

  // LinkedIn URL
  if (/linkedin\.com\/in\/([^/?#]+)/i.test(cleaned)) {
    const match = cleaned.match(/linkedin\.com\/in\/([^/?#]+)/i);
    return { platform: "linkedin", username: match[1].replace(/\//g, "") };
  }

  // Plain username — try to detect from prefix like @user or user
  const clean = cleaned.replace(/^@/, "");
  return { platform: "unknown", username: clean };
}

/**
 * Build demo profile data for testing.
 * In production: replace with real API calls (Instagram Graph API, Twitter API v2).
 * For now, returns realistic demo data for known accounts.
 */
function buildMockProfile(username, platform) {
  // Demo profiles for testing
  const demoProfiles = {
    "virat.kohli": {
      username: "virat.kohli",
      platform: "instagram",
      followers: 291000000,
      following: 1200,
      posts: 3500,
      avg_likes: 8500000,
      bio: "Professional Cricketer | India Captain",
      has_profile_pic: true,
      is_verified: true,
      account_age_days: 4800,
      note: "Demo profile data for testing",
    },
    "cristiano": {
      username: "cristiano",
      platform: "instagram",
      followers: 650000000,
      following: 600,
      posts: 4200,
      avg_likes: 75000000,
      bio: "Football player | 5x Ballon d'Or",
      has_profile_pic: true,
      is_verified: true,
      account_age_days: 5200,
      note: "Demo profile data for testing",
    },
    "messi": {
      username: "messi",
      platform: "instagram",
      followers: 480000000,
      following: 800,
      posts: 2100,
      avg_likes: 72000000,
      bio: "8x Ballon d'Or | Copa America Winner",
      has_profile_pic: true,
      is_verified: true,
      account_age_days: 5100,
      note: "Demo profile data for testing",
    },
  };

  // Return demo data if username matches, otherwise return realistic demo
  const normalized = username.toLowerCase().replace(/^@/, "");
  if (PROFILE_ALLOW_DEMO_PROFILES && demoProfiles[normalized]) {
    return demoProfiles[normalized];
  }

  // Fallback placeholder for unknown accounts when live scraping is unavailable.
  // Keep values deterministic to avoid presenting random numbers as facts.
  return {
    username,
    platform,
    followers: 0,
    following: 0,
    posts: 0,
    avg_likes: 0,
    bio: "",
    has_profile_pic: false,
    is_verified: false,
    account_age_days: 0,
    account_age_source: "unavailable",
    account_age_confidence: "low",
    account_age_posts_scanned: 0,
    note: "Live profile metrics unavailable. Configure and verify scraper-service credentials for accurate values.",
  };
}

export const analyzeProfile = async (req, res) => {
  try {
    const { profile_url, force_refresh } = req.body || {};
    if (typeof profile_url !== "string" || profile_url.trim().length === 0) {
      return res.status(400).json({ error: "profile_url is required" });
    }

    const normalizedInput = profile_url.trim();

    const { platform, username, error: parseError } = parseProfileInput(normalizedInput);
    if (parseError) {
      return res.status(400).json({
        error: parseError,
        code: "UNSUPPORTED_PROFILE_URL",
      });
    }
    console.log("Extracted username:", username);
    if (!username) {
      return res.status(400).json({ error: "Could not parse username from input" });
    }

    if (platform === "unknown") {
      try {
        const asUrl = /^https?:\/\//i.test(normalizedInput) ? normalizedInput : `https://${normalizedInput}`;
        const parsed = new URL(asUrl);
        if (parsed.hostname && parsed.hostname.includes(".")) {
          return res.status(400).json({ error: "Unsupported profile URL. Use Instagram, X/Twitter, or LinkedIn." });
        }
      } catch {
        // Keep validating as plain username input when URL parsing fails.
      }
    }

    if (!PROFILE_USERNAME_REGEX.test(username)) {
      return res.status(400).json({ error: "Invalid profile username format" });
    }

    const cacheKey = `profile:${platform}:${username}`;
    const useCache = PROFILE_CACHE_ENABLED && !force_refresh;
    if (useCache) {
      const cached = getCache(cacheKey);
      if (cached) return res.json({ ...cached, cached: true });
    }

    // Try live profile data from scraper service first.
    let profileData = null;
    let profileDataSource = "mock";
    let scraperErrorMessage = "";
    let scraperStatus = null;

    const shouldCheckScraperReadiness = platform === "instagram" && (PROFILE_STRICT_LIVE_MODE || PROFILE_SCRAPER_FAIL_FAST);
    if (shouldCheckScraperReadiness) {
      try {
        scraperStatus = await getScraperDebugStatus();
      } catch (debugErr) {
        const detail = debugErr?.response?.data?.detail || debugErr?.message || "Could not reach scraper diagnostics";
        if (PROFILE_STRICT_LIVE_MODE) {
          return res.status(503).json({
            error: "Live profile data is unavailable right now. Please retry in a moment.",
            code: "LIVE_PROFILE_UNAVAILABLE",
            detail,
          });
        }
      }

      if (scraperStatus && !isLiveScraperReadyForPlatform(platform, scraperStatus)) {
        const detail = sanitizeScraperDetail(scraperStatus.last_login_error || "Instagram scraper auth is not ready.");
        if (PROFILE_STRICT_LIVE_MODE || PROFILE_SCRAPER_FAIL_FAST) {
          return res.status(503).json({
            error: "Live profile data is unavailable right now. Please retry in a moment.",
            code: "SCRAPER_AUTH_REQUIRED",
            detail,
            login_status: scraperStatus.login_status || "unknown",
          });
        }
      }
    }

    try {
      profileData = await fetchProfileFromScraper(platform, username, {
        forceRefresh: Boolean(force_refresh),
      });
      if (profileData) {
        profileDataSource = "scraper";
      }
    } catch (scraperErr) {
      scraperErrorMessage = sanitizeScraperDetail(scraperErr?.response?.data?.detail || scraperErr?.message || "Unknown scraper error");
      console.warn("Profile scraper unavailable, using demo profile data:", scraperErr.message);
    }

    if (!profileData && PROFILE_STRICT_LIVE_MODE) {
      const rateLimited = isScraperRateLimited(scraperErrorMessage);
      const timeoutLike = isScraperTimeoutLike(scraperErrorMessage);
      if (rateLimited || timeoutLike) {
        profileData = buildMockProfile(username, platform);
        profileData.note =
          rateLimited
            ? "Live scraper is temporarily rate-limited by Instagram. Returning fallback profile metrics until cooldown completes."
            : "Live scraper timed out while fetching profile metrics. Returning fallback profile metrics for now.";
      }
    }

    if (!profileData && PROFILE_STRICT_LIVE_MODE) {
      return res.status(503).json({
        error: "Live profile data is unavailable right now. Please retry in a moment.",
        code: "LIVE_PROFILE_UNAVAILABLE",
        detail: scraperErrorMessage || "Could not fetch live profile metrics.",
      });
    }

    // Use demo profile data if live data unavailable
    if (!profileData) {
      profileData = buildMockProfile(username, platform);
    }

    // Extract features + run rule-based scoring
    const features = extractProfileFeatures(profileData);
    const { rule_score, reasons, positives } = ruleBasedScore(features);
    const builtInReasons = [];
    if (features.follower_ratio < 0.5) builtInReasons.push("Low follower-to-following ratio");
    if (features.engagement_rate < 0.01) builtInReasons.push("Low engagement rate");
    if (features.bio_scam_score > 0) builtInReasons.push("Suspicious bio keywords detected");

    const fallbackScore = Math.min(
      100,
      Math.round(
        (features.follower_ratio < 0.5 ? 30 : 0) +
          (features.engagement_rate < 0.01 ? 30 : 0) +
          (features.bio_scam_score > 0 ? 40 : 0)
      )
    );
    const accountAgeKnown = String(profileData.account_age_source || "").toLowerCase() !== "unavailable";

    const fallbackResult = {
      score: fallbackScore,
      label: fallbackScore > 60 ? "fake" : fallbackScore >= 31 ? "suspicious" : "real",
      summary:
        fallbackScore > 60
          ? "Multiple profile signals indicate likely fake or scam behavior."
          : fallbackScore >= 31
          ? "This profile has mixed trust signals and needs manual verification."
          : "This profile appears mostly authentic based on available signals.",
      factors: {
        engagement: {
          status: features.engagement_rate > 0.03 ? "good" : features.engagement_rate >= 0.01 ? "warning" : "bad",
          value: `${(features.engagement_rate * 100).toFixed(2)}%`,
          detail: "Engagement compared to follower count.",
        },
        follower_ratio: {
          status: features.follower_ratio > 1 ? "good" : features.follower_ratio >= 0.5 ? "warning" : "bad",
          value: features.follower_ratio.toFixed(2),
          detail: "Followers divided by following.",
        },
        bio_analysis: {
          status: features.bio_scam_score === 0 ? "good" : features.bio_scam_score === 1 ? "warning" : "bad",
          value: features.bio_scam_score === 0 ? "Clean" : "Risk keywords found",
          detail: `Scam-keyword hits: ${features.bio_scam_score}`,
        },
        account_age: {
          status: accountAgeKnown
            ? features.account_age_days > 365
              ? "good"
              : features.account_age_days >= 90
              ? "warning"
              : "bad"
            : "warning",
          value: accountAgeKnown ? `${features.account_age_days} days` : "Unknown",
          detail: accountAgeKnown
            ? "Newer accounts have higher fraud risk."
            : "Account age is unavailable from current data source.",
        },
        posting_activity: {
          status: features.posts > 50 ? "good" : features.posts >= 10 ? "warning" : "bad",
          value: `${features.posts} posts`,
          detail: "Low content volume can indicate disposable profiles.",
        },
      },
      risk_indicators: [...new Set([...reasons, ...builtInReasons])],
      positive_indicators: positives,
      verdict:
        fallbackScore > 60
          ? "High-risk profile pattern detected. Avoid financial transactions and verify identity through trusted channels."
          : fallbackScore >= 31
          ? "Some warning signals are present. Verify account authenticity before acting on messages or offers."
          : "No major fraud patterns detected from current profile signals.",
      reasons: [...new Set([...reasons, ...builtInReasons])],
      analysis_mode: "fallback-rules",
    };

    let aiResult = fallbackResult;

    try {
      const aiRes = await axios.post(
        PROFILE_AI_URL,
        {
          username,
          platform,
          profile: profileData,
          features,
        },
        { timeout: 12000 }
      );

      const modelData = aiRes.data || {};
      const modelScoreRaw = Number(modelData.score);
      const modelScore = Number.isFinite(modelScoreRaw)
        ? Math.max(0, Math.min(100, modelScoreRaw <= 1 ? Math.round(modelScoreRaw * 100) : Math.round(modelScoreRaw)))
        : fallbackResult.score;

      const normalizedLabel =
        modelData.label || (modelScore > 60 ? "fake" : modelScore >= 31 ? "suspicious" : "real");

      aiResult = {
        ...fallbackResult,
        ...modelData,
        score: modelScore,
        label: String(normalizedLabel).toLowerCase(),
        reasons:
          Array.isArray(modelData.reasons) && modelData.reasons.length > 0
            ? modelData.reasons
            : fallbackResult.reasons,
        analysis_mode: "ai-service",
      };
    } catch (aiErr) {
      console.warn("Profile AI service unavailable, using fallback rules:", aiErr.message);
    }

    // Merge AI result with rule-based signals for richer output
    const profileDataSourceLabel =
      profileDataSource === "scraper"
        ? /public profile page fallback/i.test(String(profileData.note || ""))
          ? "public-fallback"
          : "live-scraper"
        : "placeholder-fallback";

    const result = {
      ...aiResult,
      username,
      platform,
      profile_data_source: profileDataSourceLabel,
      profile: {
        followers: profileData.followers,
        following: profileData.following,
        posts: profileData.posts,
        avg_likes: profileData.avg_likes,
        bio: profileData.bio,
        has_profile_pic: profileData.has_profile_pic,
        is_verified: profileData.is_verified,
        account_age_days:
          String(profileData.account_age_source || "").toLowerCase() === "unavailable"
            ? null
            : profileData.account_age_days,
        account_age_source: profileData.account_age_source || "unavailable",
        account_age_confidence: profileData.account_age_confidence || "low",
        account_age_posts_scanned: Number(profileData.account_age_posts_scanned || 0),
      },
      features,
      rule_score,
      analyzedAt: new Date().toISOString(),
      data_note:
        profileDataSource === "scraper"
          ? aiResult.analysis_mode === "ai-service"
            ? profileData.note
            : `${profileData.note} Running in fallback rules mode because AI service is unavailable.`
          : aiResult.analysis_mode === "ai-service"
          ? `Live scraper unavailable (${scraperErrorMessage || "unknown reason"}). Configure INSTAGRAM_USERNAME and INSTAGRAM_PASSWORD in scraper-service/.env and check /api/profile/debug-scraper.`
          : `Live scraper unavailable (${scraperErrorMessage || "unknown reason"}). Using fallback analysis rules with placeholder profile metrics.`,
    };

    if (PROFILE_CACHE_ENABLED) {
      setCache(cacheKey, result, 3600); // 1hr cache for profiles
    }
    res.json(result);
  } catch (err) {
    console.error("Profile analyze error:", err.message);
    res.status(500).json({ error: err.message });
  }
};

export const getProfileScraperDebug = async (req, res) => {
  try {
    const status = await getScraperDebugStatus();
    return res.json({
      ...status,
      last_login_error: sanitizeScraperDetail(status?.last_login_error || ""),
    });
  } catch (err) {
    return res.status(503).json({
      status: "unavailable",
      error: "Could not reach scraper diagnostics endpoint",
      detail: sanitizeScraperDetail(err.message),
    });
  }
};

export const getProfileLiveReadiness = async (req, res) => {
  try {
    const scraperStatus = await getScraperDebugStatus();
    const loginStatus = String(scraperStatus?.login_status || "unknown").toLowerCase();
    const ready = isLiveScraperReadyForPlatform("instagram", scraperStatus);
    const sanitizedScraperStatus = {
      ...scraperStatus,
      last_login_error: sanitizeScraperDetail(scraperStatus?.last_login_error || ""),
    };

    return res.json({
      ready,
      platform: "instagram",
      login_status: loginStatus,
      reason: ready
        ? "Scraper authentication is ready for live profile metrics."
        : sanitizedScraperStatus.last_login_error || "Scraper authentication is not ready.",
      scraper: sanitizedScraperStatus,
    });
  } catch (err) {
    return res.status(503).json({
      ready: false,
      platform: "instagram",
      error: "Could not reach scraper diagnostics endpoint",
      detail: sanitizeScraperDetail(err.message),
    });
  }
};
