// ScamChecker — background service worker
// Runs on every tab navigation, fetches trust score, updates badge

// Get API key from Chrome storage or environment
let ANTHROPIC_API_KEY = null;

chrome.storage.sync.get("anthropic_api_key", (result) => {
  if (result.anthropic_api_key) {
    ANTHROPIC_API_KEY = result.anthropic_api_key;
  }
});

const cache = new Map(); // domain -> { score, label, summary, factors }

chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== "complete" || !tab.url) return;
  if (!tab.url.startsWith("http://") && !tab.url.startsWith("https://")) return;

  let domain;
  try {
    domain = new URL(tab.url).hostname.replace(/^www\./, "");
  } catch {
    return;
  }

  // Return from cache if available
  if (cache.has(domain)) {
    const cached = cache.get(domain);
    await updateBadge(tabId, cached.score);
    if (cached.score < 30) {
      chrome.tabs.sendMessage(tabId, { type: "SHOW_WARNING", data: cached }).catch(() => {});
    }
    return;
  }

  // Fetch new analysis
  try {
    const data = await analyzeUrl(tab.url, domain);
    cache.set(domain, data);
    await updateBadge(tabId, data.score);
    if (data.score < 30) {
      chrome.tabs.sendMessage(tabId, { type: "SHOW_WARNING", data }).catch(() => {});
    }
  } catch (err) {
    console.error("ScamChecker analysis failed:", err.message);
  }
});

async function analyzeUrl(url, domain) {
  if (!ANTHROPIC_API_KEY) {
    throw new Error("Anthropic API key not configured. Please set it in extension settings.");
  }

  const prompt = `You are a cybersecurity expert. Analyze this URL and return ONLY a JSON object, no other text.

URL: ${url}
Domain: ${domain}

Return this exact JSON:
{
  "score": <0-100>,
  "label": "<safe|suspicious|dangerous>",
  "summary": "<one sentence>",
  "factors": {
    "ssl": {"status": "<good|warning|bad>", "value": "<text>", "detail": "<text>"},
    "domain_age": {"status": "<good|warning|bad>", "value": "<text>", "detail": "<text>"},
    "url_pattern": {"status": "<good|warning|bad>", "value": "<text>", "detail": "<text>"},
    "reputation": {"status": "<good|warning|bad>", "value": "<text>", "detail": "<text>"}
  },
  "verdict": "<2 sentences>"
}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 600,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  const json = await response.json();
  if (!response.ok) {
    throw new Error(`API error: ${json.error?.message || "Unknown error"}`);
  }
  const text = json.content[0].text;
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("Could not parse response");
  return JSON.parse(match[0]);
}

async function updateBadge(tabId, score) {
  const color =
    score >= 65 ? "#10b981" : score >= 35 ? "#f59e0b" : "#ef4444";
  try {
    await chrome.action.setBadgeText({ tabId, text: String(score) });
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
  } catch {}
}

// Expose cache to popup via message
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "GET_CACHED") {
    const data = cache.get(msg.domain);
    sendResponse(data || null);
  }
  return true;
});
