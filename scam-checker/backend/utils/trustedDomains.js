// High-trust platforms and domains
export const TRUSTED_DOMAINS = new Set([
  "instagram.com",
  "facebook.com",
  "twitter.com",
  "x.com",
  "linkedin.com",
  "youtube.com",
  "google.com",
  "amazon.com",
  "microsoft.com",
  "apple.com",
  "github.com",
  "reddit.com",
  "wikipedia.org",
  "paypal.com",
  "stripe.com",
  "twitch.tv",
  "discord.com",
  "slack.com",
]);

// Domains with medium trust
export const MEDIUM_TRUST_DOMAINS = new Set([
  "medium.com",
  "quora.com",
  "stackoverflow.com",
  "dev.to",
]);

export const isDomainTrusted = (domain) => {
  return TRUSTED_DOMAINS.has(domain);
};

export const isDomainMediumTrust = (domain) => {
  return MEDIUM_TRUST_DOMAINS.has(domain);
};
