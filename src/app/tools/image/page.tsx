import { CategoryPage } from "@/components/tools/CategoryPage";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Free image and photo tools",
  description:
    "Three free image tools that run in your browser: compress, resize and convert JPG, PNG and WebP pictures, many at a time.",
  path: "/tools/image",
});

const guide = [
  { need: "Upload a photo to a form with a size limit", use: "Use Image Compressor, choose Set a size limit and type the number the form gives you." },
  { need: "Post a picture that keeps getting cut off", use: "Use Image Resizer with one of the common sizes, and check the shape before you post." },
  { need: "Open a WebP picture that an app refuses", use: "Turn it into a JPG with Image Converter." },
  { need: "Send holiday photos by email", use: "Compress them all at once and attach the ZIP." },
];

export default function ImageToolsPage() {
  return <CategoryPage id="image" guide={guide} />;
}
