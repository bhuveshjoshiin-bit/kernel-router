import type { ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

export interface ShinyTextProps {
  children: ReactNode;
  className?: string;
}

/** Lightweight ReactBits-style shimmering text using a CSS gradient sweep. */
export default function ShinyText({ children, className }: ShinyTextProps) {
  return (
    <span data-reactbits="shiny-text" className={cn("kr-rb-shiny", className)}>
      {children}
    </span>
  );
}
