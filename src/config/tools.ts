import type { CategoryId } from "./categories";

export type ToolId =
  | "jpg-to-pdf"
  | "pdf-to-jpg"
  | "merge-split-pdf"
  | "compress-pdf"
  | "word-to-pdf"
  | "pdf-to-word"
  | "compress-image"
  | "resize-image"
  | "convert-image";

/**
 * Everything the dashboard, search, navigation and sitemap need to know about
 * a tool. To add one: extend ToolId, add an entry here, an icon in
 * components/tools/ToolIcon.tsx, page copy in config/tool-content.ts, and a route.
 */
export interface Tool {
  id: ToolId;
  name: string;
  description: string;
  category: CategoryId;
  href: string;
  /** Short labels for the "from → to" signature on tool cards. */
  from: string;
  to: string;
  keywords: string[];
  /** ISO date the tool shipped. Drives "Recently added" and the sitemap. */
  addedAt: string;
  /** Hand-picked for the "Popular tools" shelf. Not based on usage data. */
  featured: boolean;
  related: ToolId[];
}

export const tools: Tool[] = [
  {
    id: "jpg-to-pdf",
    name: "JPG to PDF",
    description: "Turn one or many JPG photos into a single, tidy PDF.",
    category: "pdf",
    href: "/tools/pdf/jpg-to-pdf",
    from: "JPG",
    to: "PDF",
    keywords: ["jpeg", "image", "photo", "picture", "scan", "convert", "combine images"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["pdf-to-jpg", "compress-image", "compress-pdf"],
  },
  {
    id: "pdf-to-jpg",
    name: "PDF to JPG",
    description: "Save any page of a PDF as a crisp JPG image.",
    category: "pdf",
    href: "/tools/pdf/pdf-to-jpg",
    from: "PDF",
    to: "JPG",
    keywords: ["jpeg", "image", "photo", "picture", "export pages", "convert", "zip"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["jpg-to-pdf", "merge-split-pdf", "pdf-to-word"],
  },
  {
    id: "merge-split-pdf",
    name: "Merge & Split PDF",
    description: "Join PDFs in any order, or pull out just the pages you need.",
    category: "pdf",
    href: "/tools/pdf/merge-split-pdf",
    from: "PDF",
    to: "PDF",
    keywords: ["combine", "join", "separate", "extract pages", "divide", "remove pages", "merger", "splitter"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["compress-pdf", "jpg-to-pdf", "pdf-to-jpg"],
  },
  {
    id: "compress-pdf",
    name: "Compress PDF",
    description: "Make a PDF smaller, with an honest estimate before you start.",
    category: "pdf",
    href: "/tools/pdf/compress-pdf",
    from: "PDF",
    to: "Smaller",
    keywords: ["reduce", "size", "shrink", "smaller", "optimize", "compressor", "email", "mb"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["merge-split-pdf", "pdf-to-jpg", "word-to-pdf"],
  },
  {
    id: "word-to-pdf",
    name: "Word to PDF",
    description: "Convert a DOCX document to a PDF with real, selectable text.",
    category: "pdf",
    href: "/tools/pdf/word-to-pdf",
    from: "DOCX",
    to: "PDF",
    keywords: ["doc", "docx", "document", "convert", "microsoft", "resume", "cv"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["pdf-to-word", "compress-pdf", "merge-split-pdf"],
  },
  {
    id: "pdf-to-word",
    name: "PDF to Word",
    description: "Rebuild a text PDF as an editable DOCX document.",
    category: "pdf",
    href: "/tools/pdf/pdf-to-word",
    from: "PDF",
    to: "DOCX",
    keywords: ["doc", "docx", "document", "convert", "edit", "editable", "microsoft"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["word-to-pdf", "merge-split-pdf", "pdf-to-jpg"],
  },
  {
    id: "compress-image",
    name: "Image Compressor",
    description: "Shrink JPG, PNG and WebP images, or hit an exact size limit.",
    category: "image",
    href: "/tools/image/compress-image",
    from: "Image",
    to: "Smaller",
    keywords: ["reduce", "size", "photo", "picture", "smaller", "jpg", "jpeg", "png", "webp", "kb", "mb", "limit", "optimize"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["resize-image", "convert-image", "jpg-to-pdf"],
  },
  {
    id: "resize-image",
    name: "Image Resizer",
    description: "Change image dimensions for forms, sites and social posts.",
    category: "image",
    href: "/tools/image/resize-image",
    from: "Image",
    to: "New size",
    keywords: ["resize", "dimensions", "crop", "scale", "photo", "picture", "pixels", "width", "height", "instagram", "square", "enlarge", "jpg", "png", "webp"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["compress-image", "convert-image", "jpg-to-pdf"],
  },
  {
    id: "convert-image",
    name: "Image Converter",
    description: "Switch pictures between JPG, PNG and WebP.",
    category: "image",
    href: "/tools/image/convert-image",
    from: "Image",
    to: "JPG, PNG, WebP",
    keywords: ["convert", "format", "change", "photo", "picture", "jpeg", "png to jpg", "webp to jpg", "jpg to png", "webp to png", "jpg to webp", "png to webp"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["compress-image", "resize-image", "pdf-to-jpg"],
  },
];

export function getTool(id: ToolId): Tool {
  const tool = tools.find((item) => item.id === id);
  if (!tool) throw new Error(`Unknown tool: ${id}`);
  return tool;
}

export const toolsByCategory = (id: CategoryId) =>
  tools.filter((tool) => tool.category === id);

/** Newest first. Tools are added at the end of the list, so that settles ties. */
export const recentTools = [...tools].reverse().sort((a, b) => b.addedAt.localeCompare(a.addedAt));
