import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { AssistantTool } from "@/features/video/components/AssistantTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["video-assistant"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-video/video-assistant",
});

export default function Page() {
  return (
    <ToolPage id="video-assistant">
      <AssistantTool />
    </ToolPage>
  );
}
