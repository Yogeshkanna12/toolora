import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { SilenceTool } from "@/features/video/components/SilenceTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["remove-silence"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-video/remove-silence",
});

export default function Page() {
  return (
    <ToolPage id="remove-silence">
      <SilenceTool />
    </ToolPage>
  );
}
