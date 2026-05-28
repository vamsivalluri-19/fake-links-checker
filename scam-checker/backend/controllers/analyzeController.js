import { extractDomain, isValidUrl } from "../utils/url.js";
import { getCache, setCache } from "../utils/cache.js";
import { isDomainTrusted, isDomainMediumTrust } from "../utils/trustedDomains.js";
import Scan from "../models/Scan.js";
import { isDatabaseConnected } from "../utils/database.js";
import dns from "node:dns/promises";

const SUSPICIOUS_TLDS = new Set(["xyz", "top", "click", "zip", "gq", "tk", "work"]);
const SUSPICIOUS_KEYWORDS = [
  "free",
  "gift",
  "bonus",
  "win",
  "prize",
  "crypto",
  "airdrop",
  "login",
  "verify",
  "secure",
  "wallet",
  "support",
];

const fallbackScanHistory = [];

const GEO_LOOKUP_TIMEOUT_MS = 5000;

const withTimeout = async (promise, timeoutMs, timeoutMessage) => {
  let timeoutHandle;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timeoutHandle);
  }
};

const getNetworkIntel = async (domain) => {
  try {
    const lookupResult = await dns.lookup(domain, { family: 4 });
    const ip = lookupResult?.address;
    if (!ip) return null;

    const response = await withTimeout(
      fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,message,country,regionName,city,lat,lon,timezone,isp,org`),
      GEO_LOOKUP_TIMEOUT_MS,
      "Geo lookup timed out"
    );

    if (!response.ok) {
      return {
        ip,
        location_label: "Location unavailable",
        location_status: "warning",
        detail: "Could not fetch geolocation metadata.",
      };
    }

    const geo = await response.json();
    if (geo?.status !== "success") {
      return {
        ip,
        location_label: "Location unavailable",
        location_status: "warning",
        detail: geo?.message ? `Geo provider response: ${geo.message}` : "Could not fetch geolocation metadata.",
      };
    }

    const city = geo.city || "Unknown city";
    const region = geo.regionName || "Unknown region";
    const country = geo.country || "Unknown country";
    const lat = Number(geo.lat);
    const lon = Number(geo.lon);
    const hasCoordinates = Number.isFinite(lat) && Number.isFinite(lon);

    const locationLabel = `${city}, ${region}, ${country}`;
    const mapUrl = hasCoordinates
      ? `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationLabel)}`;

    return {
      ip,
      city,
      region,
      country,
      latitude: hasCoordinates ? lat : null,
      longitude: hasCoordinates ? lon : null,
      timezone: geo.timezone || "",
      isp: geo.isp || "",
      org: geo.org || "",
      location_label: locationLabel,
      location_status: "good",
      map_url: mapUrl,
      detail: hasCoordinates ? `Approximate location resolved from IP (${lat}, ${lon}).` : "Approximate location resolved from IP.",
    };
  } catch {
    return null;
  }
};

const scoreToLabel = (score) => {
  if (score >= 90) return "trusted";
  if (score >= 70) return "likely_safe";
  if (score >= 40) return "suspicious";
  return "dangerous";
};

const localAnalyzeWebsite = (url, domain) => {
  let score = 55;
  const risk_indicators = [];
  const positive_indicators = [];

  const isHttps = url.startsWith("https://");
  const parts = domain.split(".");
  const tld = parts[parts.length - 1] || "";

  const hasIpDomain = /^\d{1,3}(\.\d{1,3}){3}$/.test(domain);
  const hasAtSymbol = url.includes("@");
  const hasManyHyphens = (domain.match(/-/g) || []).length >= 2;
  const hasPunycode = domain.includes("xn--");
  const hasLongUrl = url.length > 90;
  const matchedKeywords = SUSPICIOUS_KEYWORDS.filter((kw) => domain.includes(kw) || url.includes(kw));
  const hasSuspiciousPatternSignals =
    hasIpDomain ||
    hasAtSymbol ||
    hasManyHyphens ||
    hasPunycode ||
    hasLongUrl ||
    (matchedKeywords.length > 0 && !isDomainTrusted(domain));

  // TRUSTED DOMAIN BOOST (Major improvement)
  if (isDomainTrusted(domain)) {
    score += 45;
    positive_indicators.push("✅ Verified high-trust platform (Instagram, Facebook, LinkedIn, etc.)");
  } else if (isDomainMediumTrust(domain)) {
    score += 25;
    positive_indicators.push("✅ Established community platform");
  }

  if (isHttps) {
    score += 10;
    positive_indicators.push("Uses HTTPS encryption");
  } else {
    score -= 20;
    risk_indicators.push("Uses HTTP instead of HTTPS");
  }

  if (SUSPICIOUS_TLDS.has(tld)) {
    score -= 20;
    risk_indicators.push(`Uses higher-risk top-level domain .${tld}`);
  }

  if (hasIpDomain) {
    score -= 25;
    risk_indicators.push("Domain is a raw IP address");
  }

  if (hasAtSymbol) {
    score -= 15;
    risk_indicators.push("URL contains @ symbol, common in deceptive links");
  }

  if (hasManyHyphens) {
    score -= 10;
    risk_indicators.push("Domain contains multiple hyphens");
  }

  if (hasPunycode) {
    score -= 20;
    risk_indicators.push("Domain uses punycode, possible lookalike risk");
  }

  if (hasLongUrl) {
    score -= 8;
    risk_indicators.push("Very long URL path can hide malicious intent");
  }

  // SMARTER Suspicious Keywords Logic - only flag on untrusted domains
  if (matchedKeywords.length > 0 && !isDomainTrusted(domain)) {
    score -= Math.min(30, matchedKeywords.length * 10);
    risk_indicators.push(`Suspicious terms: ${matchedKeywords.join(", ")}`);
  } else if (matchedKeywords.length > 0 && isDomainTrusted(domain)) {
    positive_indicators.push(`Keywords like "${matchedKeywords[0]}" are normal on verified platforms`);
  }

  score = Math.max(0, Math.min(100, score));
  const label = scoreToLabel(score);

  const sslStatus = isHttps ? "good" : "bad";
  const patternStatus = hasSuspiciousPatternSignals ? (hasIpDomain || hasAtSymbol || hasPunycode ? "bad" : "warning") : "good";
  const tldStatus = SUSPICIOUS_TLDS.has(tld) ? "warning" : "good";
  const reputationValue = isDomainTrusted(domain) ? "Verified Platform" : score >= 70 ? "Safe" : score < 40 ? "Risky" : "Unknown";
  const reputationStatus = isDomainTrusted(domain) ? "good" : score >= 70 ? "warning" : score < 40 ? "bad" : "warning";

  return {
    score,
    label,
    summary:
      label === "trusted"
        ? "✅ Verified platform. Safe to visit."
        : label === "likely_safe"
        ? "✅ Appears safe based on analysis."
        : label === "suspicious"
        ? "⚠️ Mixed signals. Be cautious."
        : "🚨 Shows scam-like patterns. Avoid.",
    factors: {
      ssl: {
        status: sslStatus,
        value: isHttps ? "HTTPS" : "HTTP",
        detail: isHttps ? "Encrypted connection detected." : "No transport encryption detected.",
      },
      domain_age: {
        status: "warning",
        value: "Unknown",
        detail: "Domain age requires WHOIS data, not available in local mode.",
      },
      url_pattern: {
        status: patternStatus,
        value: patternStatus === "good" ? "Clean" : patternStatus === "warning" ? "Suspicious" : "Very suspicious",
        detail: hasSuspiciousPatternSignals
          ? "Pattern includes common phishing traits."
          : "No strong phishing pattern detected.",
      },
      reputation: {
        status: reputationStatus,
        value: reputationValue,
        detail: isDomainTrusted(domain)
          ? "Matches internal trusted-domain allowlist."
          : "No external reputation lookup configured in local mode.",
      },
      hosting: {
        status: tldStatus,
        value: `TLD: .${tld || "unknown"}`,
        detail: SUSPICIOUS_TLDS.has(tld) ? "TLD is statistically abused in scams." : "No obvious TLD-based red flags.",
      },
    },
    risk_indicators,
    positive_indicators,
    verdict:
      `Automated local analysis classified this URL as ${label}. ` +
      "For high-stakes actions (payments, credentials, downloads), verify the domain manually before proceeding.",
    analysis_mode: "local-rules",
  };
};

const toScanDto = (scan) => ({
  id: String(scan._id || scan.id),
  url: scan.url,
  domain: scan.domain,
  score: scan.score,
  label: scan.label,
  summary: scan.summary || "",
  factors: scan.factors || {},
  risk_indicators: scan.risk_indicators || [],
  positive_indicators: scan.positive_indicators || [],
  verdict: scan.verdict || "",
  analysis_mode: scan.analysis_mode || "local-rules",
  analyzedAt: scan.analyzedAt,
  analyzeCount: Number(scan.analyzeCount || 1),
});

const persistScanResult = async (result) => {
  if (isDatabaseConnected()) {
    await Scan.findOneAndUpdate(
      { domain: result.domain },
      {
        $set: {
          url: result.url,
          domain: result.domain,
          score: result.score,
          label: result.label,
          summary: result.summary,
          factors: result.factors,
          risk_indicators: result.risk_indicators,
          positive_indicators: result.positive_indicators,
          verdict: result.verdict,
          analysis_mode: result.analysis_mode,
          analyzedAt: new Date(result.analyzedAt),
        },
        $inc: { analyzeCount: 1 },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      }
    );
    return;
  }

  const existingIndex = fallbackScanHistory.findIndex((item) => item.domain === result.domain);
  const previousAnalyzeCount = existingIndex >= 0 ? Number(fallbackScanHistory[existingIndex].analyzeCount || 1) : 0;

  const item = {
    id: String(Date.now()),
    ...result,
    analyzeCount: previousAnalyzeCount + 1,
  };

  if (existingIndex >= 0) {
    fallbackScanHistory.splice(existingIndex, 1);
  }

  fallbackScanHistory.unshift(item);
  if (fallbackScanHistory.length > 500) {
    fallbackScanHistory.length = 500;
  }
};

export const analyzeWebsite = async (req, res) => {
  try {
    let { url } = req.body || {};
    if (typeof url !== "string" || url.trim().length === 0) {
      return res.status(400).json({ error: "URL is required" });
    }

    url = url.trim();

    // Normalize URL
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      url = "https://" + url;
    }

    if (!isValidUrl(url)) {
      return res.status(400).json({ error: "Invalid URL format" });
    }

    const domain = extractDomain(url);

    // Check in-memory cache first
    const cached = getCache(domain);
    if (cached) {
      if (!cached.network?.ip) {
        const networkIntel = await getNetworkIntel(domain);
        if (networkIntel?.ip) {
          cached.network = networkIntel;
          cached.factors = cached.factors || {};
          cached.factors.ip_address = {
            status: "good",
            value: networkIntel.ip,
            detail: networkIntel.isp ? `Resolved IP for domain host. ISP: ${networkIntel.isp}.` : "Resolved IP for domain host.",
          };
          cached.factors.server_location = {
            status: networkIntel.location_status || "warning",
            value: networkIntel.location_label || "Location unavailable",
            detail: networkIntel.detail || "Approximate server geolocation.",
          };

          setCache(domain, cached, 86400);
          await persistScanResult(cached);
        }
      }
      return res.json({ ...cached, cached: true });
    }

    const result = localAnalyzeWebsite(url, domain);
    result.url = url;
    result.domain = domain;
    result.analyzedAt = new Date().toISOString();

    const networkIntel = await getNetworkIntel(domain);
    if (networkIntel?.ip) {
      result.network = networkIntel;
      result.factors.ip_address = {
        status: "good",
        value: networkIntel.ip,
        detail: networkIntel.isp ? `Resolved IP for domain host. ISP: ${networkIntel.isp}.` : "Resolved IP for domain host.",
      };
      result.factors.server_location = {
        status: networkIntel.location_status || "warning",
        value: networkIntel.location_label || "Location unavailable",
        detail: networkIntel.detail || "Approximate server geolocation.",
      };
    }

    await persistScanResult(result);

    // Cache for 24 hours
    setCache(domain, result, 86400);

    res.json(result);
  } catch (err) {
    console.error("Analyze error:", err.message);
    res.status(500).json({ error: err.message });
  }
};

export const getCachedResult = async (req, res) => {
  const { domain } = req.params;
  const cached = getCache(domain);
  if (cached) {
    if (!cached.network?.ip) {
      const networkIntel = await getNetworkIntel(domain);
      if (networkIntel?.ip) {
        cached.network = networkIntel;
        cached.factors = cached.factors || {};
        cached.factors.ip_address = {
          status: "good",
          value: networkIntel.ip,
          detail: networkIntel.isp ? `Resolved IP for domain host. ISP: ${networkIntel.isp}.` : "Resolved IP for domain host.",
        };
        cached.factors.server_location = {
          status: networkIntel.location_status || "warning",
          value: networkIntel.location_label || "Location unavailable",
          detail: networkIntel.detail || "Approximate server geolocation.",
        };

        setCache(domain, cached, 86400);
        await persistScanResult(cached);
      }
    }

    return res.json({ ...cached, cached: true });
  }
  res.status(404).json({ error: "No cached result for this domain" });
};

export const getScanHistory = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 20));

    if (isDatabaseConnected()) {
      const [items, total] = await Promise.all([
        Scan.find({})
          .sort({ analyzedAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        Scan.countDocuments({}),
      ]);

      return res.json({
        scans: items.map(toScanDto),
        total,
        page,
      });
    }

    const start = (page - 1) * limit;
    const items = fallbackScanHistory.slice(start, start + limit);
    return res.json({
      scans: items.map(toScanDto),
      total: fallbackScanHistory.length,
      page,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
