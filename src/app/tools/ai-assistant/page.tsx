import { CategoryPage } from "@/components/tools/CategoryPage";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Free AI everyday assistant",
  description:
    "Five free AI text tools: summaries, writing, translation, proofreading and explanations. They start at once, with no sign-up and nothing to install.",
  path: "/tools/ai-assistant",
});

const guide = [
  { need: "Get through a long report or email thread", use: "Read the main points with AI Text Summarizer." },
  { need: "Answer an email and find the right tone", use: "Give your notes to AI Writing Assistant, then check it with Grammar & Proofreading." },
  { need: "Read or write in another language", use: "Use AI Translator. It works in both directions." },
  { need: "Understand a letter or a lesson", use: "Paste it into AI Explain & Learn and ask questions." },
];

export default function AiAssistantPage() {
  return <CategoryPage id="ai-assistant" guide={guide} />;
}
