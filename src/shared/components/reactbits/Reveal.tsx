import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

export interface RevealProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  /** Stagger the transform/opacity entrance in milliseconds. */
  delayMs?: number;
}

/** ReactBits-style entrance wrapper: opacity + translate only, disabled for reduced motion. */
export default function Reveal({ children, className, delayMs = 0, style, ...props }: RevealProps) {
  const revealStyle = {
    ...style,
    "--kr-rb-delay": `${Math.max(0, delayMs)}ms`,
  } as CSSProperties;

  return (
    <div
      data-reactbits="reveal"
      className={cn("kr-rb-reveal", className)}
      style={revealStyle}
      {...props}
    >
      {children}
    </div>
  );
}
