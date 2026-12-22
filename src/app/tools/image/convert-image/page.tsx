import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { ConvertImageTool } from "@/features/image/components/ConvertImageTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["convert-image"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/image/convert-image",
});

export default function Page() {
  return (
    <ToolPage id="convert-image">
      <ConvertImageTool />
    </ToolPage>
  );
}
