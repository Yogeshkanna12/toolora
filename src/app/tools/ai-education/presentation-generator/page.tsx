import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { PresentationTool } from "@/features/study/components/PresentationTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["presentation-generator"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-education/presentation-generator",
});

export default function Page() {
  return (
    <ToolPage id="presentation-generator">
      <PresentationTool />
    </ToolPage>
  );
}
