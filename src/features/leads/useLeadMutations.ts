import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "../../api/client";
import { ApiError } from "../../api/errors";
import type { Lead, LeadUpdate } from "../../api/types";

/** Keeps every cached view of a lead in step after a change. */
export function useLeadCache(leadId: string) {
  const queryClient = useQueryClient();
  return {
    put(lead: Lead) {
      queryClient.setQueryData(["lead", lead.id], lead);
      queryClient.invalidateQueries({ queryKey: ["lead-timeline", lead.id] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["lead-summary"] });
    },
    reload() {
      queryClient.invalidateQueries({ queryKey: ["lead", leadId] });
      queryClient.invalidateQueries({ queryKey: ["lead-timeline", leadId] });
    },
  };
}

export const isConflict = (error: unknown) => error instanceof ApiError && error.code === "version_conflict";

export const CONFLICT_MESSAGE = "Someone else changed this lead, so it was reloaded. Check it and try again.";

/** PATCH with If-Match, so two people never silently overwrite each other. */
export function useLeadPatch(lead: Lead) {
  const cache = useLeadCache(lead.id);
  return useMutation({
    mutationFn: (body: LeadUpdate) =>
      unwrap(
        api.PATCH("/api/v1/leads/{lead_id}", {
          params: { path: { lead_id: lead.id }, header: { "If-Match": String(lead.version) } },
          body,
        }),
      ),
    onSuccess: cache.put,
    onError: (error) => {
      if (isConflict(error)) cache.reload();
    },
  });
}
