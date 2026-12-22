import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { UpscalerTool } from "@/features/photo/components/UpscalerTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["upscale-photo"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-photo/upscale-photo",
});

export default function Page() {
  return (
    <ToolPage id="upscale-photo">
      <UpscalerTool />
    </ToolPage>
  );
}
