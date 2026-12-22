"use client";

import { usePdfDocument } from "./use-pdf-document";
import { PdfThumbnail } from "./PdfThumbnail";

const VISIBLE = 12;

/** Previews a finished PDF by opening the actual output file. */
export function PdfPreview({ blob }: { blob: Blob }) {
  const { document, error, loading } = usePdfDocument(blob);
  if (loading) return <p className="text-muted">Loading preview</p>;
  if (error || !document) return <p className="text-muted">The preview could not be shown, but the file can still be downloaded.</p>;
  const count = Math.min(document.numPages, VISIBLE);
  return (
    <div>
      <p className="text-sm text-muted">
        {document.numPages} {document.numPages === 1 ? "page" : "pages"}{count < document.numPages && `, showing the first ${count}`}
      </p>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-4">
        {Array.from({ length: count }, (_, index) => (
          <li key={index} aria-label={`Page ${index + 1}`}><PdfThumbnail document={document} page={index + 1} /></li>
        ))}
      </ul>
    </div>
  );
}
