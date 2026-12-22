/** "My report.final.pdf" → "My report.final" */
export function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "") || "document";
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari reads the URL after the click handler returns.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
