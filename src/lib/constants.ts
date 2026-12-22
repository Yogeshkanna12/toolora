const MB = 1024 * 1024;

export const LIMITS = {
  pdfBytes: 150 * MB,
  imageBytes: 50 * MB,
  docxBytes: 50 * MB,
  /** Guards against zip bombs: total size a DOCX may unpack to. */
  docxUnpackedBytes: 500 * MB,
  maxImages: 200,
  maxMergeFiles: 50,
  /** Canvas area that current mobile browsers can still allocate. */
  canvasPixels: 16_000_000,
} as const;
