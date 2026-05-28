const csvEscape = (value) => {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
};

const downloadTextFile = (fileName, content, mimeType) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

const buildRow = (item) => [
  item.id,
  item.savedAt,
  item.type || "website",
  item.platform || "",
  item.username || "",
  item.domain || "",
  item.url || "",
  item.score ?? "",
  item.summary || item.verdict || "",
].map(csvEscape).join(",");

export const exportHistoryCsv = (history = [], fileName = "scamchecker-history.csv") => {
  const rows = [
    ["id", "savedAt", "type", "platform", "username", "domain", "url", "score", "summary"].join(","),
    ...history.map(buildRow),
  ];

  downloadTextFile(fileName, rows.join("\n"), "text/csv;charset=utf-8");
};