import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";

/** Text people copy into another system: an address, a snippet of code. */
export function CopyBox({ label, value, multiline = false, hint }: { label: string; value: string; multiline?: boolean; hint?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const handle = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(handle);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="grid min-w-0 gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-ink">{label}</span>
        <Button size="sm" variant="ghost" icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />} onClick={copy} aria-live="polite">
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre
        className={cx(
          "min-w-0 overflow-x-auto rounded-lg border border-line bg-canvas px-3 py-2.5 font-mono text-[13px] leading-relaxed text-ink",
          !multiline && "whitespace-nowrap",
        )}
      >
        {value}
      </pre>
      {hint && <p className="text-[13px] text-muted">{hint}</p>}
    </div>
  );
}
