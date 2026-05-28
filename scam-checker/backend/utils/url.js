export const extractDomain = (url) => {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  }
};

export const isValidUrl = (url) => {
  try {
    new URL(url.startsWith("http") ? url : "https://" + url);
    return true;
  } catch {
    return false;
  }
};
