import type { StageCategory } from "../api/types";
import type { Tone } from "../lib/leads";
import { cx } from "./cx";

const CATEGORY_TONE: Record<StageCategory, string> = {
  open: "border border-line bg-canvas text-ink",
  qualified: "bg-primary-soft text-primary",
  won: "bg-success/15 text-success",
  lost: "bg-danger-soft text-danger",
  disqualified: "bg-canvas text-muted line-through decoration-muted/50",
};

export function StageBadge({ name, category }: { name: string; category: StageCategory }) {
  return (
    <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap", CATEGORY_TONE[category])}>
      {name}
    </span>
  );
}

export function DelayBadge() {
  return (
    <span
      title="Not worked within the workspace's time limit, so it counts as qualified."
      className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap text-ink"
    >
      <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
      Qualified by delay
    </span>
  );
}

const TONE_TEXT: Record<Tone, string> = {
  muted: "text-muted",
  neutral: "text-ink",
  warning: "text-warning font-medium",
  danger: "text-danger font-medium",
  success: "text-success",
};

export function ToneText({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={cx("whitespace-nowrap", TONE_TEXT[tone])}>{children}</span>;
}
