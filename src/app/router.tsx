import { Outlet, createRootRoute, createRoute, createRouter, lazyRouteComponent } from "@tanstack/react-router";

import { LoginPage } from "../features/auth/LoginPage";
import { HomePage } from "../features/home/HomePage";
import { LeadPage } from "../features/leads/LeadPage";
import { LeadsPage } from "../features/leads/LeadsPage";
import { GoPage } from "../features/notifications/GoPage";
import { TasksPage } from "../features/tasks/TasksPage";
import { VisitsPage } from "../features/visits/VisitsPage";
import { AppShell } from "../features/shell/AppShell";
import { NotFound } from "../features/shell/NotFound";
import { readLeadSearch, type LeadSearch } from "../lib/leadFilters";
import { readReportSearch, type ReportSearch } from "../lib/reports";
import { safeRedirect } from "../lib/redirect";
import { isVisitTab, type VisitTab } from "../lib/visitTabs";

// Set-up screens most people rarely open load on first visit, keeping the everyday bundle small.
const AvailabilityPage = lazyRouteComponent(() => import("../features/distribution/AvailabilityPage"), "AvailabilityPage");
const ProjectsPage = lazyRouteComponent(() => import("../features/projects/ProjectsPage"), "ProjectsPage");
const MembersPage = lazyRouteComponent(() => import("../features/settings/MembersPage"), "MembersPage");
const SecurityPage = lazyRouteComponent(() => import("../features/settings/SecurityPage"), "SecurityPage");
const WorkspaceSettingsPage = lazyRouteComponent(() => import("../features/settings/WorkspaceSettingsPage"), "WorkspaceSettingsPage");
const ImportPage = lazyRouteComponent(() => import("../features/intake/ImportPage"), "ImportPage");
const LeadSourcesPage = lazyRouteComponent(() => import("../features/intake/LeadSourcesPage"), "LeadSourcesPage");
const LeadSourcePage = lazyRouteComponent(() => import("../features/intake/LeadSourcePage"), "LeadSourcePage");
const DistributionPage = lazyRouteComponent(() => import("../features/distribution/DistributionPage"), "DistributionPage");
const ReportsPage = lazyRouteComponent(() => import("../features/reports/ReportsPage"), "ReportsPage");
const TeamPage = lazyRouteComponent(() => import("../features/reports/TeamPage"), "TeamPage");
const AuditLogPage = lazyRouteComponent(() => import("../features/settings/AuditLogPage"), "AuditLogPage");
const NotificationSettingsPage = lazyRouteComponent(
  () => import("../features/notifications/NotificationSettingsPage"),
  "NotificationSettingsPage",
);

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);

const rootRoute = createRootRoute({ component: Outlet });

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({ redirect: safeRedirect(search.redirect) }),
  component: LoginPage,
});

// Everything signed-in lives under the app shell, which sends signed-out visitors to /login.
const appRoute = createRoute({ getParentRoute: () => rootRoute, id: "app", component: AppShell });

const homeRoute = createRoute({ getParentRoute: () => appRoute, path: "/", component: HomePage });

// Lead filters live in the URL, so a view can be bookmarked or shared and Back works.
const leadsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/leads",
  validateSearch: (search: Record<string, unknown>): LeadSearch => readLeadSearch(search),
  component: LeadsPage,
});
const leadRoute = createRoute({ getParentRoute: () => appRoute, path: "/leads/$leadId", component: LeadPage });
const importRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/leads/import",
  validateSearch: (search: Record<string, unknown>): { job?: string } => ({ job: text(search.job) }),
  component: ImportPage,
});
const visitsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/visits",
  validateSearch: (search: Record<string, unknown>): { when?: VisitTab; mine?: true } => ({
    when: isVisitTab(search.when) ? search.when : undefined,
    mine: search.mine === true || search.mine === "true" ? true : undefined,
  }),
  component: VisitsPage,
});
// Report filters live in the URL too.
const reportsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/reports",
  validateSearch: (search: Record<string, unknown>): ReportSearch => readReportSearch(search),
  component: ReportsPage,
});
const teamReportRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/reports/team",
  validateSearch: (search: Record<string, unknown>): ReportSearch => readReportSearch(search),
  component: TeamPage,
});
const tasksRoute = createRoute({ getParentRoute: () => appRoute, path: "/tasks", component: TasksPage });
const projectsRoute = createRoute({ getParentRoute: () => appRoute, path: "/projects", component: ProjectsPage });
const membersRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/members", component: MembersPage });
const workspaceRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/workspace", component: WorkspaceSettingsPage });
const distributionRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/distribution", component: DistributionPage });
const availabilityRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/availability", component: AvailabilityPage });
const securityRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/security", component: SecurityPage });
const auditRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/audit", component: AuditLogPage });
const notificationSettingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/settings/notifications",
  component: NotificationSettingsPage,
});
// Clicked push alerts open /go?ws=<workspace>&to=<page>.
const goRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/go",
  validateSearch: (search: Record<string, unknown>): { ws?: string; to?: string } => ({ ws: text(search.ws), to: text(search.to) }),
  component: GoPage,
});
const leadSourcesRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/lead-sources", component: LeadSourcesPage });
const leadSourceRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/lead-sources/$sourceId", component: LeadSourcePage });

const routeTree = rootRoute.addChildren([
  loginRoute,
  appRoute.addChildren([
    homeRoute,
    leadsRoute,
    importRoute,
    leadRoute,
    visitsRoute,
    tasksRoute,
    reportsRoute,
    teamReportRoute,
    projectsRoute,
    membersRoute,
    workspaceRoute,
    distributionRoute,
    availabilityRoute,
    leadSourcesRoute,
    leadSourceRoute,
    notificationSettingsRoute,
    auditRoute,
    goRoute,
    securityRoute,
  ]),
]);

export const router = createRouter({ routeTree, defaultNotFoundComponent: NotFound });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
