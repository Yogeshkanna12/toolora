import type { OutputFile } from "../types";

/** Bundles files without recompressing them: JPG and PDF data is already packed. */
export async function zipFiles(files: OutputFile[]): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const file of files) zip.file(file.name, file.blob);
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}
