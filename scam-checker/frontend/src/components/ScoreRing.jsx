export default function ScoreRing({ score, size = 100, invertColors = false }) {
  const r = 40;
  const circ = 2 * Math.PI * r;
  const filled = (score / 100) * circ;
  // Website: higher score = safer (green). Profile: higher score = more fake (red).
  const color = invertColors
    ? (score >= 61 ? "#ef4444" : score >= 31 ? "#f59e0b" : "#10b981")
    : (score >= 65 ? "#10b981" : score >= 35 ? "#f59e0b" : "#ef4444");

  return (
    <div style={{ width: size, height: size, position: "relative", flexShrink: 0 }}>
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        style={{ transform: "rotate(-90deg)" }}
      >
        <circle
          cx="50" cy="50" r={r}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="8"
        />
        <circle
          cx="50" cy="50" r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={`${filled} ${circ}`}
          strokeLinecap="round"
        />
      </svg>
      <div style={{
        position: "absolute", inset: 0,
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
      }}>
        <span style={{ fontSize: size * 0.26, fontWeight: 700, color, lineHeight: 1 }}>{score}</span>
        <span style={{ fontSize: size * 0.11, color: "rgba(255,255,255,0.3)" }}>/100</span>
      </div>
    </div>
  );
}
