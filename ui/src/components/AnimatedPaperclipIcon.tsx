import type { SVGProps } from "react";
import { cn } from "../lib/utils";
import { useBlockingPageGate } from "../hooks/usePageContentReady";

export function AnimatedPaperclipIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="-1 -1 26 26"
      className={cn("paperclip-thinking-icon", className)}
      aria-hidden="true"
      {...props}
    >
      {/* Shipyard anchor mark (lucide "anchor", ISC). pathLength matches the
          dash lengths in the paperclip-thinking-draw keyframes, so the same
          draw animation and reduced-motion rules apply to any mark. */}
      <path
        className="paperclip-thinking-icon-path"
        d="M12 2a3 3 0 1 0 0 6a3 3 0 1 0 0 -6 M12 8V22 M5 12H2a10 10 0 0 0 20 0h-3"
        pathLength={85.717}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Full-page loading state: a large, centered, gray animated product mark. */
export function PaperclipLoading({ className }: { className?: string }) {
  // While a full-page loading state is on screen the page has not loaded.
  useBlockingPageGate();
  return (
    <div
      role="status"
      className={cn("flex min-h-dvh w-full items-center justify-center", className)}
    >
      <AnimatedPaperclipIcon className="h-24 w-24 text-muted-foreground" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
