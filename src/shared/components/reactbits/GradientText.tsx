import type { ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

export interface GradientTextProps {
  children: ReactNode;
  className?: string;
}

/** ReactBits-style static gradient text (white → muted neutral, no animation). */
export default function GradientText({ children, className }: GradientTextProps) {
  return (
    <span data-reactbits="gradient-text" className={cn("kr-rb-gradient-text", className)}>
      {children}
    </span>
  );
}
