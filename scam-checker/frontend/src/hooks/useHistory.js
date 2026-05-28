import { useState, useEffect } from "react";

const STORAGE_KEY = "scamchecker_history";
const MAX_ITEMS = 100;

export function useHistory() {
  const [history, setHistory] = useState([]);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setHistory(JSON.parse(raw));
    } catch {
      setHistory([]);
    }
  }, []);

  // Save a new scan result (works for both website and profile scans)
  const saveToHistory = (result) => {
    setHistory((prev) => {
      // Deduplicate by domain (website) or username+platform (profile)
      const key = result.type === "profile"
        ? `${result.platform}:${result.username}`
        : result.domain;
      const filtered = prev.filter((item) => {
        const itemKey = item.type === "profile"
          ? `${item.platform}:${item.username}`
          : item.domain;
        return itemKey !== key;
      });
      const updated = [
        {
          ...result,
          savedAt: new Date().toISOString(),
          id: `${key}-${Date.now()}`,
        },
        ...filtered,
      ].slice(0, MAX_ITEMS);

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // localStorage full or unavailable
      }
      return updated;
    });
  };

  // Delete one entry by id
  const deleteFromHistory = (id) => {
    setHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Clear all history
  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  return { history, saveToHistory, deleteFromHistory, clearHistory };
}
