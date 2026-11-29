import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Scroll-reveal helpers with zero JavaScript.
 *
 * These used to be framer-motion components: ~125 KB of JS that started every
 * section at opacity 0 until React hydrated, which hurt LCP, TBT and CLS.
 * Now they render a plain <div> with the `.reveal` class; the animation is a
 * CSS scroll-driven animation (see globals.css). Browsers without support,
 * and users who prefer reduced motion, simply see the content immediately.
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

/** Each child reveals as it scrolls into view, which already reads as a stagger. */
export function StaggerChildren({ children, className }: StaggerChildrenProps) {
  return <div className={className}>{children}</div>;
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
