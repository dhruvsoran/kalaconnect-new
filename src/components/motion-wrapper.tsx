import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Scroll-reveal helpers (server components, no framer-motion).
 *
 * They render a plain <div class="reveal">. <ScrollReveal/> in the root layout
 * fades these in as they enter the viewport, but only for elements that start
 * below the fold — above-the-fold content is never hidden, so it paints
 * immediately. Without JS (or with reduced motion) everything is just visible.
 */

type FadeInDirection = "up" | "down" | "left" | "right" | "none";

function offset(direction: FadeInDirection, distance: number): CSSProperties {
  const d = `${distance}px`;
  switch (direction) {
    case "up": return { ["--reveal-y" as string]: d };
    case "down": return { ["--reveal-y" as string]: `-${d}` };
    case "left": return { ["--reveal-x" as string]: d };
    case "right": return { ["--reveal-x" as string]: `-${d}` };
    default: return { ["--reveal-y" as string]: "0px" };
  }
}

interface FadeInProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  direction?: FadeInDirection;
  /** Kept for API compatibility; scroll-driven animations ignore it. */
  delay?: number;
  duration?: number;
  distance?: number;
}

export function FadeIn({
  children,
  direction = "up",
  delay: _delay,
  duration: _duration,
  distance = 24,
  className,
  style,
  ...props
}: FadeInProps) {
  return (
    <div className={cn("reveal", className)} style={{ ...offset(direction, distance), ...style }} {...props}>
      {children}
    </div>
  );
}

interface StaggerChildrenProps {
  children: ReactNode;
  className?: string;
  staggerDelay?: number;
  direction?: FadeInDirection;
  distance?: number;
}

/** Children (StaggerItem) reveal one after another as the group scrolls in. */
export function StaggerChildren({ children, className }: StaggerChildrenProps) {
  return <div className={className} data-stagger="">{children}</div>;
}

interface StaggerItemProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  direction?: FadeInDirection;
  distance?: number;
}

export function StaggerItem({ children, direction = "up", distance = 20, className, style, ...props }: StaggerItemProps) {
  return (
    <div className={cn("reveal", className)} style={{ ...offset(direction, distance), ...style }} {...props}>
      {children}
    </div>
  );
}
