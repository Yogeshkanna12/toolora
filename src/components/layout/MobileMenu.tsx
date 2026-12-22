"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { navigation } from "@/config/site";
import { Brand } from "./Brand";

export function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      label="Menu"
      className="m-0 h-dvh max-h-none w-full max-w-none bg-background text-white"
    >
      <div className="container-page flex min-h-full flex-col pb-8">
        <div className="flex h-18 items-center justify-between">
          <span onClick={onClose}>
            <Brand />
          </span>
          <button
            type="button"
            aria-label="Close menu"
            onClick={onClose}
            className="-mr-2.5 grid size-11 place-items-center rounded-control hover:bg-white/10"
          >
            <X aria-hidden className="size-6" />
          </button>
        </div>
        <nav aria-label="Mobile" className="flex flex-1 flex-col justify-center py-8">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className="border-b border-line py-4 font-display text-4xl tracking-tight transition-colors hover:text-accent"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <ButtonLink href="/tools" size="lg" onClick={onClose}>
          Open tools
        </ButtonLink>
      </div>
    </Dialog>
  );
}
