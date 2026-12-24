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
  "remove-background": {
    seoTitle: "Remove image background: transparent PNG, free",
    seoDescription:
      "Remove the background from a photo with AI that runs in your browser. Full-size transparent PNG, no watermark, no sign-up and no uploads.",
    intro:
      "The AI finds the subject and clears everything behind it. You get a transparent PNG at the full size of your photo.",
    steps: [
      { title: "Add a photo", body: "One clear subject works best: a person, an animal or an object." },
      { title: "Remove the background", body: "The first run downloads the AI models, 48 MB, or 92 MB when there is a person in the photo. After that they are kept in your browser." },
      { title: "Check and correct", body: "Compare both pictures side by side. In Touch up, paint back anything that is missing, or paint away what was left behind." },
      { title: "Refine and download", body: "Adjust the outline, keep the background transparent or make it white or black, and save a full-size PNG." },
    ],
  },
  "enhance-photo": {
    seoTitle: "Photo enhancer: clean, sharpen and brighten, free",
    seoDescription:
      "Reduce noise, sharpen detail and fix flat lighting with AI that runs in your browser. Full size, no watermark, no sign-up and no uploads.",
    intro:
      "Clean up a grainy, soft or badly lit photo. The original is mixed back in, so people keep looking like themselves.",
    steps: [
      { title: "Add a photo", body: "JPG, PNG and WebP files all work." },
      { title: "Choose what to improve", body: "Set the strength of the cleaning, and decide whether to balance the light." },
      { title: "Enhance", body: "Quick is ready soonest. Fine works on more pixels and takes longer." },
      { title: "Compare and download", body: "Your photo keeps its size and format." },
    ],
  },
  "restore-photo": {
    seoTitle: "Restore old photos: repair cracks, scratches and fading, free",
    seoDescription:
      "Repair cracks, scratches, grain and fading in old photographs with AI in your browser. Faces are never redrawn. No sign-up and no uploads.",
    intro:
      "Repair cracks, spots, grain and fading in old photographs. The people in them stay who they are: no face is ever replaced or beautified, and no colours are invented.",
    steps: [
      { title: "Add a scan", body: "A flat, sharp scan gives the AI the most to work with." },
      { title: "Restore, or check first", body: "The AI finds the damage by itself. If you like, look at the marks first, paint what it missed and erase what is not damage. The first run downloads up to 122 MB of AI models, which your browser keeps." },
      { title: "Adjust", body: "Set repair, grain, sharpness, fading and colour while you compare. Every change can be undone." },
      { title: "Download", body: "Save a PNG or JPG at the size of your scan. Keep your original too: a repair is a good guess, not a record." },
    ],
  },
  "remove-object": {
    seoTitle: "Remove objects from photos: free AI eraser",
    seoDescription:
      "Paint over an unwanted object and let AI rebuild the background, in your browser. Compare before and after. No sign-up and no uploads.",
    intro:
      "Paint over a passer-by, a bin or a stray cable. The AI rebuilds that area and leaves the rest of the photo untouched.",
    steps: [
      { title: "Add a photo", body: "JPG, PNG and WebP files all work." },
      { title: "Paint over the object", body: "Use a mouse, a finger or the arrow keys and Space. Include its shadow." },
      { title: "Remove", body: "Only the painted area changes. The first run downloads a 9 MB model." },
      { title: "Compare and download", body: "Drag the divider to check the result. Adjust the marks and try again if needed." },
    ],
  },
  "upscale-photo": {
    seoTitle: "Upscale images 2× or 4× with AI, free",
    seoDescription:
      "Enlarge JPG, PNG and WebP pictures 2× or 4× with AI that runs in your browser. Crisper than plain resizing. No sign-up and no uploads.",
    intro:
      "Enlarge a small picture for a print, a slide or a bigger screen. Edges come out crisper than with plain resizing.",
    steps: [
      { title: "Add a picture", body: "You see the exact output size for each option." },
      { title: "Choose 2× or 4×", body: "Go up to 50 megapixels in total." },
      { title: "Upscale", body: "Larger pictures take longer. The time depends on your device, and you can cancel." },
      { title: "Compare and download", body: "The picture keeps its format and any transparency." },
    ],
  },
  "summarize-video": {
    seoTitle: "Summarise a video: key points and timestamps, free",
    seoDescription:
      "Turn a video into a short summary, topics and key moments with timestamps, using AI in your browser. No sign-up and no uploads.",
    intro:
      "See what a talk, lesson or meeting covers before you watch it. Every line links to the moment it was said.",
    steps: [
      { title: "Add a video", body: "Up to 1 GB and 60 minutes, with clear speech." },
      { title: "Choose a length", body: "Short gives three lines, Long gives nine." },
      { title: "Summarise", body: "The AI writes down the speech and picks the sentences that matter most. The first run downloads the models, about 100 MB." },
      { title: "Jump, copy or download", body: "Press a time to watch that part, or save the summary with the transcript." },
    ],
  },
  "video-subtitles": {
    seoTitle: "Subtitle generator: SRT and VTT from video, free",
    seoDescription:
      "Create subtitles from a video with AI in your browser. Edit text and timing, then download SRT or VTT. 29 languages. No sign-up and no uploads.",
    intro:
      "The AI writes down what is said and when. Fix names and timing beside the video, then save the subtitles.",
    steps: [
      { title: "Add a video", body: "Up to 1 GB and 60 minutes. Clear speech without loud music works best." },
      { title: "Pick the language", body: "Let the AI detect it, or choose it yourself. You can also translate to English." },
      { title: "Check and edit", body: "Change text and times. The player shows your subtitles as you work." },
      { title: "Download", body: "SRT suits most editors and players, VTT suits websites." },
    ],
  },
  "video-highlights": {
    seoTitle: "Find video highlights and export clips, free",
    seoDescription:
      "Let AI suggest the strongest parts of a video, adjust them and export clips, all in your browser. No watermark, no sign-up and no uploads.",
    intro:
      "Let the AI suggest the parts most worth sharing. You choose, trim and export them.",
    steps: [
      { title: "Add a video", body: "Up to 1 GB and 60 minutes. Videos without speech work too." },
      { title: "Find highlights", body: "Each suggestion says why it was picked." },
      { title: "Choose and trim", body: "Play a clip, change its start or end, and clear the ones you do not want." },
      { title: "Export", body: "Save one joined video, or separate clips in a ZIP." },
    ],
  },
  "remove-silence": {
    seoTitle: "Remove silence from video, free",
    seoDescription:
      "Detect pauses in a video with AI, review each one and export a tighter cut, in your browser. No watermark, no sign-up and no uploads.",
    intro:
      "Tighten a recording without scrubbing through it. You see and approve every cut before it is made.",
    steps: [
      { title: "Add a video", body: "Up to 1 GB and 60 minutes." },
      { title: "Find silences", body: "The AI tells speech from background noise. You can also go by volume alone." },
      { title: "Review the cuts", body: "Listen around each pause, set the shortest length and keep the ones you like." },
      { title: "Export", body: "The video is written again in good quality, with sound and picture in step." },
    ],
  },
  "video-assistant": {
    seoTitle: "Ask questions about a video, free",
    seoDescription:
      "Ask about a video and get answers quoted from what was said, with timestamps, using AI in your browser. No sign-up and no uploads.",
    intro:
      "Ask about a talk, lesson or meeting. Answers come only from what is said in it, with the moment to check.",
    steps: [
      { title: "Add a video", body: "Up to 1 GB and 60 minutes, with clear speech." },
      { title: "Let it listen", body: "The AI writes down the whole video once. The first run downloads the models, about 170 MB." },
      { title: "Ask in English", body: "Short, direct questions work best: who, what, when, how many." },
      { title: "Check the source", body: "Every answer shows the words it came from. Press the time to hear them." },
    ],
  },
  "summarize-text": {
    seoTitle: "Summarize text and documents with AI, free",
    seoDescription:
      "Summarise articles, reports and meeting notes with AI in seconds. Opens TXT, DOCX and PDF. Free, with no sign-up and nothing to install.",
    intro:
      "Turn a long text into a short one. Key points and tasks are quoted word for word, so you can trust and check them.",
    steps: [
      { title: "Add your text", body: "Paste it, or open a TXT, DOCX, PDF or Markdown file." },
      { title: "Choose a length", body: "A sentence or two, one paragraph, or notes with headings." },
      { title: "Summarise", body: "Quotes appear at once, and the AI writes the summary next to them. Your text is sent to Cloudflare for this, which runs the AI." },
      { title: "Check and save", body: "Figures and names that are not in your text are pointed out. Copy the result or save it." },
    ],
  },
  "writing-assistant": {
    seoTitle: "AI writing assistant for emails and messages, free",
    seoDescription:
      "Write emails, messages and announcements from notes, or make a text clearer, shorter or more formal, with AI. Free, with no sign-up and nothing to install.",
    intro:
      "Write the facts in any order and get a finished email or message. Or paste a text and change how it sounds.",
    steps: [
      { title: "Choose what to do", body: "Write from notes, or make a text clearer, shorter, longer, more formal or more casual." },
      { title: "Give it the facts", body: "Names, dates and amounts should be in your notes. The AI does not know them." },
      { title: "Compare versions", body: "Ask for another version if the first does not sound like you." },
      { title: "Edit and use it", body: "Change anything in the result, then copy it or save it." },
    ],
  },
  "translate-text": {
    seoTitle: "Translate text and documents with AI, free",
    seoDescription:
      "Translate text and documents between 12 languages with AI. Free, with no sign-up and nothing to install. Paragraphs and lists keep their shape.",
    intro:
      "Translate letters, messages and documents between any two of twelve languages.",
    steps: [
      { title: "Add your text", body: "Type or paste it, or open a TXT, DOCX, PDF or Markdown file." },
      { title: "Choose the languages", body: "The language of your text is recognised for you. You can also set it yourself." },
      { title: "Translate", body: "The translation appears as it is written. Your text is sent to Cloudflare for this, which runs the AI." },
      { title: "Copy or save", body: "Paragraphs and lists keep their shape. Swap the languages to translate a reply." },
    ],
  },
  proofread: {
    seoTitle: "Free grammar and spelling checker",
    seoDescription:
      "Correct English grammar, spelling and punctuation, with a reason for each change. Free, with no sign-up and nothing to install.",
    intro:
      "See your text and the corrected version side by side, with a reason for each change. Your style stays yours.",
    steps: [
      { title: "Add your text", body: "English, up to 20,000 characters. Paste it or open a document." },
      { title: "Choose a check", body: "Quick uses rules on your own device. Thorough also sends the text to Cloudflare, where the AI reads every sentence." },
      { title: "Review the changes", body: "Keep your original sentence wherever you prefer it." },
      { title: "Copy or save", body: "Take the corrected text with you." },
    ],
  },
  explain: {
    seoTitle: "Explain any topic or text simply with AI, free",
    seoDescription:
      "Understand a topic or a difficult text in simple words, with AI that says when it cannot know something. Free, with no sign-up and nothing to install.",
    intro:
      "Ask about a topic or paste a difficult text. The AI explains it at your level, and tells you when it does not know.",
    steps: [
      { title: "Ask or paste", body: "Type a question, or paste the text you want to understand." },
      { title: "Set the level", body: "For a child, a beginner or a student. As steps, with an example, or word by word." },
      { title: "Read the answer", body: "It appears as it is written. Questions about recent events come with a warning, because the AI cannot look things up." },
      { title: "Ask more", body: "Follow-up questions build on the answers above. We keep nothing after you leave." },
    ],
  },
  "lecture-notes": {
    seoTitle: "Turn lecture recordings into study notes with AI, free",
    seoDescription:
      "Make structured notes from a lecture recording, transcript or document with AI: definitions, takeaways and practice questions. Free, nothing to install.",
    intro:
      "Add a recording, a transcript or a document and get notes to study from. They only use what the lecture says.",
    steps: [
      { title: "Add the lecture", body: "Paste text, open a TXT, DOCX, PDF or Markdown file, or choose a recording of up to 40 minutes." },
      { title: "Choose full or short", body: "Full notes cover every topic. Short notes are for quick revision." },
      { title: "Create notes", body: "A recording is written down first. Its sound is sent to Cloudflare for this, which runs the AI. You are asked before." },
      { title: "Check and save", body: "Figures and names that are not in the lecture are pointed out. Copy the notes, or save them as TXT or Word." },
    ],
  },
  "diagram-generator": {
    seoTitle: "AI diagram generator: flowcharts and mind maps, free",
    seoDescription:
      "Describe a process, system or idea and get a real flowchart, mind map or concept diagram. Edit it and save PNG or SVG. Free, with no sign-up.",
    intro:
      "Write in your own words what happens or how things are connected. You get a drawn diagram, not a list.",
    steps: [
      { title: "Describe it", body: "Name the steps, parts or ideas, and what leads to what." },
      { title: "Choose a type", body: "Flowchart, mind map, process, architecture, concept, relationship or workflow. Or let the AI choose." },
      { title: "Draw", body: "Your text is sent to Cloudflare, which runs the AI. The drawing itself is made on your device." },
      { title: "Adjust and save", body: "Ask for a change, edit the words, zoom, and save a PNG or SVG." },
    ],
  },
  "viva-practice": {
    seoTitle: "Practise for a viva or oral exam with AI, free",
    seoDescription:
      "Practise viva questions on your subject or project, one at a time. Get feedback, simple explanations and suggested answers. Free, with no sign-up.",
    intro:
      "Practise explaining your subject or project out loud. After each answer you see what was good, what was missing and how it could sound.",
    steps: [
      { title: "Say what it is about", body: "Give the subject and topic. Add your project or study material for closer questions." },
      { title: "Answer one question at a time", body: "Choose beginner, intermediate or advanced. Your text is sent to Cloudflare, which runs the AI." },
      { title: "Learn from the feedback", body: "Missing ideas are explained simply, followed by a suggested answer." },
      { title: "See your summary", body: "Find out what to revise, then practise more. These are practice questions, not the questions of your exam." },
    ],
  },
  "handwriting-to-text": {
    seoTitle: "Convert handwriting to text with AI, free",
    seoDescription:
      "Turn photos or scans of handwritten notes into text you can edit. Uncertain words are marked. Save as TXT or Word. Free, with nothing to install.",
    intro:
      "Take a photo of your notes and get text that you can edit, search and share. Words the AI is not sure about are marked, not guessed in silence.",
    steps: [
      { title: "Add your pages", body: "JPG, PNG or WebP photos, or a PDF scan. Up to 20 pages at a time." },
      { title: "Turn them upright", body: "Use the arrow on a page that lies on its side." },
      { title: "Read", body: "A picture of each page is sent to Cloudflare, which runs the AI. You are asked before." },
      { title: "Correct and save", body: "Compare the text with the page, check the marked words, then copy it or save it as TXT or Word." },
    ],
  },
  "presentation-generator": {
    seoTitle: "AI presentation generator with PowerPoint export, free",
    seoDescription:
      "Turn a document, text or topic into slides with speaker notes. Edit every word, choose a design and download an editable PPTX. Free, no watermark.",
    intro:
      "Go from a document or a topic to clear slides with speaker notes. Edit everything here, then download a PowerPoint file.",
    steps: [
      { title: "Add content or a topic", body: "Paste text, or open a TXT, DOCX, PDF or Markdown file. Or just say what you need, such as 10 simple Python examples." },
      { title: "Choose the size", body: "Between 4 and 20 slides, in one of three designs. A number in your request is used by itself." },
      { title: "Create and edit", body: "Your text is sent to Cloudflare, which runs the AI. Change words, order and notes in the preview." },
      { title: "Download PowerPoint", body: "The file is made on your device. Its text stays editable in PowerPoint." },
    ],
  },
  "product-description": {
    seoTitle: "AI product description generator for sellers, free",
    seoDescription:
      "Write short, standard and detailed product descriptions, highlights and selling points from your own facts. Free, with no sign-up.",
    intro:
      "Give the facts about your product and get texts for a shop, a marketplace or a flyer. Claims that you did not make are pointed out.",
    steps: [
      { title: "Enter the facts", body: "Name, features, specifications and who it is for. The AI does not know your product." },
      { title: "Choose a tone", body: "Professional, friendly, persuasive, elegant, playful or plain." },
      { title: "Write", body: "Your text is sent to Cloudflare, which runs the AI. You get three lengths, highlights and selling points." },
      { title: "Check and copy", body: "Remove anything that is not true, then copy each part or save them all." },
    ],
  },
};
