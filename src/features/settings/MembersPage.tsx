import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { MemberCreate } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Avatar } from "../../design-system/Avatar";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";

export function MembersPage() {
  const { me } = useSession();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const members = useQuery({
    queryKey: ["members"],
    queryFn: () => unwrapPage(api.GET("/api/v1/members", { params: { query: { limit: 200 } } })),
    enabled: can(me, "members", "view"),
  });

  if (!can(me, "members", "view")) {
    return (
      <>
        <PageHeader title="Members" />
        <Alert tone="info">Your role doesn't include the member list.</Alert>
      </>
    );
  }
  const canManage = can(me, "members", "manage");

  return (
    <>
      <PageHeader
        title="Members"
        description="Everyone in this workspace, their roles and status."
        action={
          canManage &&
          !adding && (
            <Button icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>
              Add member
            </Button>
          )
        }
      />
      {added && !adding && (
        <div className="mb-6">
          <Alert tone="info">{added} was added.</Alert>
        </div>
      )}
      {adding && (
        <AddMember
          onDone={(email) => {
            setAdding(false);
            setAdded(email);
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      <Panel>
        {members.isPending ? (
          <p className="px-5 py-4 text-sm text-muted">Loading…</p>
        ) : members.error ? (
          <div className="p-5">
            <Alert>{errorMessage(members.error)}</Alert>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[13px] text-muted">
                  <th className="px-5 py-3 font-medium">Person</th>
                  <th className="px-3 py-3 font-medium">Roles</th>
                  <th className="px-3 py-3 font-medium">Title</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {members.data.data.map((member) => (
                  <tr key={member.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={member.user.full_name} size={34} />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{member.user.full_name}</p>
                          <p className="truncate text-[13px] text-muted">{member.user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {member.roles.map((role) => (
                          <Chip key={role.id} tone="primary">
                            {role.name}
                          </Chip>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-ink">{member.title || <span className="text-muted">—</span>}</td>
                    <td className="px-5 py-3">
                      <Chip tone={member.status === "active" ? "success" : "neutral"}>
                        <span className="capitalize">{member.status}</span>
                      </Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

const EMPTY: MemberCreate = { email: "", first_name: "", last_name: "", phone: "", title: "", role_keys: [] };

function AddMember({ onDone, onCancel }: { onDone: (email: string) => void; onCancel: () => void }) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<MemberCreate>(EMPTY);
  const [password, setPassword] = useState("");
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => unwrap(api.GET("/api/v1/roles")) });
  const iAmOwner = me?.membership?.roles.some((r) => r.key === "owner") ?? false;

  const create = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/members", { body: { ...form, ...(password ? { password } : {}) } })),
    onSuccess: (member) => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      onDone(member.user.email);
    },
  });

  const fields = create.error instanceof ApiError ? create.error.fields : {};
  const fieldError = (name: string) => fields[name]?.join(" ");
  const set = (patch: Partial<MemberCreate>) => setForm((f) => ({ ...f, ...patch }));
  const toggleRole = (key: string) =>
    set({ role_keys: form.role_keys.includes(key) ? form.role_keys.filter((k) => k !== key) : [...form.role_keys, key] });

  function submit(event: FormEvent) {
    event.preventDefault();
    create.mutate();
  }

  return (
    <Panel title="Add a member" className="mb-6">
      <form onSubmit={submit} className="grid gap-5 p-5">
        {create.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(create.error)}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" type="email" required value={form.email} error={fieldError("email")} onChange={(e) => set({ email: e.target.value })} />
          <Field label="Title" value={form.title} placeholder="Sales executive" onChange={(e) => set({ title: e.target.value })} />
          <Field label="First name" value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} />
          <Field label="Last name" value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} />
          <Field
            label="Phone"
            type="tel"
            value={form.phone}
            placeholder="+91 98765 43210"
            error={fieldError("phone")}
            onChange={(e) => set({ phone: e.target.value })}
          />
          <Field
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="Only for someone new to OG CRM. Share it with them privately."
            error={fieldError("password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-ink">
            Roles <span className="text-muted">*</span>
          </legend>
          {fieldError("role_keys") && <p className="mt-1 text-[13px] text-danger">{fieldError("role_keys")}</p>}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {roles.data
              ?.filter((role) => role.key !== "owner" || iAmOwner)
              .map((role) => (
                <label
                  key={role.id}
                  className="flex cursor-pointer gap-3 rounded-lg border border-line bg-surface p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-[var(--og-primary)]"
                    checked={form.role_keys.includes(role.key)}
                    onChange={() => toggleRole(role.key)}
                  />
                  <span>
                    <span className="block text-sm font-medium text-ink">{role.name}</span>
                    <span className="block text-[13px] text-muted">{role.description}</span>
                  </span>
                </label>
              ))}
          </div>
        </fieldset>

        <div className="flex gap-3">
          <Button type="submit" busy={create.isPending} disabled={!form.email || form.role_keys.length === 0}>
            Add member
          </Button>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}
