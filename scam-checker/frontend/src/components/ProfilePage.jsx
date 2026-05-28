import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { analyzeProfile, getProfileLiveReadiness, getProfileScraperDebug } from "../services/api.js";
import { downloadProfileReportHtml } from "../services/reportExport.js";
import { useHistory } from "../hooks/useHistory.js";
import ScoreRing from "./ScoreRing.jsx";
import HistoryPanel from "./HistoryPanel.jsx";

const QUICK_PROFILES = [
  "instagram.com/cristiano",
  "instagram.com/free_crypto_gains_99",
  "twitter.com/elonmusk",
  "instagram.com/dm_for_profit_signals",
];

const PLATFORM_ICONS = {
  instagram: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
      <circle cx="12" cy="12" r="4"/>
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
    </svg>
  ),
  twitter: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
    </svg>
  ),
  linkedin: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M16 8a6 6 0 016 6v7h-4v-7a2 2 0 00-2-2 2 2 0 00-2 2v7h-4v-7a6 6 0 016-6zM2 9h4v12H2z"/>
      <circle cx="4" cy="4" r="2"/>
    </svg>
  ),
  unknown: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
  ),
};

const scoreColor   = (s, mode) => mode === "unavailable" ? "#6b7280" : s >= 61 ? "#ef4444" : s >= 31 ? "#f59e0b" : "#10b981";
const scoreLabel   = (s, mode) => mode === "unavailable" ? "Data unavailable" : s >= 61 ? "Fake / Scam" : s >= 31 ? "Suspicious" : "Real";
const statusColor  = (st) => st === "good" ? "#10b981" : st === "warning" ? "#f59e0b" : "#ef4444";

const toFriendlyProfileError = (err) => {
  const responseData = err?.response?.data || {};
  const raw = responseData?.error || err?.message || "";
  const msg = String(raw).toLowerCase();
  const code = responseData?.code;
  const detail = String(responseData?.detail || "").trim();

  if (code === "SCRAPER_AUTH_REQUIRED") {
    if (detail) {
      return `Live profile data is blocked by Instagram auth challenge: ${detail}`;
    }

    return "Live profile data is blocked by Instagram auth challenge. Open /api/profile/live-readiness and complete the required Instagram verification, then retry.";
  }

  if (code === "LIVE_PROFILE_UNAVAILABLE") {
    if (detail) {
      return `Live profile data is unavailable: ${detail}`;
    }

    return "Live profile data is unavailable right now. Start scraper service and try again.";
  }

  if (msg.includes("timeout") || msg.includes("network")) {
    return "Live scrape timed out. Retry once; if Instagram is reachable, fallback analysis will still be shown automatically.";
  }

  if (msg.includes("profile_url is required")) {
    return "Please enter a profile URL or username before analyzing.";
  }

  if (code === "UNSUPPORTED_PROFILE_URL" || msg.includes("post, reel, and tv urls are not supported")) {
    return detail || "Instagram post URLs are not supported here. Paste a profile URL like instagram.com/username/ instead.";
  }

  return raw || "Profile analysis failed. Please check /api/profile/live-readiness and try again.";
};

function StatBadge({ label, value }) {
  return (
    <div style={{
      background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
      borderRadius: 10, padding: "0.75rem 1rem", textAlign: "center",
    }}>
      <div style={{ fontSize: 18, fontWeight: 700 }}>{value}</div>
      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginTop: 3 }}>{label}</div>
    </div>
  );
}

export default function ProfilePage() {
  const [input, setInput]     = useState("");
  const [result, setResult]   = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [forceRefresh, setForceRefresh] = useState(false);
  const [debugLoading, setDebugLoading] = useState(false);
  const [debugStatus, setDebugStatus] = useState(null);
  const [readinessLoading, setReadinessLoading] = useState(false);
  const [liveReadiness, setLiveReadiness] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [clipboardStatus, setClipboardStatus] = useState("");

  const { history, saveToHistory, deleteFromHistory, clearHistory } = useHistory();

  const handleCheck = async (raw, options = {}) => {
    const forceRefreshOverride = typeof options.forceRefresh === "boolean" ? options.forceRefresh : null;
    const target = (raw || input).trim();
    if (!target) return;
    setInput(target);
    setLoading(true);
    setResult(null);
    setError("");
    try {
      const shouldForceRefresh = forceRefreshOverride ?? forceRefresh;
      const data = await analyzeProfile(target, shouldForceRefresh);
      data.type = "profile"; // tag for history
      setResult(data);
      saveToHistory(data);
    } catch (err) {
      if (err?.response?.data?.code === "SCRAPER_AUTH_REQUIRED") {
        setLiveReadiness({
          ready: false,
          login_status: err?.response?.data?.login_status || "login_failed",
          reason: err?.response?.data?.detail || "Instagram authentication is required.",
        });
      }
      setError(toFriendlyProfileError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckLiveReadiness = async () => {
    setReadinessLoading(true);
    try {
      const data = await getProfileLiveReadiness();
      setLiveReadiness(data);
      setError("");
    } catch (err) {
      const payload = err?.response?.data || {};
      setLiveReadiness({
        ready: false,
        login_status: payload?.login_status || "unavailable",
        reason: payload?.detail || payload?.error || err?.message || "Could not check live readiness",
      });
    } finally {
      setReadinessLoading(false);
    }
  };

  useEffect(() => {
    handleCheckLiveReadiness();
  }, []);

  const handleCheckScraperStatus = async () => {
    setDebugLoading(true);
    try {
      const data = await getProfileScraperDebug();
      setDebugStatus(data);
    } catch (err) {
      setDebugStatus({
        status: "unavailable",
        error: err?.response?.data?.error || "Could not fetch scraper diagnostics",
      });
    } finally {
      setDebugLoading(false);
    }
  };

  const hasPlaceholderProfile = Boolean(result?.profile) &&
    [result.profile.followers, result.profile.following, result.profile.posts].every((v) => Number(v) === 0);
  const isCooldownRateLimited = /rate-limit|rate limited|too many requests|cool-?down|429/i.test(
    String(result?.data_note || "")
  );
  const isAccountAgeUnavailable =
    String(result?.profile?.account_age_source || "").toLowerCase() === "unavailable";
  const showLiveDataWarning =
    hasPlaceholderProfile ||
    /rate-limit|unavailable|placeholder/i.test(String(result?.data_note || ""));

  const handleDownloadReport = () => {
    if (!result) return;
    downloadProfileReportHtml(result);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const pasted = text.trim();
      if (!pasted) return;
      setInput(pasted);
      setClipboardStatus("Pasted from clipboard");
      window.setTimeout(() => setClipboardStatus(""), 1800);
    } catch {
      setClipboardStatus("Clipboard access blocked");
      window.setTimeout(() => setClipboardStatus(""), 1800);
    }
  };

  const handleClearInput = () => {
    setInput("");
    setClipboardStatus("");
  };

  const handleCopySummary = async () => {
    if (!result) return;

    const lines = [
      `ScamChecker profile score: ${result.score}/100`,
      `Profile: @${result.username} (${result.platform})`,
      `Verdict: ${result.summary || result.verdict || "No summary provided"}`,
    ];

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setClipboardStatus("Result copied");
      window.setTimeout(() => setClipboardStatus(""), 1800);
    } catch {
      setClipboardStatus("Copy failed");
      window.setTimeout(() => setClipboardStatus(""), 1800);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "transparent" }}>

      {/* Navbar */}
      <nav style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "1rem 2rem", borderBottom: "1px solid rgba(255,255,255,0.06)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 8,
            background: "linear-gradient(135deg,#6366f1,#4f46e5)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <span style={{ fontWeight: 600, fontSize: 16 }}>ScamChecker</span>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <Link to="/"         style={{ color: "rgba(255,255,255,0.5)", fontSize: 13, textDecoration: "none" }}>Website</Link>
          <span               style={{ color: "rgba(255,255,255,0.2)", fontSize: 13 }}>|</span>
          <span               style={{ color: "#a5b4fc",               fontSize: 13, fontWeight: 500 }}>Profile</span>
          <span               style={{ color: "rgba(255,255,255,0.2)", fontSize: 13 }}>|</span>
          <Link to="/dashboard" style={{ color: "rgba(255,255,255,0.5)", fontSize: 13, textDecoration: "none" }}>Dashboard</Link>
          <button
            onClick={() => setShowHistory(!showHistory)}
            style={{
              background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.7)", padding: "6px 14px", borderRadius: 8,
              fontSize: 13, cursor: "pointer", fontFamily: "inherit",
              display: "flex", alignItems: "center", gap: 6,
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
            History {history.length > 0 && `(${history.length})`}
          </button>
        </div>
      </nav>

      {/* Hero */}
      <div style={{
        padding: "4rem 2rem 5rem", textAlign: "center",
        background: "radial-gradient(ellipse at 50% 0%, rgba(99,102,241,0.07) 0%, transparent 70%)",
      }}>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.3)",
          color: "#a5b4fc", fontSize: 12, fontWeight: 500, padding: "5px 14px",
          borderRadius: 100, marginBottom: "1.5rem",
        }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#6366f1", animation: "pulse-dot 2s ease-in-out infinite" }} />
          AI Social Media Fraud Detection
        </div>

        <h1 style={{ fontSize: "clamp(2rem,5vw,3rem)", fontWeight: 700, lineHeight: 1.15, marginBottom: "1rem", letterSpacing: "-0.02em" }}>
          Is this profile{" "}
          <span style={{ background: "linear-gradient(135deg,#6366f1,#ec4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            real or fake?
          </span>
        </h1>
        <p style={{ color: "rgba(255,255,255,0.45)", fontSize: "1rem", marginBottom: "2.5rem", maxWidth: 500, margin: "0 auto 2.5rem" }}>
          Paste an Instagram, X (Twitter), or LinkedIn profile URL. Our AI detects fake accounts, bots, and scam profiles instantly.
        </p>

        {/* Search box */}
        <div style={{
          display: "flex", maxWidth: 640, margin: "0 auto",
          background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
          borderRadius: 14, overflow: "hidden",
        }}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCheck()}
            placeholder="instagram.com/username  or  twitter.com/username"
            style={{
              flex: 1, background: "transparent", border: "none", outline: "none",
              padding: "1rem 1.25rem", color: "#fff", fontSize: 14,
              fontFamily: "'JetBrains Mono', monospace",
            }}
          />
          <button
            onClick={() => handleCheck()}
            disabled={loading}
            style={{
              background: "linear-gradient(135deg,#6366f1,#4f46e5)",
              border: "none", color: "#fff", padding: "1rem 1.5rem",
              fontSize: 14, fontWeight: 600, cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.6 : 1, fontFamily: "inherit", whiteSpace: "nowrap",
            }}
          >
            {loading ? "Analyzing..." : "Check Profile"}
          </button>
        </div>

        <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", marginTop: "0.85rem" }}>
          <button
            onClick={handlePasteFromClipboard}
            style={{
              background: "rgba(16,185,129,0.12)",
              border: "1px solid rgba(16,185,129,0.35)",
              color: "#86efac",
              fontSize: 12,
              padding: "6px 12px",
              borderRadius: 100,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Paste from clipboard
          </button>
          <button
            onClick={handleClearInput}
            style={{
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.6)",
              fontSize: 12,
              padding: "6px 12px",
              borderRadius: 100,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Clear
          </button>
          {clipboardStatus && (
            <span style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", alignSelf: "center" }}>
              {clipboardStatus}
            </span>
          )}
        </div>

        <div style={{ maxWidth: 640, margin: "0.65rem auto 0", textAlign: "left" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "rgba(255,255,255,0.65)", fontSize: 12 }}>
              <input
                type="checkbox"
                checked={forceRefresh}
                onChange={(e) => setForceRefresh(e.target.checked)}
                style={{ accentColor: "#6366f1" }}
              />
              Force fresh scrape (bypass cache)
            </label>
            <button
              onClick={handleCheckLiveReadiness}
              disabled={readinessLoading}
              style={{
                background: "rgba(16,185,129,0.14)",
                border: "1px solid rgba(16,185,129,0.45)",
                borderRadius: 8,
                color: "#86efac",
                fontSize: 12,
                fontWeight: 600,
                padding: "5px 10px",
                cursor: readinessLoading ? "not-allowed" : "pointer",
                opacity: readinessLoading ? 0.7 : 1,
                fontFamily: "inherit",
              }}
            >
              {readinessLoading ? "Checking live readiness..." : "Check live readiness"}
            </button>
            <button
              onClick={handleCheckScraperStatus}
              disabled={debugLoading}
              style={{
                background: "rgba(99,102,241,0.16)",
                border: "1px solid rgba(99,102,241,0.4)",
                borderRadius: 8,
                color: "#c7d2fe",
                fontSize: 12,
                fontWeight: 600,
                padding: "5px 10px",
                cursor: debugLoading ? "not-allowed" : "pointer",
                opacity: debugLoading ? 0.7 : 1,
                fontFamily: "inherit",
              }}
            >
              {debugLoading ? "Checking..." : "Check scraper status"}
            </button>
          </div>

          {liveReadiness && (
            <div
              style={{
                marginTop: 8,
                border: `1px solid ${liveReadiness.ready ? "rgba(16,185,129,0.4)" : "rgba(239,68,68,0.35)"}`,
                background: liveReadiness.ready ? "rgba(16,185,129,0.08)" : "rgba(239,68,68,0.08)",
                borderRadius: 10,
                padding: "0.7rem 0.8rem",
                color: liveReadiness.ready ? "#86efac" : "#fca5a5",
                fontSize: 12,
                lineHeight: 1.5,
              }}
            >
              <div>live ready: {String(Boolean(liveReadiness.ready))}</div>
              <div>login_status: {liveReadiness.login_status || "unknown"}</div>
              <div>reason: {liveReadiness.reason || "No reason provided"}</div>
            </div>
          )}

          {debugStatus && (
            <div
              style={{
                marginTop: 8,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.03)",
                borderRadius: 10,
                padding: "0.7rem 0.8rem",
                color: "rgba(255,255,255,0.72)",
                fontSize: 12,
                lineHeight: 1.5,
              }}
            >
              <div>status: {debugStatus.status || "unknown"}</div>
              <div>login_status: {debugStatus.login_status || "n/a"}</div>
              <div>username configured: {String(Boolean(debugStatus.instagram_username_configured))}</div>
              <div>password configured: {String(Boolean(debugStatus.instagram_password_configured))}</div>
              <div>session file exists: {String(Boolean(debugStatus.session_file_exists))}</div>
              {debugStatus.error && <div>error: {debugStatus.error}</div>}
            </div>
          )}
        </div>

        {/* Quick checks */}
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: "1rem" }}>
          <span style={{ fontSize: 12, color: "rgba(255,255,255,0.3)", alignSelf: "center" }}>Try:</span>
          {QUICK_PROFILES.map((u) => (
            <button key={u} onClick={() => handleCheck(u)} style={{
              background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.5)", fontSize: 12, padding: "4px 10px",
              borderRadius: 100, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace",
            }}>
              {u}
            </button>
          ))}
        </div>

        {/* Platform badges */}
        <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: "1.5rem" }}>
          {["Instagram", "X / Twitter", "LinkedIn"].map((p) => (
            <span key={p} style={{
              display: "flex", alignItems: "center", gap: 5,
              background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)",
              color: "rgba(255,255,255,0.4)", fontSize: 12, padding: "4px 12px", borderRadius: 100,
            }}>
              {p}
            </span>
          ))}
        </div>
      </div>

      {/* Results */}
      <div style={{ maxWidth: 780, margin: "0 auto", padding: "0 1.5rem 4rem" }}>

        {/* Loading */}
        {loading && (
          <div style={{ textAlign: "center", padding: "3rem 0" }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              border: "3px solid rgba(99,102,241,0.2)", borderTopColor: "#6366f1",
              animation: "spin 1s linear infinite", margin: "0 auto 1rem",
            }} />
            <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 14 }}>Analyzing profile signals...</div>
            <div style={{ color: "rgba(255,255,255,0.25)", fontSize: 13, marginTop: 4, fontFamily: "monospace" }}>{input}</div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div style={{
            background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
            borderRadius: 12, padding: "1.25rem", color: "#fca5a5", fontSize: 14,
          }}>
            {error}
          </div>
        )}

        {/* Result card */}
        {result && !loading && (
          <div style={{
            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 20, overflow: "hidden", animation: "slide-up 0.4s ease",
          }}>

            {/* Header */}
            <div style={{
              padding: "1.75rem 2rem", display: "flex", alignItems: "center",
              gap: "1.5rem", borderBottom: "1px solid rgba(255,255,255,0.08)", flexWrap: "wrap",
            }}>
              {/* Score ring — note: for profiles, higher score = more fake */}
              {result.analysis_mode === "unavailable" ? (
                <div
                  style={{
                    width: 100,
                    minHeight: 100,
                    borderRadius: 14,
                    border: "1px solid rgba(107,114,128,0.4)",
                    background: "rgba(107,114,128,0.08)",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    color: "#9ca3af",
                    fontSize: 12,
                    fontWeight: 600,
                    textAlign: "center",
                    padding: 8,
                  }}
                >
                  <span style={{ fontSize: 20, lineHeight: 1 }}>⚠</span>
                  Live data
                  <br />
                  unavailable
                </div>
              ) : (
                <ScoreRing score={result.score} size={100} invertColors />
              )}

              <div style={{ flex: 1, minWidth: 0 }}>
                {/* Platform + username */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <span style={{ color: "#a5b4fc" }}>{PLATFORM_ICONS[result.platform] || PLATFORM_ICONS.unknown}</span>
                  <span style={{ fontFamily: "monospace", fontSize: 15, fontWeight: 600 }}>@{result.username}</span>
                  <span style={{
                    fontSize: 11, padding: "2px 8px", borderRadius: 100,
                    background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.4)",
                    textTransform: "capitalize",
                  }}>{result.platform}</span>
                  {result.profile_data_source && (
                    <span
                      style={{
                        fontSize: 11,
                        padding: "2px 8px",
                        borderRadius: 100,
                        background:
                          result.profile_data_source === "live-scraper"
                            ? "rgba(16,185,129,0.18)"
                            : "rgba(245,158,11,0.15)",
                        color:
                          result.profile_data_source === "live-scraper"
                            ? "#6ee7b7"
                            : "#fcd34d",
                        border:
                          result.profile_data_source === "live-scraper"
                            ? "1px solid rgba(16,185,129,0.35)"
                            : "1px solid rgba(245,158,11,0.35)",
                      }}
                    >
                      {result.profile_data_source === "live-scraper"
                        ? "Live scraper"
                        : result.profile_data_source === "public-fallback"
                        ? "Public fallback"
                        : "Placeholder fallback"}
                    </span>
                  )}
                </div>

                {/* Risk badge */}
                <div style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "5px 14px", borderRadius: 100, marginBottom: 10,
                  background: `${scoreColor(result.score, result.analysis_mode)}20`,
                  color: scoreColor(result.score, result.analysis_mode),
                  border: `1px solid ${scoreColor(result.score, result.analysis_mode)}40`,
                  fontSize: 14, fontWeight: 600,
                }}>
                  {scoreLabel(result.score, result.analysis_mode)}
                </div>

                <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 14, lineHeight: 1.5, margin: 0 }}>
                  {result.summary}
                </p>
                {result.analysis_mode === "fallback-rules" && (
                  <div
                    style={{
                      marginTop: 10,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "5px 10px",
                      borderRadius: 8,
                      background: "rgba(245,158,11,0.15)",
                      border: "1px solid rgba(245,158,11,0.35)",
                      color: "#fcd34d",
                      fontSize: 12,
                      fontWeight: 500,
                    }}
                  >
                    Local fallback mode
                  </div>
                )}
                {showLiveDataWarning && (
                  <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "5px 10px",
                        borderRadius: 8,
                        background: isCooldownRateLimited ? "rgba(245,158,11,0.15)" : "rgba(239,68,68,0.12)",
                        border: isCooldownRateLimited ? "1px solid rgba(245,158,11,0.35)" : "1px solid rgba(239,68,68,0.32)",
                        color: isCooldownRateLimited ? "#fcd34d" : "#fca5a5",
                        fontSize: 12,
                        fontWeight: 500,
                      }}
                    >
                      {isCooldownRateLimited
                        ? "Instagram cooldown active. Showing fallback analysis."
                        : "Live profile data unavailable (possible Instagram rate-limit)"}
                    </div>
                    <button
                      onClick={() => {
                        setForceRefresh(true);
                        handleCheck(result?.username || input, { forceRefresh: true });
                      }}
                      style={{
                        background: "rgba(99,102,241,0.18)",
                        border: "1px solid rgba(99,102,241,0.45)",
                        color: "#c7d2fe",
                        borderRadius: 8,
                        padding: "5px 10px",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      Retry live scrape
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Profile stats row */}
            {result.profile && (
              <div style={{ borderBottom: "1px solid rgba(255,255,255,0.08)", padding: "1.25rem 2rem" }}>
                <div style={{
                  display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px,1fr))",
                  gap: 10,
                }}>
                  <StatBadge label="Followers"    value={result.profile.followers.toLocaleString()} />
                  <StatBadge label="Following"    value={result.profile.following.toLocaleString()} />
                  <StatBadge label="Posts"        value={result.profile.posts.toLocaleString()} />
                  <StatBadge label="Avg likes"    value={result.profile.avg_likes.toLocaleString()} />
                  <StatBadge
                    label="Account age"
                    value={
                      isAccountAgeUnavailable
                        ? "N/A"
                        : `${result.profile.account_age_days}d`
                    }
                  />
                </div>
                {isAccountAgeUnavailable && (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: 12,
                      color: "rgba(255,255,255,0.48)",
                    }}
                  >
                    Instagram does not always expose exact account creation date via live scraping.
                  </div>
                )}
              </div>
            )}

            {/* Bio */}
            {result.profile?.bio && (
              <div style={{ padding: "1rem 2rem", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6, fontWeight: 500 }}>
                  Bio
                </div>
                <div style={{ fontSize: 14, color: "rgba(255,255,255,0.65)", fontStyle: "italic" }}>
                  "{result.profile.bio}"
                </div>
              </div>
            )}

            {/* AI Factors */}
            {result.factors && (
              <div style={{
                display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px,1fr))",
                gap: "1px", background: "rgba(255,255,255,0.06)",
              }}>
                {Object.entries(result.factors).map(([key, val]) => {
                  const c = statusColor(val.status);
                  return (
                    <div key={key} style={{ background: "#0a0a0f", padding: "1.1rem 1.25rem", display: "flex", alignItems: "flex-start", gap: 12 }}>
                      <div style={{ width: 32, height: 32, borderRadius: 8, flexShrink: 0, background: `${c}18`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.5">
                          {val.status === "good"
                            ? <polyline points="20 6 9 17 4 12"/>
                            : val.status === "warning"
                            ? <><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></>
                            : <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>}
                        </svg>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginBottom: 2, textTransform: "capitalize" }}>
                          {key.replace(/_/g, " ")}
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: c }}>{val.value}</div>
                        {val.detail && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", marginTop: 2 }}>{val.detail}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Indicators */}
            {(result.risk_indicators?.length > 0 || result.positive_indicators?.length > 0) && (
              <div style={{ padding: "1.25rem 2rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.875rem", fontWeight: 500 }}>
                  Detection findings
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {result.positive_indicators?.map((item, i) => (
                    <div key={i} style={{ display: "flex", gap: 10, fontSize: 14 }}>
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#10b981", flexShrink: 0, marginTop: 5 }} />
                      <span style={{ color: "rgba(255,255,255,0.75)" }}>{item}</span>
                    </div>
                  ))}
                  {result.risk_indicators?.map((item, i) => (
                    <div key={i} style={{ display: "flex", gap: 10, fontSize: 14 }}>
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444", flexShrink: 0, marginTop: 5 }} />
                      <span style={{ color: "rgba(255,255,255,0.55)" }}>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Reasons */}
            {result.reasons?.length > 0 && (
              <div style={{ padding: "1.25rem 2rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8, fontWeight: 500 }}>
                  Why this score
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, color: "rgba(255,255,255,0.7)", fontSize: 14, lineHeight: 1.7 }}>
                  {result.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Verdict */}
            {result.verdict && (
              <div style={{ padding: "1.25rem 2rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8, fontWeight: 500 }}>
                  {result.analysis_mode === "ai-service" ? "AI verdict" : result.analysis_mode === "unavailable" ? "Status" : "Fallback verdict"}
                </div>
                <p style={{ fontSize: 14, color: "rgba(255,255,255,0.55)", lineHeight: 1.6, margin: 0 }}>{result.verdict}</p>
              </div>
            )}

            {/* Data note */}
            {result.data_note && (
              <div style={{
                padding: "0.75rem 2rem",
                background: "rgba(245,158,11,0.06)", borderTop: "1px solid rgba(245,158,11,0.15)",
              }}>
                <p style={{ fontSize: 12, color: "rgba(245,158,11,0.7)", margin: 0, lineHeight: 1.5 }}>
                  ⚠️ {result.data_note}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Reset */}
        {result && !loading && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: "1rem" }}>
            <button
              onClick={handleDownloadReport}
              style={{
                padding: "0.875rem",
                background: "rgba(99,102,241,0.16)",
                border: "1px solid rgba(99,102,241,0.4)",
                borderRadius: 10,
                color: "#c7d2fe",
                fontSize: 14,
                cursor: "pointer",
                fontFamily: "inherit",
                fontWeight: 600,
              }}
            >
              Download HTML report
            </button>
            <button
              onClick={handleCopySummary}
              style={{
                padding: "0.875rem",
                background: "rgba(16,185,129,0.12)",
                border: "1px solid rgba(16,185,129,0.35)",
                borderRadius: 10,
                color: "#86efac",
                fontSize: 14,
                cursor: "pointer",
                fontFamily: "inherit",
                fontWeight: 600,
              }}
            >
              Copy result summary
            </button>
            <button
              onClick={() => { setResult(null); setInput(""); }}
              style={{
                padding: "0.875rem",
                background: "transparent",
                border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 10,
                color: "rgba(255,255,255,0.4)",
                fontSize: 14,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Check another profile
            </button>
          </div>
        )}

        {/* How it works */}
        {!result && !loading && (
          <div style={{ marginTop: "1rem" }}>
            <div style={{
              display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px,1fr))",
              gap: 12,
            }}>
              {[
                { icon: "📊", title: "Engagement analysis", desc: "Detects bot-inflated follower counts with suspiciously low engagement" },
                { icon: "🔍", title: "Bio keyword scan", desc: "Flags scam phrases like crypto signals, DM for offers, earn money fast" },
                  { icon: "🧠", title: "AI behavioral model", desc: "Local AI service evaluates profile signals with automatic fallback rules" },
                { icon: "📅", title: "Account age check", desc: "New accounts with high follower counts are flagged as suspicious" },
              ].map((c) => (
                <div key={c.title} style={{
                  background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
                  borderRadius: 12, padding: "1.25rem",
                }}>
                  <div style={{ fontSize: 22, marginBottom: 8 }}>{c.icon}</div>
                  <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 4 }}>{c.title}</div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", lineHeight: 1.5 }}>{c.desc}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showHistory && (
        <HistoryPanel
          history={history}
          onDelete={deleteFromHistory}
          onClear={clearHistory}
          onRecheck={(u) => { setShowHistory(false); handleCheck(u); }}
          onClose={() => setShowHistory(false)}
        />
      )}
    </div>
  );
}
