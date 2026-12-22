import type { ToolId } from "./tools";

export interface ToolContent {
  /** Used for <title> and Open Graph. */
  seoTitle: string;
  seoDescription: string;
  intro: string;
  steps: { title: string; body: string }[];
  /** Honest notes on what the tool does not do well. */
  limits: string[];
  faqs: { question: string; answer: string }[];
}

const localProcessing =
  "No. The conversion runs inside your browser, and the site's security policy blocks it from sending your file to another server. Closing or resetting the page discards everything.";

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
    limits: [
      "Only JPG and JPEG images are accepted for now.",
      "Images are placed without recompression, so large photos make a large PDF. Use Compress PDF afterwards if you need a smaller file.",
    ],
    faqs: [
      { question: "Will my photos lose quality?", answer: "No. The original JPG data is placed in the PDF as it is, without being compressed again." },
      { question: "My phone photos often appear sideways. Does this fix them?", answer: "Yes. The tool reads the orientation your phone saved with the photo and turns the page content to match." },
      { question: "Are my images uploaded?", answer: localProcessing },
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
    limits: [
      "Password-protected PDFs need to be unlocked in a PDF reader first.",
      "Very large pages may be drawn slightly below the chosen resolution so that your browser does not run out of memory. The tool tells you when that happens.",
    ],
    faqs: [
      { question: "Which quality should I choose?", answer: "High, at 200 dots per inch, is a good default. Choose Maximum for small print or detailed drawings, and Standard when you need small files." },
      { question: "Can I convert only one page?", answer: "Yes. Clear the selection and choose the page you want, or type its number in the page range box." },
      { question: "Is my PDF uploaded?", answer: localProcessing },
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
    limits: [
      "Interactive form fields and bookmarks may not carry over to the new file. Page content, including text and images, does.",
      "Digital signatures stop being valid once pages are moved to a new file. This is true of any tool that edits a signed PDF.",
      "Password-protected PDFs need to be unlocked in a PDF reader first.",
    ],
    faqs: [
      { question: "Does merging reduce quality?", answer: "No. Pages are copied as they are, so text stays selectable and images keep their resolution." },
      { question: "How do I write page ranges?", answer: "Separate pages with commas and use a hyphen for ranges. For example, 1-3, 5, 8-10 selects seven pages." },
      { question: "Are my files uploaded?", answer: localProcessing },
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
    limits: [
      "PDFs made mostly of text are usually compact already. Expect little change, and sometimes none.",
      "Images in print-specific formats (CMYK, JPEG 2000, fax-style black and white) are left untouched to keep them accurate.",
      "Compressing a signed PDF makes its digital signature invalid.",
    ],
    faqs: [
      { question: "Why did my PDF barely shrink?", answer: "It was probably efficient to begin with. Most of the savings come from photos and scans, so a document made of text and simple graphics has little left to remove." },
      { question: "Will text become blurry?", answer: "No. Text is never turned into an image. The exception is a scanned document, where the text already is an image. Use Light for those." },
      { question: "Is my PDF uploaded?", answer: localProcessing },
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
    limits: [
      "This is not Microsoft Word's own layout engine. Line and page breaks can fall in slightly different places.",
      "Fonts are replaced with close free equivalents. Calibri, Cambria, Arial, Times New Roman and Courier New have equivalents with matching widths; other fonts will look different.",
      "Charts, SmartArt and drawn shapes are left out. Text boxes, multi-column pages and equations are simplified. The tool tells you when your document contains any of these.",
      "Older .doc files are not supported. Open them in Word, Google Docs or LibreOffice and save as .docx first.",
    ],
    faqs: [
      { question: "Will the PDF look exactly like my Word document?", answer: "Simple documents such as letters, reports and CVs usually come out very close. Complex layouts can shift. For an exact copy, use Save as PDF inside Word itself." },
      { question: "Can I select and search the text?", answer: "Yes. Text is written as real text with embedded fonts. Characters our fonts do not cover, such as Chinese, Arabic or Hindi, are drawn as sharp images instead, and cannot be selected." },
      { question: "Is my document uploaded?", answer: localProcessing },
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
    limits: [
      "A PDF stores positions, not paragraphs, so structure has to be inferred. Expect to tidy up complex layouts.",
      "Scanned pages contain pictures of text. This tool does not read text from images (OCR), and tells you when it finds such pages.",
      "Text colour, drawn lines and shapes, form fields and links are not carried over.",
    ],
    faqs: [
      { question: "Will the Word file look the same as the PDF?", answer: "It will be close for simple pages and rougher for designed layouts. The goal is a document you can edit, rather than a perfect visual copy." },
      { question: "Why does it say there is no text in my PDF?", answer: "It is most likely a scan or a set of photos. Those need text recognition, which this tool does not do yet." },
      { question: "Is my PDF uploaded?", answer: localProcessing },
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
    limits: [
      "PNG files shrink by using fewer colours. Screenshots and logos hold up very well; a photo saved as PNG shrinks far more if you convert it to JPG or WebP.",
      "To reach a very low size limit, the tool may also reduce the width and height. It tells you when it does.",
      "Animated images are not supported.",
      "Safari cannot create WebP files yet, so WebP images need another browser or a conversion to JPG.",
    ],
    faqs: [
      { question: "Will I see a difference?", answer: "At Light and Balanced, usually only by zooming in. Strong softens fine detail such as hair and grass. Your original file is never changed." },
      { question: "How does the size limit work?", answer: "The tool tries several qualities and keeps the best one that fits. It counts 1 KB as 1000 bytes, the stricter definition, so the result passes on sites that count either way." },
      { question: "Does it remove the location from my photos?", answer: "Yes, every newly made image is saved without camera details or location. The exception is an image that was kept as it is, because that is your original file." },
      { question: "Are my images uploaded?", answer: localProcessing },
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
    limits: [
      "Making an image larger cannot add detail, so it will look softer. The tool tells you when that happens.",
      "Cropping trims both sides equally. You cannot choose which part to keep yet.",
      "Animated images are not supported.",
      "Safari cannot create WebP files yet, so WebP images need another browser or a conversion to JPG.",
    ],
    faqs: [
      { question: "Will my picture be stretched?", answer: "No. Proportions are always kept. When you ask for a different shape, the image is either fitted inside it or cropped to fill it." },
      { question: "Can I resize many images to the same width?", answer: "Yes. Add them all, type the width and leave the height empty. Each image keeps its own proportions." },
      { question: "Does resizing make the file smaller?", answer: "Reducing the dimensions usually does. If you need a particular file size, use the Image Compressor afterwards and set a limit." },
      { question: "Are my images uploaded?", answer: localProcessing },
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
    limits: [
      "JPG cannot store transparency, so see-through areas turn white. The tool tells you when that happens.",
      "Converting a JPG to PNG does not bring back lost detail, and usually makes the file larger.",
      "HEIC photos and animated images are not supported yet.",
      "Safari cannot create WebP files yet. Use Chrome, Edge or Firefox for that.",
    ],
    faqs: [
      { question: "How do I turn a WebP into a JPG?", answer: "Add the WebP file, leave JPG selected and press Convert. The same works for PNG files." },
      { question: "Which format should I choose?", answer: "JPG for photos you will share, PNG for logos and screenshots with sharp edges, and WebP for pictures on your own website." },
      { question: "Will I lose quality?", answer: "Converting to PNG keeps every pixel. JPG and WebP discard a little detail, which is hard to notice at High." },
      { question: "Are my images uploaded?", answer: localProcessing },
    ],
  },
};
