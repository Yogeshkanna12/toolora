import { CategoryPage } from "@/components/tools/CategoryPage";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Free AI video tools",
  description:
    "Five free AI video tools that run in your browser: summaries, subtitles, highlights, silence removal and questions. Your videos are never uploaded.",
  path: "/tools/ai-video",
});

const guide = [
  { need: "Decide whether an hour-long talk is worth watching", use: "Read what it covers with Video Summarizer." },
  { need: "Add captions before you post", use: "Create them with Subtitle Generator and upload the SRT file with your video." },
  { need: "Turn a long recording into something short", use: "Pick the best parts with Video Highlights, or tighten all of it with Silence Remover." },
  { need: "Find where the speaker mentioned something", use: "Ask Video Assistant. It shows the moment." },
];

export default function AiVideoToolsPage() {
  return <CategoryPage id="ai-video" guide={guide} />;
}
