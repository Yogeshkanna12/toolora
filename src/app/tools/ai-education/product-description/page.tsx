import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { ProductTool } from "@/features/study/components/ProductTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["product-description"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-education/product-description",
});

export default function Page() {
  return (
    <ToolPage id="product-description">
      <ProductTool />
    </ToolPage>
  );
}
