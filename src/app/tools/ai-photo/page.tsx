import { CategoryPage } from "@/components/tools/CategoryPage";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Free AI photo tools",
  description:
    "Five free AI photo tools that run in your browser: remove backgrounds and objects, enhance, restore and upscale. Your photos are never uploaded.",
  path: "/tools/ai-photo",
});

const guide = [
  { need: "Put a product on a white page", use: "Use Background Remover and choose White as the new background." },
  { need: "Get rid of someone in the background", use: "Paint over them with Object Remover. It works best when they are small in the picture." },
  { need: "Rescue a dark, grainy evening photo", use: "Photo Enhancer cleans the grain and lifts the light in one go." },
  { need: "Repair a scratched family photograph", use: "Scan it, then open it in Photo Restoration." },
  { need: "Print a picture that is too small", use: "Enlarge it with Image Upscaler before you send it to the printer." },
];

export default function AiPhotoToolsPage() {
  return <CategoryPage id="ai-photo" guide={guide} />;
}
