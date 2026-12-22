"use client";

import { Menu, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SearchDialog } from "@/components/tools/SearchDialog";
import { ButtonLink } from "@/components/ui/Button";
import { navigation } from "@/config/site";
import { cn } from "@/lib/cn";
import { Brand } from "./Brand";
import { MobileMenu } from "./MobileMenu";

export function Navbar() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isCurrent = (href: string) =>
    href === "/" ? pathname === "/" : !href.includes("#") && pathname.startsWith(href);

  return (
    <>
      <header
        className={cn(
          "after-intro fixed inset-x-0 top-0 z-40 border-b transition-colors duration-300",
          scrolled ? "border-line bg-background/85 backdrop-blur-lg" : "border-transparent",
        )}
      >
        <div className="container-page flex h-18 items-center justify-between gap-6 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <Brand />
          <nav aria-label="Main" className="hidden items-center gap-8 lg:flex">
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isCurrent(item.href) ? "page" : undefined}
                className="py-2 font-ui text-sm font-medium text-white/80 transition-colors hover:text-white aria-[current=page]:text-white aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:underline-offset-8"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1 lg:justify-self-end lg:gap-3">
            <button
              type="button"
              aria-label="Search tools"
              onClick={() => setSearchOpen(true)}
              className="grid size-11 place-items-center rounded-control transition-colors hover:bg-white/10"
            >
              <Search aria-hidden className="size-5" />
            </button>
            <ButtonLink href="/tools" size="sm" className="hidden lg:inline-flex">
              Open tools
            </ButtonLink>
            <button
              type="button"
              aria-label="Open menu"
              aria-haspopup="dialog"
              onClick={() => setMenuOpen(true)}
              className="-mr-2.5 grid size-11 place-items-center rounded-control transition-colors hover:bg-white/10 lg:hidden"
            >
              <Menu aria-hidden className="size-6" />
            </button>
          </div>
        </div>
      </header>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
