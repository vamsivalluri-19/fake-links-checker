// Simple in-memory cache with TTL
// Replace with Redis for production: npm install redis
const cache = new Map();

export const getCache = (key) => {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
};

export const setCache = (key, value, ttlSeconds = 3600) => {
  cache.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
};

export const deleteCache = (key) => {
  cache.delete(key);
};

export const clearCache = () => {
  cache.clear();
};

// Auto-cleanup expired entries every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (now > entry.expiresAt) cache.delete(key);
  }
}, 10 * 60 * 1000);
