export interface OutputFile {
  name: string;
  blob: Blob;
}

/** Bundles files without recompressing them: image and PDF data is already packed. */
export async function zipFiles(files: OutputFile[]): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const file of files) zip.file(file.name, file.blob);
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}

/** Two files in one ZIP cannot share a name: "photo.jpg" becomes "photo-2.jpg". */
export function uniqueNames<T extends OutputFile>(files: T[]): T[] {
  const used = new Set<string>();
  return files.map((file) => {
    const dot = file.name.lastIndexOf(".");
    const [stem, extension] = dot > 0 ? [file.name.slice(0, dot), file.name.slice(dot)] : [file.name, ""];
    let name = file.name;
    for (let count = 2; used.has(name.toLowerCase()); count++) name = `${stem}-${count}${extension}`;
    used.add(name.toLowerCase());
    return { ...file, name };
  });
}
