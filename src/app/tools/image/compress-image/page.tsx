import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { CompressImageTool } from "@/features/image/components/CompressImageTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["compress-image"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/image/compress-image",
});

export default function Page() {
  return (
    <ToolPage id="compress-image">
      <CompressImageTool />
    </ToolPage>
  );
}
