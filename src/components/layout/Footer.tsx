import Link from "next/link";
import { categories } from "@/config/categories";
import { siteConfig } from "@/config/site";
import { toolsByCategory } from "@/config/tools";

const columns = [
  ...categories.filter((category) => category.href).map((category) => ({
    title: category.name,
    links: toolsByCategory(category.id).map((tool) => ({ label: tool.name, href: tool.href })),
  })),
  {
    title: "Platform",
    links: [
      { label: "All tools", href: "/tools" },
      { label: "Categories", href: "/#categories" },
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Privacy and security", href: "/#privacy" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="container-page grid gap-12 py-16 grid-cols-2 sm:grid-cols-3 lg:grid-cols-[1.3fr_repeat(6,1fr)] lg:gap-8">
        <div className="col-span-full lg:col-span-1">
          <p className="font-display text-4xl tracking-tight">{siteConfig.name}</p>
          <p className="mt-4 max-w-xs leading-relaxed text-muted">{siteConfig.tagline}</p>
        </div>
        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="font-ui text-sm font-semibold">{column.title}</h2>
            <ul className="mt-3">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="inline-block py-1.5 text-[0.9375rem] text-muted transition-colors hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="container-page">
        <p className="border-t border-line py-6 text-sm text-muted">
          Free for everyone. No ads, no accounts, no subscriptions.
        </p>
      </div>
    </footer>
  );
}
