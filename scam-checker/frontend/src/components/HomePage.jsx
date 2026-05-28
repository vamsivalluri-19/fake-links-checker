import { useState } from "react";
import { Link } from "react-router-dom";
import { analyzeUrl } from "../services/api.js";
import { downloadWebsiteReportHtml } from "../services/reportExport.js";
import { useHistory } from "../hooks/useHistory.js";
import ScoreRing from "./ScoreRing.jsx";
import HistoryPanel from "./HistoryPanel.jsx";

const QUICK_URLS = [
  "amazon.com",
  "free-gift-card-winner.xyz",
  "paypal-verify-account.net",
  "google.com",
];

const toFriendlyAnalyzeError = (err) => {
  const raw = err?.response?.data?.error || err?.message || "";
  const msg = String(raw).toLowerCase();

  if (msg.includes("could not resolve authentication method")) {
    return "AI provider authentication is unavailable right now. Please retry; local analysis mode will be used when possible.";
  }

  if (msg.includes("credit balance is too low") || msg.includes("billing")) {
    return "AI provider billing is unavailable. The app can still run with local analysis mode.";
  }

  if (msg.includes("network") || msg.includes("timeout")) {
    return "Network issue while checking the URL. Please try again in a moment.";
  }

  return raw || "Analysis failed. Please try again.";
};

export default function HomePage() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [showMapPreview, setShowMapPreview] = useState(false);
  const [clipboardStatus, setClipboardStatus] = useState("");
  const { history, saveToHistory, deleteFromHistory, clearHistory } = useHistory();

  const handleCheck = async (inputUrl) => {
    const target = (inputUrl || url).trim();
    if (!target) return;
    setUrl(target);
    setLoading(true);
    setResult(null);
    setError("");
    setShowMapPreview(false);
    try {
      const data = await analyzeUrl(target);
      setResult(data);
      const hasCoordinates =
        Number.isFinite(Number(data?.network?.latitude)) &&
        Number.isFinite(Number(data?.network?.longitude));
      setShowMapPreview(hasCoordinates);
      saveToHistory(data);
    } catch (err) {
      setError(toFriendlyAnalyzeError(err));
    } finally {
      setLoading(false);
    }
  };

  const scoreColor = (s) =>
    s >= 90 ? "#10b981" : s >= 70 ? "#34d399" : s >= 40 ? "#f59e0b" : "#ef4444";
  const scoreLabel = (s) =>
    s >= 90 ? "Trusted" : s >= 70 ? "Likely Safe" : s >= 40 ? "Suspicious" : "Dangerous";

  const handleDownloadReport = () => {
    if (!result) return;
    downloadWebsiteReportHtml(result);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const pasted = text.trim();
      if (!pasted) return;
      setUrl(pasted);
      setClipboardStatus("Pasted from clipboard");
      window.setTimeout(() => setClipboardStatus(""), 1800);
    } catch {
      setClipboardStatus("Clipboard access blocked");
      window.setTimeout(() => setClipboardStatus(""), 1800);
    }
  };

  const handleClearInput = () => {
    setUrl("");
    setClipboardStatus("");
  };

  const handleCopySummary = async () => {
    if (!result) return;

    const lines = [
      `ScamChecker score: ${result.score}/100`,
      `URL: ${result.url}`,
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

  const previousWebsiteScan = history.find((item) => item.type !== "profile" && item.url !== result?.url);
  const scoreDelta = previousWebsiteScan ? result?.score - previousWebsiteScan.score : null;

  const buildMapPreviewUrl = (latitude, longitude) => {
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "";

    const delta = 0.02;
    const left = lon - delta;
    const right = lon + delta;
    const top = lat + delta;
    const bottom = lat - delta;

    return `https://www.openstreetmap.org/export/embed.html?bbox=${left}%2C${bottom}%2C${right}%2C${top}&layer=mapnik&marker=${lat}%2C${lon}`;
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
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <span style={{ fontWeight: 600, fontSize: 16 }}>ScamChecker</span>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span style={{ color: "#a5b4fc", fontSize: 13, fontWeight: 500 }}>Website</span>
          <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 13 }}>|</span>
          <Link to="/profile" style={{ color: "rgba(255,255,255,0.5)", fontSize: 13, textDecoration: "none" }}>Profile</Link>
          <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 13 }}>|</span>
          <Link to="/dashboard" style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, textDecoration: "none" }}>
            Dashboard
          </Link>
          <button
            onClick={() => setShowHistory(!showHistory)}
            style={{
              background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.7)", padding: "6px 14px", borderRadius: 8,
              fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
              fontFamily: "inherit",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
            </svg>
            History {history.length > 0 && `(${history.length})`}
          </button>
        </div>
      </nav>

      {/* Hero */}
      <div style={{
        padding: "4rem 2rem 5rem", textAlign: "center", position: "relative",
        background: "radial-gradient(ellipse at 50% 0%, rgba(99,102,241,0.07) 0%, transparent 70%)",
      }}>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.3)",
          color: "#a5b4fc", fontSize: 12, fontWeight: 500, padding: "5px 14px",
          borderRadius: 100, marginBottom: "1.5rem", letterSpacing: "0.04em",
        }}>
          <span style={{
            width: 6, height: 6, borderRadius: "50%", background: "#6366f1",
            animation: "pulse-dot 2s ease-in-out infinite",
          }} />
          AI-Powered Analysis
        </div>

        <h1 style={{
          fontSize: "clamp(2rem,5vw,3.2rem)", fontWeight: 700, lineHeight: 1.15,
          marginBottom: "1rem", letterSpacing: "-0.02em",
        }}>
          Is this website{" "}
          <span style={{
            background: "linear-gradient(135deg,#6366f1,#10b981)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
          }}>
            safe to visit?
          </span>
        </h1>
        <p style={{ color: "rgba(255,255,255,0.45)", fontSize: "1.05rem", marginBottom: "2.5rem", maxWidth: 520, margin: "0 auto 2.5rem" }}>
          Enter any URL and our AI will analyze it for scam signals, security risks, and trust indicators in seconds.
        </p>

        {/* Search box */}
        <div style={{
          display: "flex", maxWidth: 620, margin: "0 auto",
          background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
          borderRadius: 14, overflow: "hidden",
        }}>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCheck()}
            placeholder="Enter website URL e.g. example.com"
            style={{
              flex: 1, background: "transparent", border: "none", outline: "none",
              padding: "1rem 1.25rem", color: "#fff", fontSize: 15,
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
              opacity: loading ? 0.6 : 1, display: "flex", alignItems: "center", gap: 8,
              fontFamily: "inherit", whiteSpace: "nowrap",
            }}
          >
            {loading ? "Analyzing..." : "Check URL"}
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

        {/* Quick checks */}
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: "1rem" }}>
          <span style={{ fontSize: 12, color: "rgba(255,255,255,0.3)", alignSelf: "center" }}>Try:</span>
          {QUICK_URLS.map((u) => (
            <button
              key={u}
              onClick={() => handleCheck(u)}
              style={{
                background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
                color: "rgba(255,255,255,0.5)", fontSize: 12, padding: "4px 10px",
                borderRadius: 100, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              {u}
            </button>
          ))}
        </div>
      </div>

      {/* Main content */}
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "0 1.5rem 4rem" }}>

        {/* Loading */}
        {loading && (
          <div style={{ textAlign: "center", padding: "3rem 0" }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              border: "3px solid rgba(99,102,241,0.2)",
              borderTopColor: "#6366f1",
              animation: "spin 1s linear infinite",
              margin: "0 auto 1rem",
            }} />
            <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 14 }}>Analyzing website security...</div>
            <div style={{ color: "rgba(255,255,255,0.25)", fontSize: 13, marginTop: 4, fontFamily: "monospace" }}>{url}</div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div style={{
            background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
            borderRadius: 12, padding: "1.25rem", marginBottom: "1rem", color: "#fca5a5", fontSize: 14,
          }}>
            {error}
          </div>
        )}

        {/* Result */}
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
              <ScoreRing score={result.score} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: "monospace", fontSize: 13, color: "rgba(255,255,255,0.4)", marginBottom: 6, wordBreak: "break-all" }}>
                  {result.url}
                </div>
                <div style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "5px 14px", borderRadius: 100, marginBottom: 10,
                  background: `${scoreColor(result.score)}20`,
                  color: scoreColor(result.score),
                  border: `1px solid ${scoreColor(result.score)}40`,
                  fontSize: 14, fontWeight: 600,
                }}>
                  {scoreLabel(result.score)}
                </div>
                <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 14, lineHeight: 1.5, margin: 0 }}>
                  {result.summary}
                </p>
                {scoreDelta !== null && (
                  <div style={{ marginTop: 10 }}>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "5px 10px",
                        borderRadius: 8,
                        background: scoreDelta > 0 ? "rgba(239,68,68,0.12)" : scoreDelta < 0 ? "rgba(16,185,129,0.12)" : "rgba(255,255,255,0.06)",
                        border: scoreDelta > 0 ? "1px solid rgba(239,68,68,0.3)" : scoreDelta < 0 ? "1px solid rgba(16,185,129,0.3)" : "1px solid rgba(255,255,255,0.1)",
                        color: scoreDelta > 0 ? "#fca5a5" : scoreDelta < 0 ? "#86efac" : "rgba(255,255,255,0.6)",
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {scoreDelta > 0 ? "Higher risk than your last scan" : scoreDelta < 0 ? "Lower risk than your last scan" : "Same risk as your last scan"}
                      <span style={{ fontFamily: "monospace" }}>
                        {scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta}
                      </span>
                    </span>
                  </div>
                )}
                {result.network?.ip && (
                  <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "5px 10px",
                        borderRadius: 8,
                        background: "rgba(16,185,129,0.12)",
                        border: "1px solid rgba(16,185,129,0.35)",
                        color: "#86efac",
                        fontSize: 12,
                        fontWeight: 500,
                        fontFamily: "monospace",
                      }}
                    >
                      IP: {result.network.ip}
                    </span>
                    {result.network.location_label && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "5px 10px",
                          borderRadius: 8,
                          background: "rgba(99,102,241,0.15)",
                          border: "1px solid rgba(99,102,241,0.35)",
                          color: "#c7d2fe",
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      >
                        Approx. location: {result.network.location_label}
                      </span>
                    )}
                    {result.network.map_url && (
                      <a
                        href={result.network.map_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "5px 10px",
                          borderRadius: 8,
                          background: "rgba(245,158,11,0.15)",
                          border: "1px solid rgba(245,158,11,0.35)",
                          color: "#fcd34d",
                          fontSize: 12,
                          fontWeight: 600,
                          textDecoration: "none",
                        }}
                      >
                        Open in Maps
                      </a>
                    )}
                    {Number.isFinite(Number(result.network.latitude)) && Number.isFinite(Number(result.network.longitude)) && (
                      <button
                        onClick={() => setShowMapPreview((prev) => !prev)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "5px 10px",
                          borderRadius: 8,
                          background: "rgba(16,185,129,0.15)",
                          border: "1px solid rgba(16,185,129,0.35)",
                          color: "#86efac",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        {showMapPreview ? "Hide map preview" : "Show map preview"}
                      </button>
                    )}
                  </div>
                )}
                {showMapPreview && Number.isFinite(Number(result?.network?.latitude)) && Number.isFinite(Number(result?.network?.longitude)) && (
                  <div
                    style={{
                      marginTop: 12,
                      borderRadius: 12,
                      overflow: "hidden",
                      border: "1px solid rgba(255,255,255,0.12)",
                      background: "rgba(255,255,255,0.03)",
                    }}
                  >
                    <iframe
                      title="Server location map preview"
                      src={buildMapPreviewUrl(result.network.latitude, result.network.longitude)}
                      style={{ width: "100%", height: 220, border: "none" }}
                      loading="lazy"
                    />
                    <div style={{ padding: "0.65rem 0.8rem", fontSize: 12, color: "rgba(255,255,255,0.45)", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                      This map shows the server location resolved from its IP address, so it is approximate rather than street-level exact.
                    </div>
                  </div>
                )}
                {result.analysis_mode === "local-rules" && (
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
                    Local analysis mode (AI unavailable)
                  </div>
                )}
              </div>
            </div>

            {/* Factors grid */}
            {result.factors && (
              <div style={{
                display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px,1fr))",
                gap: "1px", background: "rgba(255,255,255,0.06)",
              }}>
                {Object.entries(result.factors).map(([key, val]) => {
                  const statusColor = val.status === "good" ? "#10b981" : val.status === "warning" ? "#f59e0b" : "#ef4444";
                  return (
                    <div key={key} style={{
                      background: "#0a0a0f", padding: "1.1rem 1.25rem",
                      display: "flex", alignItems: "flex-start", gap: 12,
                    }}>
                      <div style={{
                        width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                        background: `${statusColor}18`, display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={statusColor} strokeWidth="2.5">
                          {val.status === "good"
                            ? <polyline points="20 6 9 17 4 12" />
                            : val.status === "warning"
                            ? <><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></>
                            : <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>}
                        </svg>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginBottom: 2, textTransform: "capitalize" }}>
                          {key.replace(/_/g, " ")}
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: statusColor }}>{val.value}</div>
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
                  Analysis findings
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {result.positive_indicators?.map((item, i) => (
                    <div key={i} style={{ display: "flex", gap: 10, fontSize: 14, color: "rgba(255,255,255,0.75)" }}>
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#10b981", flexShrink: 0, marginTop: 5 }} />
                      {item}
                    </div>
                  ))}
                  {result.risk_indicators?.map((item, i) => (
                    <div key={i} style={{ display: "flex", gap: 10, fontSize: 14, color: "rgba(255,255,255,0.55)" }}>
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444", flexShrink: 0, marginTop: 5 }} />
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Verdict */}
            {result.verdict && (
              <div style={{ padding: "1.25rem 2rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8, fontWeight: 500 }}>
                  {result.analysis_mode === "local-rules" ? "Local verdict" : "AI verdict"}
                </div>
                <p style={{ fontSize: 14, color: "rgba(255,255,255,0.55)", lineHeight: 1.6, margin: 0 }}>{result.verdict}</p>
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
              onClick={() => { setResult(null); setUrl(""); setShowMapPreview(false); }}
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
              Check another URL
            </button>
          </div>
        )}
      </div>

      {/* History panel */}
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
