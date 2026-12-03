import { useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

import { cx } from "./cx";

const CONTROL =
  "w-full min-w-0 rounded-lg border bg-surface px-3 text-base text-ink transition-colors focus:border-primary focus:outline-2 focus:outline-offset-0 focus:outline-primary/25 disabled:cursor-not-allowed disabled:opacity-60 sm:text-[15px]";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string; children: ReactNode };

export function Select({ label, error, className, id, children, ...rest }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className={cx("grid content-start gap-1.5", className)}>
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-ink">
          {label}
          {rest.required && <span className="text-muted"> *</span>}
        </label>
      )}
      <select id={selectId} aria-invalid={error ? true : undefined} {...rest} className={cx(CONTROL, "h-11 pr-8", error ? "border-danger" : "border-line")}>
        {children}
      </select>
      {error && <p className="text-[13px] text-danger">{error}</p>}
    </div>
  );
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string; error?: string };

export function Textarea({ label, hint, error, className, id, ...rest }: TextareaProps) {
  const autoId = useId();
  const areaId = id ?? autoId;
  return (
    <div className={cx("grid content-start gap-1.5", className)}>
      {label && (
        <label htmlFor={areaId} className="text-sm font-medium text-ink">
          {label}
        </label>
      )}
      <textarea
        id={areaId}
        rows={3}
        aria-invalid={error ? true : undefined}
        {...rest}
        className={cx(CONTROL, "py-2.5 leading-relaxed", error ? "border-danger" : "border-line")}
      />
      {error ? <p className="text-[13px] text-danger">{error}</p> : hint ? <p className="text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
}
