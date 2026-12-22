/**
 * A hidden document used only to measure layout. The sandbox has no
 * `allow-scripts`, so nothing inside a DOCX can execute.
 */
export async function createLayoutFrame(): Promise<{ frame: Document; dispose: () => void }> {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("sandbox", "allow-same-origin");
  iframe.setAttribute("aria-hidden", "true");
  iframe.tabIndex = -1;
  iframe.style.cssText = "position:fixed;left:-20000px;top:0;width:3000px;height:2000px;border:0;visibility:hidden;pointer-events:none";
  const loaded = new Promise<void>((resolve) => iframe.addEventListener("load", () => resolve(), { once: true }));
  iframe.srcdoc = "<!doctype html><html><head></head><body style='margin:0'></body></html>";
  document.body.append(iframe);
  await loaded;
  const frame = iframe.contentDocument;
  if (!frame) {
    iframe.remove();
    throw new Error("Layout frame unavailable");
  }
  return { frame, dispose: () => iframe.remove() };
}
