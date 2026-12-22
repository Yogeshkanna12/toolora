import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { WordToPdfTool } from "@/features/pdf/components/WordToPdfTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["word-to-pdf"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/pdf/word-to-pdf",
});

export default function Page() {
  return (
    <ToolPage id="word-to-pdf">
      <WordToPdfTool />
    </ToolPage>
  );
}
