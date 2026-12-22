import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { BackgroundRemoverTool } from "@/features/photo/components/BackgroundRemoverTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["remove-background"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-photo/remove-background",
});

export default function Page() {
  return (
    <ToolPage id="remove-background">
      <BackgroundRemoverTool />
    </ToolPage>
  );
}
