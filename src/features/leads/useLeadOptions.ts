import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "../../api/client";
import type { Stage } from "../../api/types";
import { useSession } from "../../app/session-context";
import { can } from "../../lib/can";

/** Pipelines, reasons, projects and assignees: the lists every lead screen needs. Cached for 5 minutes. */
export function useLeadOptions() {
  const { me } = useSession();
  const staleTime = 5 * 60_000;
  const pipelines = useQuery({ queryKey: ["pipelines"], queryFn: () => unwrap(api.GET("/api/v1/pipelines")), staleTime });
  const reasons = useQuery({ queryKey: ["reasons"], queryFn: () => unwrap(api.GET("/api/v1/reasons")), staleTime });
  const projects = useQuery({
    queryKey: ["projects", "active"],
    queryFn: () => unwrap(api.GET("/api/v1/projects", { params: { query: { status: "active" } } })),
    enabled: can(me, "projects", "view"),
    staleTime,
  });
  const assignees = useQuery({
    queryKey: ["lead-assignees"],
    queryFn: () => unwrap(api.GET("/api/v1/leads/assignees")),
    enabled: can(me, "leads", "assign"),
    staleTime,
  });

  const stages: Stage[] = pipelines.data?.flatMap((p) => p.stages) ?? [];
  return {
    pipelines: pipelines.data ?? [],
    stages,
    reasons: reasons.data ?? [],
    projects: projects.data ?? [],
    assignees: assignees.data ?? [],
    loading: pipelines.isPending || reasons.isPending,
  };
}
