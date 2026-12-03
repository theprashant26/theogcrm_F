import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "../../api/client";
import { useSession } from "../../app/session-context";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { SCOPE_LABEL, scopeOf, type Scope } from "../../lib/can";
import { greeting, longDate } from "../../lib/format";

export function HomePage() {
  const { me } = useSession();
  const registry = useQuery({ queryKey: ["permission-registry"], queryFn: () => unwrap(api.GET("/api/v1/permissions/registry")) });
  if (!me?.workspace) return null;

  const now = new Date();
  const timeZone = me.workspace.timezone;
  const firstName = me.user.first_name || me.user.full_name;

  return (
    <>
      <PageHeader
        title={`${greeting(now, timeZone)}, ${firstName}`}
        description={`${longDate(now, timeZone)} · ${me.workspace.name}`}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="grid content-start gap-6">
          <Panel title="Your place in this workspace">
            <dl className="grid gap-4 px-5 py-4 text-sm">
              <div>
                <dt className="text-muted">Roles</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {me.membership?.roles.map((role) => (
                    <Chip key={role.id} tone="primary">
                      {role.name}
                    </Chip>
                  ))}
                </dd>
              </div>
              {me.membership?.title && (
                <div>
                  <dt className="text-muted">Title</dt>
                  <dd className="mt-0.5 font-medium text-ink">{me.membership.title}</dd>
                </div>
              )}
              <div>
                <dt className="text-muted">Time zone</dt>
                <dd className="mt-0.5 font-medium text-ink">{timeZone}</dd>
              </div>
            </dl>
          </Panel>
          <Alert tone="info">Leads, pipelines, tasks and lead intake are the next modules being built.</Alert>
        </div>

        <Panel title="What your role allows">
          {registry.isPending ? (
            <p className="px-5 py-4 text-sm text-muted">Loading…</p>
          ) : registry.error ? (
            <p className="px-5 py-4 text-sm text-danger">Couldn't load the permission list.</p>
          ) : (
            <ul className="divide-y divide-line">
              {registry.data.modules.map((module) => {
                const granted = module.actions
                  .map((action) => ({ action, scope: scopeOf(me, module.key, action) }))
                  .filter((g): g is { action: string; scope: Exclude<Scope, "none"> } => g.scope !== "none");
                const uniform =
                  module.actions.length > 1 &&
                  granted.length === module.actions.length &&
                  new Set(granted.map((g) => g.scope)).size === 1;
                return (
                  <li key={module.key} className="grid gap-2 px-5 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:items-center">
                    <span className="text-sm font-medium text-ink">{module.label}</span>
                    {granted.length === 0 ? (
                      <span className="text-[13px] text-muted">Not included</span>
                    ) : uniform ? (
                      <span className="flex">
                        <Chip>
                          All actions<span className="mx-1 text-muted">·</span>
                          <span className="text-muted">{SCOPE_LABEL[granted[0].scope]}</span>
                        </Chip>
                      </span>
                    ) : (
                      <span className="flex flex-wrap gap-1.5">
                        {granted.map(({ action, scope }) => (
                          <Chip key={action}>
                            <span className="capitalize">{action}</span>
                            <span className="mx-1 text-muted">·</span>
                            <span className="text-muted">{SCOPE_LABEL[scope]}</span>
                          </Chip>
                        ))}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
