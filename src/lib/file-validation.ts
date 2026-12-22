import { LIMITS } from "./constants";
import { formatSize } from "./format-size";
import { sniffImage } from "./image-info";

export type FileKind = "pdf" | "jpg" | "image" | "docx" | "video" | "document";

interface KindRule {
  label: string;
  extensions: string[];
  mimeTypes: string[];
  maxBytes: number;
}

export const FILE_KINDS: Record<FileKind, KindRule> = {
  pdf: { label: "PDF", extensions: [".pdf"], mimeTypes: ["application/pdf", "application/x-pdf"], maxBytes: LIMITS.pdfBytes },
  jpg: { label: "JPG", extensions: [".jpg", ".jpeg"], mimeTypes: ["image/jpeg", "image/jpg", "image/pjpeg"], maxBytes: LIMITS.imageBytes },
  image: {
    label: "JPG, PNG or WebP",
    extensions: [".jpg", ".jpeg", ".png", ".webp"],
    mimeTypes: ["image/jpeg", "image/jpg", "image/pjpeg", "image/png", "image/webp"],
    maxBytes: LIMITS.imageBytes,
  },
  docx: {
    label: "DOCX",
    extensions: [".docx"],
    mimeTypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    maxBytes: LIMITS.docxBytes,
  },
  video: {
    label: "video",
    extensions: [".mp4", ".mov", ".m4v", ".webm", ".mkv"],
    mimeTypes: ["video/mp4", "video/quicktime", "video/x-m4v", "video/webm", "video/x-matroska", "video/matroska"],
    maxBytes: LIMITS.videoBytes,
  },
  document: {
    label: "TXT, DOCX, PDF or Markdown",
    extensions: [".txt", ".docx", ".pdf", ".md"],
    mimeTypes: ["text/plain", "text/markdown", "text/x-markdown", "application/pdf", "application/x-pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    maxBytes: LIMITS.documentBytes,
  },
};

export const acceptAttribute = (kind: FileKind) =>
  [...FILE_KINDS[kind].extensions, ...FILE_KINDS[kind].mimeTypes].join(",");

export interface RejectedFile {
  name: string;
  reason: string;
}

/**
 * Checks name, MIME type, size and, most importantly, the file's first bytes.
 * Returns null when the file is acceptable, otherwise a reason for the user.
 */
export async function validateFile(file: File, kind: FileKind): Promise<string | null> {
  const rule = FILE_KINDS[kind];
  const name = file.name.toLowerCase();
  if (kind === "document" && file.size <= rule.maxBytes) {
    if (name.endsWith(".pdf")) return validateFile(file, "pdf");
    if (/\.docx?$/.test(name)) return validateFile(file, "docx");
  }
  if (file.size === 0) return "This file is empty.";
  if (kind === "docx" && name.endsWith(".doc")) {
    return "Older .doc files are not supported. Open it in Word, Google Docs or LibreOffice and save it as .docx.";
  }
  if (kind === "image" && /\.hei[cf]$/.test(name)) {
    return "HEIC photos are not supported yet. On an iPhone, share the photo as JPG, or set Camera, Formats to Most Compatible.";
  }
  const extensionOk = rule.extensions.some((extension) => name.endsWith(extension));
  // Some systems report no type, or a generic one, for perfectly good files.
  const mimeOk = rule.mimeTypes.includes(file.type) || file.type === "" || file.type === "application/octet-stream";
  if (!extensionOk || !mimeOk) return `This is not a ${rule.label} file.`;
  if (file.size > rule.maxBytes) {
    return `This file is ${formatSize(file.size)}. The limit is ${formatSize(rule.maxBytes)}.`;
  }

  let head: Uint8Array;
  try {
    head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  } catch {
    return "Your browser could not read this file. It may have been moved or deleted.";
  }

  if (kind === "pdf" && !latin1(head).includes("%PDF-")) {
    return "This file is named .pdf, but its contents are not a PDF. It may be damaged.";
  }
  if (kind === "jpg" && sniffImage(head) !== "jpg") {
    return "This file is named .jpg, but its contents are not a JPG image. It may be damaged or in another format.";
  }
  if (kind === "image" && !sniffImage(head)) {
    return "This file has an image name, but its contents are not a JPG, PNG or WebP image. It may be damaged.";
  }
  if (kind === "video" && !(latin1(head.subarray(4, 8)) === "ftyp" || /^(moov|mdat|wide|free)$/.test(latin1(head.subarray(4, 8))) || (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3))) {
    return "This file has a video name, but its contents are not an MP4, MOV, WebM or MKV video. It may be damaged.";
  }
  if (kind === "docx") return validateDocx(file, head);
  // UTF-16 text has zero bytes too, but starts with a mark that says so.
  if (kind === "document" && head.includes(0) && !(head[0] === 0xff && head[1] === 0xfe) && !(head[0] === 0xfe && head[1] === 0xff)) {
    return "This file has a text name, but its contents are not text. It may be damaged.";
  }
  return null;
}

const latin1 = (bytes: Uint8Array) => String.fromCharCode(...bytes);

async function validateDocx(file: File, head: Uint8Array): Promise<string | null> {
  // OLE container: an old .doc with the wrong name, or an encrypted DOCX.
  if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0) {
    return "This document is either password-protected or in the older .doc format. Save an unprotected .docx copy and try again.";
  }
  const damaged = "This file is named .docx, but its contents are not a Word document. It may be damaged.";
  if (!(head[0] === 0x50 && head[1] === 0x4b)) return damaged;
  const entries = readZipDirectory(new Uint8Array(await file.arrayBuffer()));
  if (!entries?.some((entry) => entry.name === "word/document.xml")) return damaged;
  const unpacked = entries.reduce((sum, entry) => sum + entry.size, 0);
  if (unpacked > LIMITS.docxUnpackedBytes) return "This document unpacks to more data than a browser can handle safely.";
  return null;
}

/** Reads names and unpacked sizes from a ZIP without unpacking anything. */
export function readZipDirectory(bytes: Uint8Array): { name: string; size: number }[] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) return null;
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const entries: { name: string; size: number }[] = [];
  const decoder = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) return null;
    const nameLength = view.getUint16(offset + 28, true);
    entries.push({
      name: decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength)),
      size: view.getUint32(offset + 24, true),
    });
    offset += 46 + nameLength + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
  return entries;
}

export async function validateFiles(files: File[], kind: FileKind) {
  const accepted: File[] = [];
  const rejected: RejectedFile[] = [];
  for (const file of files) {
    const reason = await validateFile(file, kind);
    if (reason) rejected.push({ name: file.name, reason });
    else accepted.push(file);
  }
  return { accepted, rejected };
}
