const MB = 1024 * 1024;

export const LIMITS = {
  pdfBytes: 150 * MB,
  imageBytes: 50 * MB,
  docxBytes: 50 * MB,
  /** Guards against zip bombs: total size a DOCX may unpack to. */
  docxUnpackedBytes: 500 * MB,
  maxImages: 200,
  /** Images handled in one go by the image tools. */
  maxImageBatch: 50,
  /** Refuse to decode beyond this: a tiny file can claim enormous dimensions. */
  imagePixels: 120_000_000,
  videoBytes: 1024 * MB,
  /** Speech is held in memory while it is processed. */
  videoSeconds: 60 * 60,
  documentBytes: 25 * MB,
  /** Characters the text tools take at once, about 40,000 words. */
  textCharacters: 250_000,
  /** The AI service charges by length, so these keep the tools free for everyone. */
  translateCharacters: 40_000,
  writingCharacters: 7_000,
  proofreadCharacters: 20_000,
  /** Lectures take the most from the free amount that all visitors share. */
  audioBytes: 300 * MB,
  audioSeconds: 40 * 60,
  /** Handwritten pages read in one go. */
  maxPages: 20,
  maxMergeFiles: 50,
  /** Canvas area that current mobile browsers can still allocate. */
  canvasPixels: 16_000_000,
} as const;
