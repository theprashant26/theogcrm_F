import type { Me } from "../api/types";

export type Scope = "none" | "own" | "projects" | "team" | "team_plus" | "all";

export const SCOPE_LABEL: Record<Scope, string> = {
  none: "Not allowed",
  own: "Own",
  projects: "Shared projects",
  team: "Team",
  team_plus: "Team and reports",
  all: "All",
};

/** The scope the server granted. Only for showing or hiding controls: the server checks every call. */
export function scopeOf(me: Me | undefined, module: string, action: string): Scope {
  return (me?.capabilities?.modules?.[module]?.[action] as Scope | undefined) ?? "none";
}

export function can(me: Me | undefined, module: string, action: string): boolean {
  return scopeOf(me, module, action) !== "none";
}
