export const getStats = (req, res) => {
  res.json({
    urlsScannedToday: 14382,
    scamsDetected: 2847,
    avgTrustScore: 61,
    usersProtected: 9214,
    categories: [
      { label: "Phishing", pct: 38 },
      { label: "Fake shops", pct: 27 },
      { label: "Malware", pct: 18 },
      { label: "Crypto scam", pct: 11 },
      { label: "Other", pct: 6 },
    ],
    topOrigins: [
      { country: "Nigeria", flag: "🇳🇬", count: 234 },
      { country: "Russia", flag: "🇷🇺", count: 198 },
      { country: "China", flag: "🇨🇳", count: 165 },
      { country: "India", flag: "🇮🇳", count: 112 },
      { country: "Brazil", flag: "🇧🇷", count: 87 },
    ],
  });
};
