import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getStats, getReports } from "../services/api.js";
import { exportHistoryCsv } from "../services/historyExport.js";
import { useHistory } from "../hooks/useHistory.js";
import ScoreRing from "./ScoreRing.jsx";

const scoreColor = (s) => s >= 65 ? "#10b981" : s >= 35 ? "#f59e0b" : "#ef4444";
const scoreLabel = (s) => s >= 65 ? "Safe" : s >= 35 ? "Suspicious" : "Dangerous";

function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const { history, deleteFromHistory, clearHistory } = useHistory();

  useEffect(() => {
    getStats().then(setStats).catch(console.error);
    getReports().then((d) => setReports(d.reports || [])).catch(console.error);
  }, []);

  const card = (label, value, delta, deltaUp) => (
    <div style={{ background: "rgba(255,255,255,0.04)", borderRadius: 10, padding: "1rem" }}>
      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 600 }}>{value}</div>
      {delta && (
        <div style={{ fontSize: 12, marginTop: 4, color: deltaUp ? "#ef4444" : "#10b981" }}>{delta}</div>
      )}
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: "transparent", color: "#fff" }}>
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
        <Link to="/" style={{
          color: "rgba(255,255,255,0.5)", fontSize: 14, textDecoration: "none",
          background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
          padding: "6px 14px", borderRadius: 8,
        }}>
          ← Back to checker
        </Link>
      </nav>

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "2rem 1.5rem" }}>
        <div style={{ marginBottom: "1.75rem" }}>
          <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 4 }}>Threat Intelligence Dashboard</h1>
          <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>Live scam detection analytics</p>
        </div>

        {/* Metrics */}
        {stats && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10, marginBottom: "1.5rem" }}>
            {card("URLs scanned today", stats.urlsScannedToday.toLocaleString(), "+12% vs yesterday", true)}
            {card("Scams detected", stats.scamsDetected.toLocaleString(), "+8% this week", true)}
            {card("Avg trust score", `${stats.avgTrustScore} / 100`, "↑ safer overall", false)}
            {card("Users protected", stats.usersProtected.toLocaleString(), "this month", false)}
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
          {/* Your scan history */}
          <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, overflow: "hidden" }}>
            <div style={{ padding: "0.875rem 1.25rem", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>Your scan history</span>
              <div style={{ display: "flex", gap: 8 }}>
                {history.length > 0 && (
                  <button
                    onClick={() => exportHistoryCsv(history, "dashboard-history.csv")}
                    style={{ fontSize: 12, color: "#86efac", background: "rgba(16,185,129,0.12)", border: "1px solid rgba(16,185,129,0.35)", cursor: "pointer", fontFamily: "inherit", padding: "5px 10px", borderRadius: 6 }}
                  >
                    Export CSV
                  </button>
                )}
                {history.length > 0 && (
                  <button
                    onClick={clearHistory}
                    style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", background: "transparent", border: "none", cursor: "pointer", fontFamily: "inherit" }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div>
              {history.length === 0 ? (
                <div style={{ padding: "2rem", textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 13 }}>
                  No scans yet. Check a URL on the home page.
                </div>
              ) : (
                history.slice(0, 8).map((item) => {
                  const color = scoreColor(item.score);
                  const displayText = item.type === "profile"
                    ? `${item.platform.toUpperCase()}:${item.username}`
                    : (item.domain || item.url);
                  const initial = displayText.charAt(0).toUpperCase();
                  return (
                    <div key={item.id} style={{
                      display: "flex", alignItems: "center", gap: 10,
                      padding: "0.625rem 1.25rem", borderBottom: "1px solid rgba(255,255,255,0.04)",
                    }}>
                      <div style={{
                        width: 28, height: 28, borderRadius: 6, flexShrink: 0,
                        background: "rgba(255,255,255,0.06)", display: "flex", alignItems: "center",
                        justifyContent: "center", fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.4)",
                      }}>
                        {initial}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {displayText}
                        </div>
                        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{timeAgo(item.savedAt)}</div>
                      </div>
                      <div style={{ fontSize: 12, padding: "2px 8px", borderRadius: 100, background: `${color}18`, color, flexShrink: 0 }}>
                        {item.score} · {scoreLabel(item.score)}
                      </div>
                      <button
                        onClick={() => deleteFromHistory(item.id)}
                        style={{ background: "transparent", border: "none", cursor: "pointer", color: "rgba(255,255,255,0.2)", padding: 4 }}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Threat categories */}
          {stats && (
            <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, overflow: "hidden" }}>
              <div style={{ padding: "0.875rem 1.25rem", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                <span style={{ fontSize: 14, fontWeight: 500 }}>Threat categories</span>
              </div>
              <div style={{ padding: "1rem 1.25rem" }}>
                {stats.categories.map((c, i) => {
                  const colors = ["#ef4444","#f59e0b","#8b5cf6","#ec4899","#6b7280"];
                  return (
                    <div key={c.label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", width: 80, textAlign: "right", flexShrink: 0 }}>{c.label}</div>
                      <div style={{ flex: 1, height: 8, background: "rgba(255,255,255,0.08)", borderRadius: 4, overflow: "hidden" }}>
                        <div style={{ height: "100%", borderRadius: 4, background: colors[i], width: `${c.pct}%` }} />
                      </div>
                      <div style={{ fontSize: 12, color: colors[i], width: 30, flexShrink: 0 }}>{c.pct}%</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Community threat feed */}
        <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, overflow: "hidden" }}>
          <div style={{ padding: "0.875rem 1.25rem", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>Community threat feed</span>
          </div>
          {reports.map((t) => {
            const color = scoreColor(t.score || 10);
            return (
              <div key={t.id} style={{
                display: "flex", alignItems: "flex-start", gap: 12,
                padding: "0.875rem 1.25rem", borderBottom: "1px solid rgba(255,255,255,0.04)",
              }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8, background: `${color}18`,
                  display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5">
                    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                    <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                  </svg>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginBottom: 3 }}>{t.url}</div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{t.description}</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 100, background: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.5)" }}>{t.category}</span>
                    <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{timeAgo(t.createdAt)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
