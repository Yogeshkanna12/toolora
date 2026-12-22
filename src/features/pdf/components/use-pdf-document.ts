"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useState } from "react";
import { toUserMessage } from "@/lib/errors";
import { closePdf, openPdf } from "../utils/pdfjs";

interface Opened {
  source: Blob;
  document?: PDFDocumentProxy;
  error?: string;
}

/** Opens a PDF for display and frees it when the file changes or the page closes. */
export function usePdfDocument(source: Blob | null) {
  const [opened, setOpened] = useState<Opened | null>(null);

  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    let document: PDFDocumentProxy | undefined;
    openPdf(source).then(
      (result) => {
        if (cancelled) return closePdf(result);
        document = result;
        setOpened({ source, document });
      },
      (error) => {
        if (!cancelled) setOpened({ source, error: toUserMessage(error) });
      },
    );
    return () => {
      cancelled = true;
      closePdf(document);
      setOpened(null);
    };
  }, [source]);

  // Ignore a result that belongs to a previous file.
  const current = source && opened?.source === source ? opened : null;
  return { document: current?.document ?? null, error: current?.error ?? null, loading: Boolean(source) && !current };
}
