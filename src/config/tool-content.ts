import type { ToolId } from "./tools";

export interface ToolContent {
  /** Used for <title> and Open Graph. */
  seoTitle: string;
  seoDescription: string;
  intro: string;
  steps: { title: string; body: string }[];
}

export const toolContent: Record<ToolId, ToolContent> = {
  "jpg-to-pdf": {
    seoTitle: "JPG to PDF: combine photos into one PDF, free",
    seoDescription:
      "Convert JPG images to a single PDF in your browser. Reorder pages, choose A4, Letter or original size, and set margins. No sign-up and no uploads.",
    intro:
      "Add your photos, put them in order and choose a page size. Each image becomes one page, at its original quality.",
    steps: [
      { title: "Add your images", body: "Drop in JPG or JPEG files, or browse for them. You can add more at any point." },
      { title: "Arrange the pages", body: "Drag the thumbnails, or use the arrow buttons, until the order is right." },
      { title: "Set the page", body: "Pick A4, Letter or fit to image, then the orientation and margin." },
      { title: "Create and download", body: "Your PDF is built on your device and is ready to save straight away." },
    ],
  },
  "pdf-to-jpg": {
    seoTitle: "PDF to JPG: save PDF pages as images, free",
    seoDescription:
      "Convert PDF pages to JPG images in your browser. Choose pages and quality, then download images one by one or as a ZIP. No sign-up and no uploads.",
    intro:
      "Open a PDF, choose the pages you want and pick a quality. Download images one at a time or all together.",
    steps: [
      { title: "Open a PDF", body: "Drop in a file to see a preview of every page." },
      { title: "Choose pages", body: "All pages are selected to begin with. Select or clear pages, or type a range." },
      { title: "Pick a quality", body: "Standard suits screens, High suits most printing and Maximum keeps the finest detail." },
      { title: "Download", body: "Save individual JPGs, or take every page in one ZIP." },
    ],
  },
  "merge-split-pdf": {
    seoTitle: "Merge and split PDF files, free",
    seoDescription:
      "Combine several PDFs into one, or extract and split pages, in your browser. Page previews, ranges and ZIP downloads. No sign-up and no uploads.",
    intro:
      "Join several PDFs in the order you choose, or open one and take out exactly the pages you need.",
    steps: [
      { title: "Choose Merge or Split", body: "Use the switch at the top of the tool." },
      { title: "Add your PDFs", body: "Merging takes two or more files. Splitting works on one file at a time." },
      { title: "Arrange or select", body: "Put files in order, or select pages by clicking previews or typing a range such as 1-3, 8." },
      { title: "Download", body: "You get one combined PDF, or your separate files in a ZIP." },
    ],
  },
  "compress-pdf": {
    seoTitle: "Compress PDF: reduce PDF file size, free",
    seoDescription:
      "Reduce PDF file size in your browser, with an estimate for each level before you start. Text stays sharp and selectable. No sign-up and no uploads.",
    intro:
      "See an estimate for each compression level before you commit. Text stays as text: only images and file structure change.",
    steps: [
      { title: "Open a PDF", body: "The tool checks what is taking up space: images, or everything else." },
      { title: "Compare the levels", body: "Each level shows an estimated size, based on test-compressing images from your own file." },
      { title: "Compress", body: "Every image is only replaced when the new version is actually smaller." },
      { title: "Check and download", body: "See the exact before and after sizes, then save the file." },
    ],
  },
  "word-to-pdf": {
    seoTitle: "Word to PDF: convert DOCX to PDF, free",
    seoDescription:
      "Convert a Word DOCX document to PDF in your browser, with selectable text and embedded fonts. Clear about its limits. No sign-up and no uploads.",
    intro:
      "Convert a DOCX file to a PDF with real, selectable text. Preview the result here before you download it.",
    steps: [
      { title: "Add a DOCX file", body: "Documents from Word, Google Docs and LibreOffice all work, as long as they are saved as .docx." },
      { title: "Convert", body: "Your browser lays out the document, then writes it as a PDF with embedded fonts." },
      { title: "Check the preview", body: "Look over the pages and any notes about parts that were simplified." },
      { title: "Download", body: "Save the finished PDF." },
    ],
  },
  "pdf-to-word": {
    seoTitle: "PDF to Word: convert PDF to editable DOCX, free",
    seoDescription:
      "Rebuild a PDF as an editable Word DOCX in your browser. Recovers paragraphs, headings, lists, simple tables and images. No sign-up and no uploads.",
    intro:
      "Rebuild a PDF as an editable DOCX, with paragraphs, headings, lists, simple tables and images.",
    steps: [
      { title: "Open a PDF", body: "It needs to contain real text. If you can select words in a PDF reader, it will work." },
      { title: "Convert", body: "The tool works out paragraphs, headings and columns from where the text sits on each page." },
      { title: "Review the summary", body: "See what was recovered, and any pages that had no text." },
      { title: "Download and edit", body: "Open the DOCX in Word, Google Docs or LibreOffice." },
    ],
  },
  "compress-image": {
    seoTitle: "Compress images: reduce JPG, PNG and WebP size, free",
    seoDescription:
      "Reduce image file size in your browser, or set a limit such as 200 KB for an upload form. Handles many images at once. No sign-up and no uploads.",
    intro:
      "Make pictures lighter to send and upload. Pick a level, or name the size a form asks for and let the tool find the best quality that fits.",
    steps: [
      { title: "Add your images", body: "Drop in up to 50 JPG, PNG or WebP files." },
      { title: "Choose a level or a limit", body: "Balanced suits most uses. Set a size limit when a website will only accept small files." },
      { title: "Compress", body: "Each image keeps its format. If a new version is not smaller, your original is kept." },
      { title: "Compare and download", body: "See the size before and after, then save one image or all of them in a ZIP." },
    ],
  },
  "resize-image": {
    seoTitle: "Resize images: change width and height, free",
    seoDescription:
      "Resize JPG, PNG and WebP images in your browser by pixels or percentage, with sizes for posts and stories. Handles many at once. No sign-up and no uploads.",
    intro:
      "Set the pixels you need, or scale by percentage. Every image shows its new size before you start.",
    steps: [
      { title: "Add your images", body: "Drop in up to 50 JPG, PNG or WebP files." },
      { title: "Set the size", body: "Type a width, a height or both, use a percentage, or pick a common size." },
      { title: "Choose how it fits", body: "Keep the whole image, or crop it to fill the exact shape." },
      { title: "Download", body: "Save one image, or all of them in a ZIP." },
    ],
  },
  "convert-image": {
    seoTitle: "Convert images: JPG, PNG and WebP, free",
    seoDescription:
      "Convert WebP to JPG, PNG to JPG, JPG to PNG and more in your browser. Handles many images at once. No sign-up and no uploads.",
    intro:
      "Turn pictures into the format a website, form or app will accept.",
    steps: [
      { title: "Add your images", body: "Drop in up to 50 JPG, PNG or WebP files. You can mix formats." },
      { title: "Pick a format", body: "JPG opens everywhere, PNG keeps every pixel, and WebP makes small files for websites." },
      { title: "Convert", body: "Images that already have the chosen format are passed through untouched." },
      { title: "Download", body: "Save one image, or all of them in a ZIP." },
    ],
  },
};
