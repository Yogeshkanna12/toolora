import { CategoryPage } from "@/components/tools/CategoryPage";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Free PDF and document tools",
  description:
    "Six free PDF tools that run in your browser: JPG to PDF, PDF to JPG, merge and split, compress, Word to PDF and PDF to Word.",
  path: "/tools/pdf",
});

const guide = [
  { need: "Send several documents as one attachment", use: "Merge them, then compress the result if it is too large to email." },
  { need: "Hand in photographed pages", use: "Use JPG to PDF. It keeps your page order and turns sideways phone photos upright." },
  { need: "Share only part of a long PDF", use: "Split it by page range, so nobody receives pages they should not see." },
  { need: "Edit a PDF you no longer have the original of", use: "Rebuild it with PDF to Word, tidy it up, and convert it back." },
];

export default function PdfToolsPage() {
  return <CategoryPage id="pdf" guide={guide} />;
}
