import { CategoryPage } from "@/components/tools/CategoryPage";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Free AI education and productivity tools",
  description:
    "Six free AI tools for students, teachers and sellers: lecture notes, diagrams, viva practice, handwriting to text, presentations and product descriptions.",
  path: "/tools/ai-education",
});

const guide = [
  { need: "Study from a lecture you recorded", use: "Turn it into notes with Lecture-to-Notes Converter, then test yourself with AI Viva Practice Assistant." },
  { need: "Type up a notebook", use: "Take photos of the pages and use Handwritten Notes to Digital Text." },
  { need: "Explain how something works", use: "Describe it to AI Diagram Generator." },
  { need: "Give a talk about a report", use: "Open the report in AI Presentation Generator and download the slides." },
  { need: "Sell something online", use: "Give the facts to AI Product Description Generator." },
];

export default function AiEducationPage() {
  return <CategoryPage id="ai-education" guide={guide} />;
}
