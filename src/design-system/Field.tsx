import { useId, type InputHTMLAttributes } from "react";

import { cx } from "./cx";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
};

export function Field({ label, hint, error, className, id, ...rest }: Props) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className={cx("grid content-start gap-1.5", className)}>
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
        {rest.required && <span className="text-muted"> *</span>}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
        className={cx(
          "h-11 w-full min-w-0 rounded-lg border bg-surface px-3 text-base text-ink placeholder:text-muted sm:text-[15px]",
          "transition-colors focus:border-primary focus:outline-2 focus:outline-offset-0 focus:outline-primary/25",
          error ? "border-danger" : "border-line",
        )}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-[13px] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
