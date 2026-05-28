// ScamChecker content script — injected into every page
// Shows a warning banner at the top of dangerous sites

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "SHOW_WARNING") {
    showWarningBanner(msg.data);
  }
});

function showWarningBanner(data) {
  // Don't show twice
  if (document.getElementById("scamchecker-banner")) return;

  const score = data.score;
  const banner = document.createElement("div");
  banner.id = "scamchecker-banner";
  banner.style.cssText = `
    position: fixed;
    top: 0; left: 0; right: 0;
    z-index: 2147483647;
    background: #7f1d1d;
    color: #fff;
    padding: 12px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 14px;
    line-height: 1.4;
    box-shadow: 0 2px 12px rgba(0,0,0,0.4);
    gap: 16px;
  `;

  banner.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fca5a5" stroke-width="2.5">
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
        <line x1="12" y1="9" x2="12" y2="13"/>
        <line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
      <div>
        <strong>ScamChecker Warning:</strong>
        This site scored <strong>${score}/100</strong> — ${data.summary || "potential scam detected."}
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-shrink:0;">
      <button id="sc-leave" style="
        background:#dc2626;color:#fff;border:none;
        padding:7px 16px;border-radius:6px;cursor:pointer;
        font-size:13px;font-weight:600;font-family:inherit;
      ">Leave site</button>
      <button id="sc-dismiss" style="
        background:transparent;color:#fca5a5;border:1px solid rgba(252,165,165,0.3);
        padding:7px 16px;border-radius:6px;cursor:pointer;
        font-size:13px;font-family:inherit;
      ">Dismiss</button>
    </div>
  `;

  document.body.prepend(banner);

  document.getElementById("sc-leave").onclick = () => {
    history.back();
  };
  document.getElementById("sc-dismiss").onclick = () => {
    banner.remove();
  };
}
