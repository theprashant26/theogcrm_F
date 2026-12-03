import { initials } from "../lib/format";
import { cx } from "./cx";

// Muted tones that sit well on both themes; picked from the name so a person keeps their colour.
const TONES = ["#5B2A86", "#8A4F7D", "#2F6B73", "#7A5C2E", "#4F5D95", "#8C3B4A", "#3E6B4F", "#6B4E9B"];

export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  const tone = TONES[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TONES.length];
  return (
    <span
      aria-hidden="true"
      className={cx("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, background: tone, fontSize: Math.round(size * 0.38) }}
    >
      {initials(name)}
    </span>
  );
}
