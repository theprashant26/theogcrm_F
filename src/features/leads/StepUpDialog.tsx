import { useMutation } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { errorMessage } from "../../api/errors";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Alert } from "../../design-system/Panel";

/** "Confirm it's you": a fresh code before a sensitive action such as an export.
 * Calls onDone at once if the server says no code is needed. */
export function StepUpDialog({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [code, setCode] = useState("");
  const start = useMutation({ mutationFn: () => unwrap(api.POST("/api/v1/auth/step-up")) });
  const verify = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/auth/step-up/verify", { body: { challenge_id: start.data!.challenge_id!, code } })),
    onSuccess: onDone,
  });
  const { mutate } = start;
  useEffect(() => {
    mutate(undefined, { onSuccess: (result) => result.status !== "otp_required" && onDone() });
  }, [mutate, onDone]);

  function submit(event: FormEvent) {
    event.preventDefault();
    verify.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button type="button" aria-label="Cancel" className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <form onSubmit={submit} role="dialog" aria-label="Confirm it's you" className="relative grid w-full max-w-sm gap-4 rounded-xl bg-surface p-5 shadow-2xl">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Confirm it's you</h2>
          <p className="mt-1 text-sm text-muted">
            {start.data?.email_masked ? `We sent a code to ${start.data.email_masked}.` : "Sending you a code…"} Exports need a fresh one.
          </p>
        </div>
        {(start.error || verify.error) && <Alert>{errorMessage(start.error ?? verify.error)}</Alert>}
        <Field label="Code" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(e.target.value.trim())} />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" busy={verify.isPending} disabled={!start.data?.challenge_id || code.length < 4}>
            Confirm
          </Button>
        </div>
      </form>
    </div>
  );
}
