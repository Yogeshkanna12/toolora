import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { VivaTool } from "@/features/study/components/VivaTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["viva-practice"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-education/viva-practice",
});

export default function Page() {
  return (
    <ToolPage id="viva-practice">
      <VivaTool />
    </ToolPage>
  );
}
