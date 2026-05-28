// popup.js — drives the extension popup UI

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return;

  let domain;
  try {
    domain = new URL(tab.url).hostname.replace(/^www\./, "");
  } catch {
    return;
  }

  document.getElementById("siteName").textContent = domain;
  document.getElementById("siteUrl").textContent = tab.url.length > 40 ? tab.url.slice(0, 40) + "..." : tab.url;

  // Ask background for cached result
  chrome.runtime.sendMessage({ type: "GET_CACHED", domain }, (data) => {
    if (data) {
      renderResult(data);
    } else {
      // Still analyzing — poll after a moment
      setTimeout(() => {
        chrome.runtime.sendMessage({ type: "GET_CACHED", domain }, (d) => {
          if (d) renderResult(d);
          else renderPending();
        });
      }, 2000);
    }
  });

  document.getElementById("btnFullReport").onclick = () => {
    chrome.tabs.create({ url: `https://scamchecker.app/result?url=${encodeURIComponent(tab.url)}` });
  };
  document.getElementById("btnReport").onclick = () => {
    chrome.tabs.create({ url: `https://scamchecker.app/report?url=${encodeURIComponent(tab.url)}` });
  };
}

function scoreColor(s) {
  return s >= 65 ? "#10b981" : s >= 35 ? "#f59e0b" : "#ef4444";
}
function scoreLabel(s) {
  return s >= 65 ? "Safe" : s >= 35 ? "Suspicious" : "Dangerous";
}

function renderResult(data) {
  document.getElementById("loadingSpinner").style.display = "none";
  document.getElementById("scoreContent").style.display = "flex";

  const score = data.score;
  const color = scoreColor(score);
  const circ = 2 * Math.PI * 38;
  const filled = (score / 100) * circ;

  document.getElementById("scoreNum").textContent = score;
  document.getElementById("scoreNum").style.color = color;
  document.getElementById("scoreLabel").textContent = scoreLabel(score);
  document.getElementById("scoreLabel").style.color = color;
  document.getElementById("scoreSummary").textContent = data.summary || "";

  const arc = document.getElementById("scoreArc");
  arc.setAttribute("stroke", color);
  arc.setAttribute("stroke-dasharray", `${filled} ${circ}`);

  // Factors
  if (data.factors) {
    const list = document.getElementById("factorsList");
    list.innerHTML = Object.entries(data.factors).map(([key, val]) => {
      const dotColor = val.status === "good" ? "#10b981" : val.status === "warning" ? "#f59e0b" : "#ef4444";
      const label = key.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
      return `
        <div class="factor-row">
          <span class="factor-name">${label}</span>
          <span class="factor-val">
            <span class="dot" style="background:${dotColor}"></span>
            <span style="color:${dotColor}">${val.value || "—"}</span>
          </span>
        </div>`;
    }).join("");
  }
}

function renderPending() {
  document.getElementById("loadingSpinner").querySelector(".loading-text").textContent =
    "Still analyzing... check back shortly.";
}

init();
