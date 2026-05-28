import { useState } from "react";
import { exportHistoryCsv } from "../services/historyExport.js";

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

export default function HistoryPanel({ history, onDelete, onClear, onRecheck, onClose }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = history.filter((item) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "safe" && item.score >= 65) ||
      (filter === "suspicious" && item.score >= 35 && item.score < 65) ||
      (filter === "dangerous" && item.score < 35);
    const searchText = search.toLowerCase();
    const matchesSearch = item.type === "profile"
      ? `${item.platform}:${item.username}`.toLowerCase().includes(searchText)
      : item.url?.toLowerCase().includes(searchText);
    return matchesFilter && matchesSearch;
  });

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 40,
        }}
      />

      {/* Panel */}
      <div style={{
        position: "fixed", top: 0, right: 0, bottom: 0, width: "min(420px, 100vw)",
        background: "#0f0f17", borderLeft: "1px solid rgba(255,255,255,0.1)",
        zIndex: 50, display: "flex", flexDirection: "column",
        animation: "slide-up 0.25s ease",
      }}>
        {/* Header */}
        <div style={{
          padding: "1.25rem 1.5rem", borderBottom: "1px solid rgba(255,255,255,0.08)",
          display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          <div>
            <div style={{ fontWeight: 500, fontSize: 15 }}>Scan history</div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", marginTop: 2 }}>
              {history.length} scan{history.length !== 1 ? "s" : ""} saved locally
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {history.length > 0 && (
              <button
                onClick={() => exportHistoryCsv(history)}
                style={{
                  background: "rgba(16,185,129,0.12)",
                  border: "1px solid rgba(16,185,129,0.35)",
                  color: "#86efac", fontSize: 12, padding: "5px 10px",
                  borderRadius: 6, cursor: "pointer", fontFamily: "inherit",
                }}
              >
                Export CSV
              </button>
            )}
            {history.length > 0 && (
              <button
                onClick={onClear}
                style={{
                  background: "transparent", border: "1px solid rgba(239,68,68,0.3)",
                  color: "rgba(239,68,68,0.7)", fontSize: 12, padding: "5px 10px",
                  borderRadius: 6, cursor: "pointer", fontFamily: "inherit",
                }}
              >
                Clear all
              </button>
            )}
            <button
              onClick={onClose}
              style={{
                background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
                color: "rgba(255,255,255,0.6)", width: 30, height: 30, borderRadius: 7,
                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Search */}
        <div style={{ padding: "0.875rem 1.5rem", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <div style={{
            display: "flex", alignItems: "center", gap: 8,
            background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 8, padding: "0.5rem 0.75rem",
          }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2">
              <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search URLs..."
              style={{
                background: "transparent", border: "none", outline: "none",
                color: "#fff", fontSize: 13, flex: 1, fontFamily: "inherit",
              }}
            />
          </div>
        </div>

        {/* Filter chips */}
        <div style={{ display: "flex", gap: 6, padding: "0.75rem 1.5rem", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          {["all", "safe", "suspicious", "dangerous"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                fontSize: 12, padding: "3px 10px", borderRadius: 100,
                border: "1px solid",
                borderColor: filter === f ? "rgba(255,255,255,0.25)" : "rgba(255,255,255,0.1)",
                background: filter === f ? "rgba(255,255,255,0.1)" : "transparent",
                color: filter === f ? "#fff" : "rgba(255,255,255,0.4)",
                cursor: "pointer", textTransform: "capitalize", fontFamily: "inherit",
              }}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Summary stats */}
        {history.length > 0 && (
          <div style={{ display: "flex", gap: 1, background: "rgba(255,255,255,0.04)" }}>
            {[
              { label: "Safe", count: history.filter(i => i.score >= 65).length, color: "#10b981" },
              { label: "Suspicious", count: history.filter(i => i.score >= 35 && i.score < 65).length, color: "#f59e0b" },
              { label: "Dangerous", count: history.filter(i => i.score < 35).length, color: "#ef4444" },
            ].map((s) => (
              <div key={s.label} style={{ flex: 1, padding: "0.625rem", textAlign: "center" }}>
                <div style={{ fontSize: 18, fontWeight: 600, color: s.color }}>{s.count}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* List */}
        <div style={{ flex: 1, overflowY: "auto" }}>
          {filtered.length === 0 ? (
            <div style={{ padding: "3rem 1.5rem", textAlign: "center" }}>
              <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 14 }}>
                {history.length === 0 ? "No scans yet. Check a URL to get started." : "No results match your filter."}
              </div>
            </div>
          ) : (
            filtered.map((item) => {
              const color = scoreColor(item.score);
              const displayText = item.type === "profile"
                ? `${item.platform.toUpperCase()}:${item.username}`
                : (item.domain || item.url);
              const initial = displayText.charAt(0).toUpperCase();
              const recheckValue = item.type === "profile"
                ? `${item.platform}.com/${item.username}`
                : item.url;
              return (
                <div
                  key={item.id}
                  style={{
                    display: "flex", alignItems: "center", gap: 12,
                    padding: "0.875rem 1.5rem",
                    borderBottom: "1px solid rgba(255,255,255,0.05)",
                  }}
                >
                  {/* Favicon placeholder */}
                  <div style={{
                    width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                    background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,0.4)",
                  }}>
                    {initial}
                  </div>

                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 13, fontWeight: 500,
                      fontFamily: "monospace", whiteSpace: "nowrap",
                      overflow: "hidden", textOverflow: "ellipsis",
                    }}>
                      {displayText}
                    </div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", marginTop: 2 }}>
                      {timeAgo(item.savedAt)}
                    </div>
                  </div>

                  {/* Score */}
                  <div style={{
                    fontSize: 12, fontWeight: 500, padding: "3px 9px", borderRadius: 100,
                    background: `${color}18`, color, border: `1px solid ${color}30`,
                    flexShrink: 0,
                  }}>
                    {item.score} · {scoreLabel(item.score)}
                  </div>

                  {/* Actions */}
                  <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                    <button
                      onClick={() => onRecheck(recheckValue)}
                      title="Re-check"
                      style={{
                        width: 26, height: 26, borderRadius: 6, background: "transparent",
                        border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        color: "rgba(255,255,255,0.4)",
                      }}
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                      </svg>
                    </button>
                    <button
                      onClick={() => onDelete(item.id)}
                      title="Delete"
                      style={{
                        width: 26, height: 26, borderRadius: 6, background: "transparent",
                        border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        color: "rgba(255,255,255,0.3)",
                      }}
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" />
                      </svg>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
