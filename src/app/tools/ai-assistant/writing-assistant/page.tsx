import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { WritingTool } from "@/features/assistant/components/WritingTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["writing-assistant"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-assistant/writing-assistant",
});

export default function Page() {
  return (
    <ToolPage id="writing-assistant">
      <WritingTool />
    </ToolPage>
  );
}
