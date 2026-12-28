import type { HTMLAttributes } from "react";
import { Anchor } from "lucide-react";
import { PRODUCT_NAME } from "@/lib/branding";
import { cn } from "@/lib/utils";

interface PaperclipLockupProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  decorative?: boolean;
  title?: string;
}


/**
 * The product lockup — placeholder anchor mark plus the product wordmark.
 * Both follow `currentColor`, so the lockup tracks the active theme. Size it
 * with a height class (`h-5 w-auto`); the mark fills that height and the
 * wordmark sits beside it.
 */
export function PaperclipLockup({
  decorative = false,
  title = PRODUCT_NAME,
  className,
  ...rest
}: PaperclipLockupProps) {
  return (
    <span
      {...rest}
      className={cn("inline-flex items-center gap-2 text-lg font-semibold leading-none", className)}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : title}
    >
      <Anchor className="h-full w-auto shrink-0" aria-hidden="true" focusable="false" />
      <span aria-hidden="true">{title}</span>
    </span>
  );
}

/** The mark alone: the Shipyard anchor, sized by its className. */
export function PaperclipMark({
  decorative = false,
  title = PRODUCT_NAME,
  className,
  ...rest
}: PaperclipLockupProps) {
  return (
    <span
      {...rest}
      className={cn("inline-flex items-center justify-center", className)}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : title}
    >
      <Anchor className="h-full w-full" aria-hidden="true" focusable="false" />
    </span>
  );
}
