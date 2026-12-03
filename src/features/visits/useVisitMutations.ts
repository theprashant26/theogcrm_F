import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "../../api/client";
import type { Appointment, Lead } from "../../api/types";

type Result = { appointment: Appointment; lead: Lead };

/** After any visit change: refresh the lead, its timeline, the lists and the counts. */
export function useVisitCache() {
  const queryClient = useQueryClient();
  return (result: Result) => {
    queryClient.setQueryData(["lead", result.lead.id], result.lead);
    for (const key of [
      ["appointments"],
      ["visit-summary"],
      ["lead-appointments", result.lead.id],
      ["lead-timeline", result.lead.id],
      ["leads"],
      ["lead-summary"],
    ]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

type StatusBody = { status: "confirmed" | "done" | "no_show" | "cancelled"; note?: string; stage_id?: string | null };

export function useVisitStatus(appointmentId: string) {
  const put = useVisitCache();
  return useMutation({
    mutationFn: (body: StatusBody) =>
      unwrap(api.POST("/api/v1/appointments/{appointment_id}/status", { params: { path: { appointment_id: appointmentId } }, body })),
    onSuccess: put,
  });
}

export function useVisitReschedule(appointmentId: string) {
  const put = useVisitCache();
  return useMutation({
    mutationFn: (scheduledAt: string) =>
      unwrap(
        api.PATCH("/api/v1/appointments/{appointment_id}", {
          params: { path: { appointment_id: appointmentId } },
          body: { scheduled_at: scheduledAt },
        }),
      ),
    onSuccess: put,
  });
}
