import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { CompressTool } from "@/features/pdf/components/CompressTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["compress-pdf"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/pdf/compress-pdf",
});

export default function Page() {
  return (
    <ToolPage id="compress-pdf">
      <CompressTool />
    </ToolPage>
  );
}
