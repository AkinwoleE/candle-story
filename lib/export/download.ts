export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export function slugFile(symbol: string, range: string): string {
  return `${symbol.toLowerCase()}-${range}`.replace(/[^a-z0-9.-]+/g, "");
}
