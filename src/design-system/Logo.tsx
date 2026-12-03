import { cx } from "./cx";

export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill={inverted ? "#FFFFFF" : "var(--og-primary)"} />
        <circle cx="16" cy="16" r="7.5" fill="none" stroke={inverted ? "#2B1A3D" : "var(--og-on-primary)"} strokeWidth="3" />
        <circle cx="21.5" cy="10.5" r="3" fill="var(--og-accent)" />
      </svg>
      <span className={cx("text-[17px] font-semibold tracking-tight", inverted ? "text-white" : "text-ink")}>OG CRM</span>
    </span>
  );
}
