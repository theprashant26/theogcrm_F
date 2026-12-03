import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import { Button } from "../../design-system/Button";
import { Alert, Panel } from "../../design-system/Panel";
import { timeAgo } from "../../lib/format";
import { SOURCE_LABEL } from "../../lib/leads";

/** Leads waiting in claim queues you take from. Shown only when there's something to claim. */
export function ClaimQueue() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const waiting = useQuery({
    queryKey: ["claimable"],
    queryFn: () => unwrapPage(api.GET("/api/v1/leads/claimable", { params: { query: { limit: 10 } } })),
    refetchInterval: 60_000,
  });
  const claim = useMutation({
    mutationFn: (leadId: string) => unwrap(api.POST("/api/v1/leads/{lead_id}/claim", { params: { path: { lead_id: leadId } } })),
    onSuccess: (lead) => {
      queryClient.invalidateQueries({ queryKey: ["claimable"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["lead-summary"] });
      navigate({ to: "/leads/$leadId", params: { leadId: lead.id } });
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ["claimable"] }),
  });

  const rows = waiting.data?.data ?? [];
  if (rows.length === 0) return null;
  return (
    <Panel title="Up for grabs" className="mb-6">
      {claim.error && (
        <div className="px-5 pt-4">
          <Alert>{errorMessage(claim.error)}</Alert>
        </div>
      )}
      <ul className="divide-y divide-line">
        {rows.map((lead) => (
          <li key={lead.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{lead.name || "No name"}</p>
              <p className="truncate text-[13px] text-muted">
                {[lead.project?.name, SOURCE_LABEL[lead.source], `arrived ${timeAgo(lead.received_at)}`].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Button size="sm" busy={claim.isPending && claim.variables === lead.id} disabled={claim.isPending} onClick={() => claim.mutate(lead.id)}>
              Claim
            </Button>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-5 py-2.5 text-[13px] text-muted">Contact details show once you claim a lead.</p>
    </Panel>
  );
}
