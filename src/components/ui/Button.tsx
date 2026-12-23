import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-white shadow-button hover:bg-primary-hover hover:shadow-lift",
  secondary: "bg-secondary text-white hover:bg-secondary-hover",
  ghost: "border border-line text-white hover:border-line-strong hover:bg-white/5",
};

const sizes: Record<Size, string> = {
  sm: "min-h-9 px-3.5 text-sm",
  md: "min-h-11 px-5 text-base",
  lg: "min-h-13 px-7 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-control font-button font-medium",
    "transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out-soft active:scale-[0.97]",
    "disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100",
    variants[variant],
    sizes[size],
    className,
  );
}

interface Look {
  variant?: Variant;
  size?: Size;
}

export function Button({ variant, size, className, type = "button", ...props }: ComponentProps<"button"> & Look) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & Look) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}
