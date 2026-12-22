import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { HighlightsTool } from "@/features/video/components/HighlightsTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["video-highlights"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-video/video-highlights",
});

export default function Page() {
  return (
    <ToolPage id="video-highlights">
      <HighlightsTool />
    </ToolPage>
  );
}
