import { cn } from "cn";

/**
 * The Tail Brief mark: a blocky T, drawn in the current text colour so it works on
 * the ink tile and on light surfaces without a second asset.
 */
export function PaneloMark({ className, label }: { readonly className?: string; readonly label?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={cn("inline-block size-4 shrink-0 fill-current", className)}
    >
      <path d="M4 4h16v4.5h-5.5V20h-5V8.5H4V4Z" />
      <path d="M16.5 15.5H20V20h-3.5v-4.5Z" opacity="0.55" />
    </svg>
  );
}
