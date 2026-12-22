import Link from "next/link";
import { siteConfig } from "@/config/site";

/** Temporary text logo. Replace the contents with the final SVG when it exists. */
export function Brand() {
  return (
    <Link href="/" aria-label={`${siteConfig.name} home`} className="font-display text-[1.75rem] leading-none tracking-tight">
      {siteConfig.name}
    </Link>
  );
}
