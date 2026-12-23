import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { DiagramTool } from "@/features/study/components/DiagramTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["diagram-generator"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-education/diagram-generator",
});

export default function Page() {
  return (
    <ToolPage id="diagram-generator">
      <DiagramTool />
    </ToolPage>
  );
}
