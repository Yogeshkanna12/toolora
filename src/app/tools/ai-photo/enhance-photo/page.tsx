import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { EnhancerTool } from "@/features/photo/components/EnhancerTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["enhance-photo"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-photo/enhance-photo",
});

export default function Page() {
  return (
    <ToolPage id="enhance-photo">
      <EnhancerTool />
    </ToolPage>
  );
}
