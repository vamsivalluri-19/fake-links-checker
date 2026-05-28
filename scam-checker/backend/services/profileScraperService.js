import axios from "axios";

const PROFILE_SCRAPER_URL = process.env.PROFILE_SCRAPER_URL || "http://localhost:8000";
const PROFILE_SCRAPER_TIMEOUT_MS = Number(process.env.PROFILE_SCRAPER_TIMEOUT_MS || 12000);

const normalizeNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const normalizeProfileData = (data, requestedPlatform, username) => {
  const followers = normalizeNumber(data.followers ?? data.followersCount);
  const following = normalizeNumber(data.following ?? data.followees ?? data.friendsCount);
  const posts = normalizeNumber(data.posts ?? data.mediacount ?? data.statusesCount ?? data.tweets);
  const avgLikes = normalizeNumber(data.avg_likes ?? data.avgLikes);

  return {
    username,
    source_username: data.username || "",
    platform: data.platform || requestedPlatform,
    followers,
    following,
    posts,
    avg_likes: avgLikes,
    bio: data.bio || data.biography || data.description || "",
    has_profile_pic: typeof data.has_profile_pic === "boolean" ? data.has_profile_pic : true,
    is_verified: Boolean(data.is_verified ?? data.verified ?? false),
    account_age_days: normalizeNumber(data.account_age_days, 0),
    account_age_source: data.account_age_source || "unavailable",
    account_age_confidence: data.account_age_confidence || "low",
    account_age_posts_scanned: normalizeNumber(data.account_age_posts_scanned, 0),
    note: data.note || "Profile data fetched from scraper service.",
  };
};

const buildScraperPathCandidates = (platform, username) => {
  const encodedUsername = encodeURIComponent(username);

  if (platform === "instagram") return [`/instagram/${encodedUsername}`];
  if (platform === "twitter") return [`/twitter/${encodedUsername}`];
  if (platform === "linkedin") return [`/linkedin/${encodedUsername}`];

  return [
    `/profile/${encodedUsername}`,
    `/instagram/${encodedUsername}`,
    `/twitter/${encodedUsername}`,
    `/linkedin/${encodedUsername}`,
  ];
};

export const fetchProfileFromScraper = async (platform, username, options = {}) => {
  const { forceRefresh = false } = options;
  const candidates = buildScraperPathCandidates(platform, username);
  let lastError;

  for (const path of candidates) {
    try {
      const response = await axios.get(`${PROFILE_SCRAPER_URL}${path}`, {
        timeout: PROFILE_SCRAPER_TIMEOUT_MS,
        params: forceRefresh ? { _t: Date.now() } : undefined,
        headers: forceRefresh ? { "Cache-Control": "no-cache" } : undefined,
      });

      if (!response?.data || response.data.error) {
        lastError = new Error(response?.data?.error || "Invalid scraper response");
        continue;
      }

      const normalized = normalizeProfileData(response.data, platform, username);
      if (
        normalized.source_username &&
        String(normalized.source_username).toLowerCase() !== String(username).toLowerCase()
      ) {
        throw new Error(
          `Scraper username mismatch: requested=${username}, received=${normalized.source_username}`
        );
      }

      return normalized;
    } catch (err) {
      lastError = err;
    }
  }

  if (lastError) {
    throw lastError;
  }

  return null;
};

export const getScraperDebugStatus = async () => {
  const response = await axios.get(`${PROFILE_SCRAPER_URL}/debug/session`, {
    timeout: Math.min(PROFILE_SCRAPER_TIMEOUT_MS, 8000),
  });
  return response.data;
};
