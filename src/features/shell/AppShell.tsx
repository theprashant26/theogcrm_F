import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { BarChart3, Bell, Building2, ListChecks, ScrollText, CalendarCheck, Clock, LogOut, Menu, Plug, Settings2, ShieldCheck, Shuffle, Sun, Target, Users, X } from "lucide-react";
import { useState } from "react";

import type { Me } from "../../api/types";
import { RedirectOnce } from "../../app/RedirectOnce";
import { useSession } from "../../app/session-context";
import { Avatar } from "../../design-system/Avatar";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { FullPageLoader } from "../../design-system/Loader";
import { Logo } from "../../design-system/Logo";
import { ThemeSwitch } from "../../design-system/ThemeSwitch";
import { NotificationBell } from "../notifications/NotificationBell";
import { QuickSearch } from "./QuickSearch";
import { can } from "../../lib/can";

export function AppShell() {
  const session = useSession();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  if (session.status === "booting") return <FullPageLoader />;
  if (session.status === "signed_out") {
    // Never send someone back to the sign-in page itself after signing in.
    const back = location.pathname.startsWith("/login") ? undefined : location.href;
    return <RedirectOnce to="/login" search={{ redirect: back }} />;
  }
  if (session.meError) {
    return (
      <Notice title="We couldn't open your workspace" body={session.meError.message}>
        <Button onClick={() => window.location.reload()}>Try again</Button>
        <Button variant="secondary" onClick={() => void session.signOut()}>
          Sign out
        </Button>
      </Notice>
    );
  }
  if (!session.me) return <FullPageLoader label="Opening your workspace" />;
  const me = session.me;
  if (!me.workspace) {
    return (
      <Notice title="You're not in a workspace yet" body="Ask your workspace admin to add you, then sign in again.">
        <Button variant="secondary" onClick={() => void session.signOut()}>
          Sign out
        </Button>
      </Notice>
    );
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      <div className="hidden border-r border-line bg-sidebar lg:block">
        <Sidebar me={me} className="sticky top-0 flex h-dvh" />
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" onKeyDown={(e) => e.key === "Escape" && setMenuOpen(false)}>
          <button aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <Sidebar me={me} className="relative flex h-full w-72 shadow-xl" onNavigate={() => setMenuOpen(false)}>
            <button
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
              className="absolute top-4 right-3 grid size-9 place-items-center rounded-lg text-muted hover:bg-primary-soft"
            >
              <X className="size-5" />
            </button>
          </Sidebar>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur sm:px-6">
          <button
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
            className="grid size-10 place-items-center rounded-lg text-ink hover:bg-primary-soft lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <span className="lg:hidden">
            <Logo />
          </span>
          <div className="ml-auto flex items-center gap-2">
            <QuickSearch />
            <ThemeSwitch />
            <NotificationBell />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Sidebar({ me, className, onNavigate, children }: { me: Me; className?: string; onNavigate?: () => void; children?: React.ReactNode }) {
  const session = useSession();
  const groups = [
    {
      label: null,
      items: [
        { to: "/" as const, label: "My day", Icon: Sun, show: true },
        { to: "/leads" as const, label: "Leads", Icon: Target, show: can(me, "leads", "view") },
        { to: "/visits" as const, label: "Visits", Icon: CalendarCheck, show: can(me, "leads", "view") },
        { to: "/tasks" as const, label: "Tasks", Icon: ListChecks, show: can(me, "tasks", "view") },
        { to: "/reports" as const, label: "Reports", Icon: BarChart3, show: can(me, "reports", "view") },
        { to: "/projects" as const, label: "Projects", Icon: Building2, show: can(me, "projects", "view") },
      ],
    },
    {
      label: "Settings",
      items: [
        { to: "/settings/members" as const, label: "Members", Icon: Users, show: can(me, "members", "view") },
        { to: "/settings/distribution" as const, label: "Distribution", Icon: Shuffle, show: can(me, "assignment", "configure") },
        { to: "/settings/lead-sources" as const, label: "Lead sources", Icon: Plug, show: can(me, "integrations", "manage") },
        { to: "/settings/availability" as const, label: "My availability", Icon: Clock, show: can(me, "leads", "edit") },
        { to: "/settings/notifications" as const, label: "Notifications", Icon: Bell, show: true },
        { to: "/settings/workspace" as const, label: "Workspace", Icon: Settings2, show: true },
        { to: "/settings/audit" as const, label: "Audit log", Icon: ScrollText, show: can(me, "workspace", "manage") },
        { to: "/settings/security" as const, label: "Security", Icon: ShieldCheck, show: true },
      ],
    },
  ];

  return (
    <aside className={cx("flex-col bg-sidebar", className)}>
      {children}
      <div className="px-5 pt-5 pb-4">
        <Logo />
      </div>

      <div className="px-3">
        {me.workspaces.length > 1 ? (
          <label className="block">
            <span className="sr-only">Workspace</span>
            <select
              value={me.workspace?.id}
              onChange={(e) => session.switchWorkspace(e.target.value)}
              className="h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-sm font-medium text-ink"
            >
              {me.workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="rounded-lg border border-line bg-surface px-3 py-2">
            <p className="text-[13px] text-muted">Workspace</p>
            <p className="truncate text-sm font-semibold text-ink">{me.workspace?.name}</p>
          </div>
        )}
      </div>

      <nav aria-label="Main" className="mt-5 grid gap-5 px-3">
        {groups.map((group) => (
          <div key={group.label ?? "main"} className="grid gap-0.5">
            {group.label && <p className="px-3 pb-1 text-[13px] font-medium text-muted">{group.label}</p>}
            {group.items
              .filter((item) => item.show)
              .map(({ to, label, Icon }) => (
                <Link
                  key={to}
                  to={to}
                  onClick={onNavigate}
                  activeOptions={{ exact: to === "/", includeSearch: false }}
                  className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
                  activeProps={{ className: "!bg-primary-soft !text-primary" }}
                >
                  <Icon className="size-[18px]" aria-hidden="true" />
                  {label}
                </Link>
              ))}
          </div>
        ))}
      </nav>

      <div className="mt-auto border-t border-line p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar name={me.user.full_name} size={34} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{me.user.full_name}</p>
            <p className="truncate text-[13px] text-muted">{me.user.email}</p>
          </div>
          <button
            onClick={() => void session.signOut()}
            className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-[18px]" />
          </button>
        </div>
      </div>
    </aside>
  );
}

function Notice({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas p-6">
      <div className="w-full max-w-md rounded-xl border border-line bg-surface p-7">
        <Logo />
        <h1 className="mt-6 text-xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 text-[15px] text-muted">{body}</p>
        <div className="mt-6 flex gap-3">{children}</div>
      </div>
    </div>
  );
}
