/**
 * Brand and site-wide settings.
 *
 * `name` is a working title. Changing it here updates the 3D introduction,
 * the navigation, metadata and the footer.
 */
export const siteConfig = {
  name: "Toolsmith",
  tagline: "Everyday tools. Extraordinary simplicity.",
  description:
    "Free everyday tools for PDFs, photos, videos, text and studying. Convert, repair, translate, write and summarise, with no sign-up and no ads.",
  // On Vercel, the project's own production address is known during the build.
  url: (
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
  ).replace(/\/$/, ""),
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || null,
} as const;

export const navigation = [
  { label: "Home", href: "/" },
  { label: "All Tools", href: "/tools" },
  { label: "Categories", href: "/#categories" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
] as const;
