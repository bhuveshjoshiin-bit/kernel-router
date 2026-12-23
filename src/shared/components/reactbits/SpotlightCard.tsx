"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  type ElementType,
  type HTMLAttributes,
  type PointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@/shared/utils/cn";

export interface SpotlightCardProps extends HTMLAttributes<HTMLElement> {
  /** Render as a different element while keeping the spotlight surface. */
  as?: ElementType;
  children?: ReactNode;
  /** When false the pointer tracking is skipped and the card stays static. */
  spotlight?: boolean;
}

/**
 * ReactBits-style spotlight card. Tracks the pointer through two CSS custom properties on the
 * host element (throttled to one requestAnimationFrame), so the glow is painted by a single
 * pseudo-element and React never re-renders on hover.
 */
const SpotlightCard = forwardRef<HTMLElement, SpotlightCardProps>(function SpotlightCard(
  {
    as: Component = "div",
    className,
    children,
    spotlight = true,
    onPointerMove,
    onPointerLeave,
    ...props
  },
  forwardedRef
) {
  const localRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const pointRef = useRef<{ x: number; y: number } | null>(null);

  const setRef = useCallback(
    (node: HTMLElement | null) => {
      localRef.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef]
  );

  const flushPosition = useCallback(() => {
    frameRef.current = null;
    const node = localRef.current;
    const point = pointRef.current;
    if (!node || !point) return;
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    node.style.setProperty("--kr-rb-x", `${point.x - rect.left}px`);
    node.style.setProperty("--kr-rb-y", `${point.y - rect.top}px`);
  }, []);

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      onPointerMove?.(event);
      if (!spotlight || event.pointerType === "touch") return;
      pointRef.current = { x: event.clientX, y: event.clientY };
      if (frameRef.current === null) {
        if (typeof requestAnimationFrame === "function") {
          frameRef.current = requestAnimationFrame(flushPosition);
        } else {
          flushPosition();
        }
      }
    },
    [flushPosition, onPointerMove, spotlight]
  );

  const handlePointerLeave = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      onPointerLeave?.(event);
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      pointRef.current = null;
      localRef.current?.style.removeProperty("--kr-rb-x");
      localRef.current?.style.removeProperty("--kr-rb-y");
    },
    [onPointerLeave]
  );

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    },
    []
  );

  const Comp = Component;
  return (
    <Comp
      ref={setRef}
      data-reactbits="spotlight-card"
      className={cn("kr-rb-spotlight", className)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      {...props}
    >
      {children}
    </Comp>
  );
});

export default SpotlightCard;
